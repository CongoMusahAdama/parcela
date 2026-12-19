/**
 * PgModel — a Postgres (Neon) implementation of the subset of the Mongoose Model API
 * used by the Parcela services (find/findOne/save/create/updateOne/updateMany/
 * deleteOne/deleteMany/countDocuments/exists/distinct/bulkWrite/aggregate).
 *
 * Each Mongo collection becomes a table:  id text PK · seq bigserial · doc jsonb
 * The existing Mongoose schemas still do casting, defaults, validation and timestamps
 * (via a never-connected Mongoose connection), so service code is unchanged.
 * Filters run through mingo (MongoDB query engine); simple equality / $in filters are
 * pushed down to SQL so Postgres narrows the rows first.
 */
import mongoose, { Model, Schema, Types } from 'mongoose';
import type { Pool, QueryResult } from 'pg';
import { Aggregator, Query as MingoQuery } from 'mingo';
import 'mingo/init/system';

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyObj = Record<string, any>;
type MongooseDoc = mongoose.Document & AnyObj;

/** Never opened — used only for casting, defaults, validation and hydration. */
const castConnection = mongoose.createConnection();

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PUSHDOWN_TYPES = new Set(['String', 'Number', 'Boolean']);

function quoteIdent(name: string) {
  if (!IDENT.test(name)) throw new Error(`Unsafe SQL identifier: ${name}`);
  return `"${name}"`;
}

function isObjectId(value: unknown): boolean {
  return (
    value instanceof Types.ObjectId ||
    (typeof value === 'object' && value !== null && (value as AnyObj)._bsontype === 'ObjectId')
  );
}

function isPlainObject(value: unknown): value is AnyObj {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof RegExp) &&
    !isObjectId(value)
  );
}

/** Deep clone that keeps Dates/RegExps/ObjectIds intact. */
function cloneFilter<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => cloneFilter(v)) as T;
  if (isPlainObject(value)) {
    const out: AnyObj = {};
    for (const [k, v] of Object.entries(value)) out[k] = cloneFilter(v);
    return out as T;
  }
  return value;
}

/** ObjectIds → strings so mingo compares them by value. */
function objectIdsToStrings(value: any): any {
  if (isObjectId(value)) return String(value);
  if (Array.isArray(value)) return value.map(objectIdsToStrings);
  if (isPlainObject(value)) {
    const out: AnyObj = {};
    for (const [k, v] of Object.entries(value)) out[k] = objectIdsToStrings(v);
    return out;
  }
  return value;
}

function getPath(obj: AnyObj | undefined, path: string): any {
  let cur: any = obj;
  for (const part of path.split('.')) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

function compareValues(a: any, b: any): number {
  if (a === b) return 0;
  if (a == null) return b == null ? 0 : -1;
  if (b == null) return 1;
  if (a instanceof Date) a = a.getTime();
  if (b instanceof Date) b = b.getTime();
  if (isObjectId(a)) a = String(a);
  if (isObjectId(b)) b = String(b);
  if (typeof a !== typeof b) {
    a = String(a);
    b = String(b);
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

type SortEntry = [string, 1 | -1];

function parseSort(spec: unknown): SortEntry[] {
  if (!spec) return [];
  if (typeof spec === 'string') {
    return spec
      .split(/\s+/)
      .filter(Boolean)
      .map((token): SortEntry => (token.startsWith('-') ? [token.slice(1), -1] : [token, 1]));
  }
  return Object.entries(spec as AnyObj).map(([key, dir]): SortEntry => {
    const d = String(dir).toLowerCase();
    return [key, d === '-1' || d === 'desc' || d === 'descending' ? -1 : 1];
  });
}

type Projection = { include: string[]; exclude: string[] } | null;

function parseProjection(spec: unknown): Projection {
  if (!spec) return null;
  const include: string[] = [];
  const exclude: string[] = [];
  if (typeof spec === 'string') {
    for (const token of spec.split(/\s+/).filter(Boolean)) {
      if (token.startsWith('-')) exclude.push(token.slice(1));
      else include.push(token.replace(/^\+/, ''));
    }
  } else if (typeof spec === 'object') {
    for (const [key, on] of Object.entries(spec as AnyObj)) {
      if (on === 0 || on === false) exclude.push(key);
      else include.push(key);
    }
  }
  return include.length || exclude.length ? { include, exclude } : null;
}

function applyProjection(obj: AnyObj, projection: Projection): AnyObj {
  if (!projection) return obj;
  const { include, exclude } = projection;
  if (include.length) {
    const out: AnyObj = {};
    if (!exclude.includes('_id')) out._id = obj._id;
    for (const path of include) {
      const top = path.split('.')[0];
      if (top in obj) out[top] = obj[top];
    }
    return out;
  }
  const out: AnyObj = { ...obj };
  for (const path of exclude) delete out[path.split('.')[0]];
  return out;
}

interface Loaded {
  doc: MongooseDoc;
  obj: AnyObj;
  /** Row version (Postgres xmin) when read, for compare-and-set writes. */
  ver?: string;
}

/** How many times a write retries after another write changed the same row first. */
const WRITE_RETRIES = 30;
/** Short random wait before a retry, so racing writers spread out. */
const backoff = (attempt: number) => new Promise((r) => setTimeout(r, Math.random() * Math.min(10 * attempt, 100)));

export interface UpdateResultLike {
  acknowledged: boolean;
  matchedCount: number;
  modifiedCount: number;
  upsertedCount: number;
  upsertedId: unknown;
}

/** Timestamps are stored as ISO strings, which sort correctly as text. */
const DATE_SORT_KEYS = new Set(['createdAt', 'updatedAt']);

export class PgQuery implements PromiseLike<any> {
  private sortSpec: unknown;
  private skipCount = 0;
  private limitCount: number | undefined;
  private projection: unknown;
  private isLean = false;

  constructor(
    private readonly model: PgModel,
    private readonly filter: AnyObj,
    private readonly single: boolean,
    projection?: unknown,
  ) {
    this.projection = projection;
  }

  sort(spec: unknown) {
    this.sortSpec = spec;
    return this;
  }
  skip(n: number) {
    this.skipCount = Math.max(0, Number(n) || 0);
    return this;
  }
  limit(n: number) {
    this.limitCount = Number(n) > 0 ? Number(n) : undefined;
    return this;
  }
  select(spec: unknown) {
    this.projection = spec;
    return this;
  }
  lean() {
    this.isLean = true;
    return this;
  }

  async exec(): Promise<any> {
    const sort = parseSort(this.sortSpec);
    // Common "latest N" query with no filter: let Postgres sort and cut, instead of loading every row.
    const [only] = sort;
    if (
      sort.length === 1 &&
      only &&
      DATE_SORT_KEYS.has(only[0]) &&
      !this.single &&
      this.limitCount !== undefined &&
      Object.keys(this.filter ?? {}).length === 0
    ) {
      const rows = await this.model._loadLatest(only[0], only[1], this.skipCount, this.limitCount);
      const projection = parseProjection(this.projection);
      return rows.map((r) => (this.isLean ? applyProjection(r.obj, projection) : r.doc));
    }
    let rows = await this.model._load(this.filter, this.sqlFields(sort));
    if (sort.length) {
      rows = [...rows].sort((a, b) => {
        for (const [path, dir] of sort) {
          const c = compareValues(getPath(a.obj, path), getPath(b.obj, path));
          if (c !== 0) return c * dir;
        }
        return 0;
      });
    }
    if (this.skipCount) rows = rows.slice(this.skipCount);
    if (this.single) rows = rows.slice(0, 1);
    else if (this.limitCount !== undefined) rows = rows.slice(0, this.limitCount);

    const projection = parseProjection(this.projection);
    const out = rows.map((r) => (this.isLean ? applyProjection(r.obj, projection) : r.doc));
    return this.single ? (out[0] ?? null) : out;
  }

  /**
   * For a lean query that lists the fields it wants, the top-level fields to read
   * (those, plus any the filter or sort looks at); undefined to read whole rows.
   */
  private sqlFields(sort: Array<[string, number]>): string[] | undefined {
    if (!this.isLean) return undefined;
    const projection = parseProjection(this.projection);
    if (!projection?.include.length || projection.exclude.some((p) => p !== '_id')) return undefined;
    const filterKeys = Object.keys(this.filter ?? {});
    if (filterKeys.some((k) => k.startsWith('$'))) return undefined;
    const tops = [...projection.include, ...filterKeys, ...sort.map(([path]) => path)].map((p) => p.split('.')[0]!);
    return [...new Set(tops)];
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.exec().then(onfulfilled, onrejected);
  }

  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null) {
    return this.exec().catch(onrejected);
  }
}

/** Tables and indexes already in the database, read once per pool (null if that read fails). */
const relationsByPool = new WeakMap<Pool, Promise<Set<string> | null>>();
function existingRelations(pool: Pool) {
  let found = relationsByPool.get(pool);
  if (!found) {
    found = pool
      .query<{ relname: string }>(
        `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = current_schema() AND c.relkind IN ('r', 'i')`,
      )
      .then((r) => new Set(r.rows.map((row) => row.relname)))
      .catch(() => null);
    relationsByPool.set(pool, found);
  }
  return found;
}

export class PgModel {
  readonly modelName: string;
  readonly collectionName: string;
  private readonly table: string;
  private readonly M: Model<any>;
  private readonly createdAtKey: string | null;
  private readonly updatedAtKey: string | null;
  private readonly uniquePaths: string[] = [];
  private readonly ready: Promise<void>;
  /**
   * Writes run one at a time per table, in the order they were issued. Services fire
   * some saves without awaiting them (MongoDB upserts are single atomic ops); this keeps
   * a later delete/update from being overtaken by an earlier, still-running write.
   */
  private writeChain: Promise<unknown> = Promise.resolve();

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.writeChain.then(fn, fn);
    this.writeChain = run.catch(() => undefined);
    return run;
  }

  constructor(
    private readonly pool: Pool,
    name: string,
    schema: Schema,
  ) {
    this.modelName = name;
    const pluralize = mongoose.pluralize() ?? ((s: string) => `${s.toLowerCase()}s`);
    this.collectionName = (schema.get('collection') as string | undefined) || pluralize(name);
    this.table = quoteIdent(this.collectionName);

    this.M = castConnection.models[name] ?? castConnection.model(name, schema, this.collectionName);

    const ts = schema.get('timestamps') as boolean | AnyObj | undefined;
    if (ts) {
      const opts = typeof ts === 'object' ? ts : {};
      this.createdAtKey =
        opts.createdAt === false ? null : typeof opts.createdAt === 'string' ? opts.createdAt : 'createdAt';
      this.updatedAtKey =
        opts.updatedAt === false ? null : typeof opts.updatedAt === 'string' ? opts.updatedAt : 'updatedAt';
    } else {
      this.createdAtKey = null;
      this.updatedAtKey = null;
    }

    schema.eachPath((path, type) => {
      if ((type as AnyObj).options?.unique && IDENT.test(path)) this.uniquePaths.push(path);
    });

    // Route document.save() / document.deleteOne() to Postgres.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    Object.defineProperty(this.M.prototype, 'save', {
      configurable: true,
      writable: true,
      value: async function save(this: MongooseDoc) {
        await self.saveDoc(this);
        return this;
      },
    });
    Object.defineProperty(this.M.prototype, 'deleteOne', {
      configurable: true,
      writable: true,
      value: async function deleteOne(this: MongooseDoc) {
        await self.ensureReady();
        await self.exclusive(() =>
          self.sql(`DELETE FROM ${self.table} WHERE id = $1`, [String(this._id)]),
        );
        return this;
      },
    });

    this.ready = this.init();
    this.ready.catch(() => undefined); // surfaced on first use
  }

  /* ----------------------------------------------------------- setup */

  private async init() {
    // One shared look at what already exists, instead of ~3 DDL statements per
    // table on every cold start. Anything missing is still created below.
    const have = await existingRelations(this.pool);
    const uniqueName = (path: string) => `${this.collectionName}_${path}_key`.toLowerCase().slice(0, 63);
    if (
      have?.has(this.collectionName) &&
      have.has(`${this.collectionName}_doc_gin`) &&
      this.uniquePaths.every((p) => have.has(uniqueName(p)))
    ) {
      return;
    }
    await this.pool.query(
      `CREATE TABLE IF NOT EXISTS ${this.table} (
         id text PRIMARY KEY,
         seq bigserial NOT NULL,
         doc jsonb NOT NULL,
         created_at timestamptz NOT NULL DEFAULT now(),
         updated_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    await this.pool.query(
      `CREATE INDEX IF NOT EXISTS ${quoteIdent(`${this.collectionName}_doc_gin`)} ON ${this.table} USING gin (doc jsonb_path_ops)`,
    );
    for (const path of this.uniquePaths) {
      const indexName = `${this.collectionName}_${path}_key`.toLowerCase().slice(0, 63);
      try {
        await this.pool.query(
          `CREATE UNIQUE INDEX IF NOT EXISTS ${quoteIdent(indexName)} ON ${this.table} ((doc->>'${path}'))`,
        );
      } catch (error) {
        console.warn(
          `[PgModel] Could not create unique index on ${this.collectionName}.${path}: ${String(error)}`,
        );
      }
    }
  }

  async ensureReady() {
    await this.ready;
  }

  private async sql(text: string, params: unknown[] = []): Promise<QueryResult> {
    try {
      return await this.pool.query(text, params);
    } catch (error) {
      const err = error as AnyObj;
      if (err?.code === '23505') {
        // Same shape callers expect from MongoDB duplicate-key errors.
        const dup = new Error(
          `E11000 duplicate key error collection: ${this.collectionName} ${err.detail ?? ''}`.trim(),
        ) as Error & { code: number; cause: unknown };
        dup.code = 11000;
        dup.cause = error;
        throw dup;
      }
      throw error;
    }
  }

  /* ----------------------------------------------------------- casting / loading */

  private castFilter(filter: AnyObj | undefined): AnyObj {
    const cloned = cloneFilter(filter ?? {});
    try {
      return (this.M.find() as AnyObj).cast(this.M, cloned) as AnyObj;
    } catch {
      return cloned;
    }
  }

  /** Build SQL WHERE for the parts of the filter Postgres can answer exactly or as a superset. */
  private pushdown(filter: AnyObj): { where: string; params: unknown[] } {
    const clauses: string[] = [];
    const params: unknown[] = [];
    const contains: AnyObj = {};

    for (const [key, value] of Object.entries(filter)) {
      if (key.startsWith('$')) continue;
      if (key === '_id') {
        if (typeof value === 'string') {
          params.push(value);
          clauses.push(`id = $${params.length}`);
        } else if (
          isPlainObject(value) &&
          Array.isArray(value.$in) &&
          Object.keys(value).length === 1 &&
          value.$in.every((v: unknown) => typeof v === 'string')
        ) {
          params.push(value.$in);
          clauses.push(`id = ANY($${params.length}::text[])`);
        }
        continue;
      }
      if (!IDENT.test(key)) continue;
      const schemaType = this.M.schema.path(key) as AnyObj | undefined;
      if (!schemaType || !PUSHDOWN_TYPES.has(schemaType.instance)) continue;

      if (['string', 'number', 'boolean'].includes(typeof value)) {
        contains[key] = value;
      } else if (isPlainObject(value) && Object.keys(value).length === 1) {
        if (['string', 'number', 'boolean'].includes(typeof value.$eq)) {
          contains[key] = value.$eq;
        } else if (
          Array.isArray(value.$in) &&
          value.$in.length > 0 &&
          value.$in.every((v: unknown) => typeof v === 'string')
        ) {
          params.push(value.$in);
          clauses.push(`doc->>'${key}' = ANY($${params.length}::text[])`);
        }
      }
    }

    if (Object.keys(contains).length) {
      params.push(JSON.stringify(contains));
      clauses.push(`doc @> $${params.length}::jsonb`);
    }
    return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
  }

  private hydrate(raw: AnyObj): Loaded {
    const doc = this.M.hydrate(raw) as MongooseDoc;
    const obj = doc.toObject({ flattenMaps: true, depopulate: true }) as AnyObj;
    return { doc, obj };
  }

  /** @internal Load + match documents (insertion order). */
  /** Newest (or oldest) rows by a timestamp field, sorted and limited in SQL. */
  async _loadLatest(path: string, dir: 1 | -1, skip: number, limit: number): Promise<Loaded[]> {
    await this.ensureReady();
    const order = dir === -1 ? 'DESC' : 'ASC';
    const result = await this.sql(
      `SELECT doc FROM ${this.table} ORDER BY doc->>'${path.replace(/[^A-Za-z]/g, '')}' ${order} NULLS LAST, seq ${order} OFFSET $1 LIMIT $2`,
      [skip, limit],
    );
    return result.rows.map((row) => this.hydrate(row.doc as AnyObj));
  }

  async _load(filter: AnyObj | undefined, fields?: string[]): Promise<Loaded[]> {
    await this.ensureReady();
    const casted = objectIdsToStrings(this.castFilter(filter)) as AnyObj;
    const { where, params } = this.pushdown(casted);
    // Only some top-level fields wanted: let Postgres leave the rest (e.g. photos) behind.
    let select = 'doc';
    if (fields?.length) {
      params.push(['_id', ...fields]);
      select = `(SELECT coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) FROM jsonb_each(doc) e WHERE e.key = ANY($${params.length}::text[])) AS doc`;
    }
    const result = await this.sql(
      `SELECT ${select}, xmin::text AS ver FROM ${this.table} ${where} ORDER BY seq`,
      params,
    );
    const loaded = result.rows.map((row) => ({ ...this.hydrate(row.doc as AnyObj), ver: row.ver as string }));
    if (Object.keys(casted).length === 0) return loaded;
    const matcher = new MingoQuery(casted);
    return loaded.filter(({ obj }) => matcher.test({ ...obj, _id: String(obj._id) }));
  }

  /** One row by id, re-checked against a filter (null if gone or no longer matching). */
  private async reloadMatching(id: string, filter: AnyObj | undefined): Promise<Loaded | null> {
    const result = await this.sql(`SELECT doc, xmin::text AS ver FROM ${this.table} WHERE id = $1`, [id]);
    const row = result.rows[0];
    if (!row) return null;
    const loaded = { ...this.hydrate(row.doc as AnyObj), ver: row.ver as string };
    const casted = objectIdsToStrings(this.castFilter(filter)) as AnyObj;
    if (Object.keys(casted).length && !new MingoQuery(casted).test({ ...loaded.obj, _id: String(loaded.obj._id) })) {
      return null;
    }
    return loaded;
  }

  /**
   * Writes an existing row only if nobody changed it since it was read (same xmin).
   * Every server instance shares this check, so concurrent updates can't overwrite
   * each other or both pass the same condition.
   */
  private async writeIfUnchanged(doc: MongooseDoc, ver: string): Promise<boolean> {
    if (this.updatedAtKey) doc.set(this.updatedAtKey, new Date());
    await doc.validate();
    const plain = doc.toObject({ depopulate: true, flattenMaps: true });
    const result = await this.sql(
      `UPDATE ${this.table} SET doc = $2::jsonb, updated_at = now() WHERE id = $1 AND xmin::text = $3`,
      [String(plain._id), JSON.stringify(plain), ver],
    );
    return (result.rowCount ?? 0) === 1;
  }

  /* ----------------------------------------------------------- writes */

  /** document.save() — serialized with other writes to this table. */
  private async saveDoc(doc: MongooseDoc) {
    await this.ensureReady();
    await this.exclusive(async () => {
      if (doc.isNew) {
        await this.writeRow(doc);
        return;
      }
      // Like Mongoose ($set of modified paths): apply this doc's changes onto the latest
      // stored row, so fields changed elsewhere since it was loaded are not overwritten.
      for (let attempt = 0; attempt < WRITE_RETRIES; attempt++) {
        if (attempt) await backoff(attempt);
        const latest = await this.reloadMatching(String(doc._id), undefined);
        if (!latest) return; // deleted meanwhile — don't resurrect it
        for (const path of doc.directModifiedPaths()) latest.doc.set(path, doc.get(path));
        if (await this.writeIfUnchanged(latest.doc, latest.ver!)) {
          doc.isNew = false;
          return;
        }
      }
      throw new Error(`${this.collectionName}: too many changes at once, try again`);
    });
  }

  /** Validate + write one document. Caller holds the write lock. */
  private async writeRow(doc: MongooseDoc) {
    const now = new Date();
    const isNew = doc.isNew;
    if (this.updatedAtKey) doc.set(this.updatedAtKey, now);
    if (isNew && this.createdAtKey && !doc.get(this.createdAtKey)) doc.set(this.createdAtKey, now);

    await doc.validate();

    const plain = doc.toObject({ depopulate: true, flattenMaps: true });
    const id = String(plain._id);
    const json = JSON.stringify(plain);

    if (isNew) {
      await this.sql(`INSERT INTO ${this.table} (id, doc) VALUES ($1, $2::jsonb)`, [id, json]);
    } else {
      await this.sql(
        `INSERT INTO ${this.table} (id, doc) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET doc = EXCLUDED.doc, updated_at = now()`,
        [id, json],
      );
    }
    doc.isNew = false;
  }

  private applyUpdate(doc: MongooseDoc, update: AnyObj, inserting: boolean) {
    const hasOperators = Object.keys(update).some((k) => k.startsWith('$'));
    const ops: AnyObj = hasOperators ? update : { $set: update };

    for (const [op, fields] of Object.entries(ops)) {
      if (!fields || typeof fields !== 'object') continue;
      for (const [path, value] of Object.entries(fields as AnyObj)) {
        if (path === '_id') continue;
        switch (op) {
          case '$set':
            doc.set(path, value);
            break;
          case '$setOnInsert':
            if (inserting) doc.set(path, value);
            break;
          case '$unset':
            doc.set(path, undefined);
            break;
          case '$inc':
            doc.set(path, (Number(doc.get(path)) || 0) + Number(value));
            break;
          case '$push':
          case '$addToSet': {
            const current = [...((doc.get(path) as unknown[]) ?? [])];
            const items =
              isPlainObject(value) && Array.isArray(value.$each) ? value.$each : [value];
            for (const item of items) {
              if (
                op === '$addToSet' &&
                current.some((c) => JSON.stringify(c) === JSON.stringify(item))
              ) {
                continue;
              }
              current.push(item);
            }
            doc.set(path, current);
            break;
          }
          case '$pull': {
            const current = (doc.get(path) as unknown[]) ?? [];
            doc.set(
              path,
              current.filter((c) => JSON.stringify(c) !== JSON.stringify(value)),
            );
            break;
          }
          default:
            throw new Error(`PgModel: unsupported update operator ${op}`);
        }
      }
    }
  }

  /** Equality fields from a filter become the base of an upserted document. */
  private upsertBase(filter: AnyObj): AnyObj {
    const base: AnyObj = {};
    for (const [key, value] of Object.entries(filter ?? {})) {
      if (key.startsWith('$') || key.includes('.')) continue;
      if (isPlainObject(value)) {
        if ('$eq' in value) base[key] = value.$eq;
        continue;
      }
      base[key] = value;
    }
    return base;
  }

  private async updateImpl(
    filter: AnyObj,
    update: AnyObj,
    options: AnyObj | undefined,
    many: boolean,
  ): Promise<UpdateResultLike> {
    const rows = await this._load(filter);
    const targets = many ? rows : rows.slice(0, 1);

    if (targets.length === 0) {
      if (options?.upsert) {
        const doc = new this.M(this.upsertBase(filter)) as MongooseDoc;
        this.applyUpdate(doc, update, true);
        await this.writeRow(doc);
        return {
          acknowledged: true,
          matchedCount: 0,
          modifiedCount: 0,
          upsertedCount: 1,
          upsertedId: doc._id,
        };
      }
      return {
        acknowledged: true,
        matchedCount: 0,
        modifiedCount: 0,
        upsertedCount: 0,
        upsertedId: null,
      };
    }

    let modified = 0;
    let matched = 0;
    for (const target of targets) {
      let current: Loaded | null = target;
      let attempt = 0;
      while (current) {
        this.applyUpdate(current.doc, update, false);
        if (!current.doc.isModified()) {
          matched += 1;
          break;
        }
        if (await this.writeIfUnchanged(current.doc, current.ver!)) {
          matched += 1;
          modified += 1;
          break;
        }
        // Someone else changed this row first: read it again and re-check the filter,
        // so a condition like {goodsPayout: {$exists: false}} can only pass once.
        if (++attempt >= WRITE_RETRIES) throw new Error(`${this.collectionName}: too many changes at once, try again`);
        await backoff(attempt);
        current = await this.reloadMatching(String(current.obj._id), filter);
      }
    }
    return {
      acknowledged: true,
      matchedCount: matched,
      modifiedCount: modified,
      upsertedCount: 0,
      upsertedId: null,
    };
  }

  private async deleteImpl(filter: AnyObj | undefined, many: boolean) {
    await this.ensureReady();
    if (many && (!filter || Object.keys(filter).length === 0)) {
      const result = await this.sql(`DELETE FROM ${this.table}`);
      return { acknowledged: true, deletedCount: result.rowCount ?? 0 };
    }
    const rows = await this._load(filter);
    const ids = (many ? rows : rows.slice(0, 1)).map((r) => String(r.obj._id));
    if (ids.length === 0) return { acknowledged: true, deletedCount: 0 };
    const result = await this.sql(`DELETE FROM ${this.table} WHERE id = ANY($1::text[])`, [ids]);
    return { acknowledged: true, deletedCount: result.rowCount ?? 0 };
  }

  /**
   * Import a raw document (e.g. read from MongoDB) keeping its _id, timestamps and fields.
   * Re-running is safe: existing rows with the same _id are overwritten.
   */
  async upsertRaw(raw: AnyObj): Promise<'inserted' | 'updated'> {
    await this.ensureReady();
    const doc = this.M.hydrate(raw) as MongooseDoc;
    const plain = doc.toObject({ depopulate: true, flattenMaps: true });
    const result = await this.exclusive(() =>
      this.sql(
        `INSERT INTO ${this.table} (id, doc) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET doc = EXCLUDED.doc, updated_at = now()
         RETURNING (xmax = 0) AS inserted`,
        [String(plain._id), JSON.stringify(plain)],
      ),
    );
    return result.rows[0]?.inserted ? 'inserted' : 'updated';
  }

  /* ----------------------------------------------------------- Mongoose-compatible API */

  find(filter: AnyObj = {}, projection?: unknown) {
    return new PgQuery(this, filter, false, projection);
  }

  findOne(filter: AnyObj = {}, projection?: unknown) {
    return new PgQuery(this, filter, true, projection);
  }

  findById(id: unknown, projection?: unknown) {
    return new PgQuery(this, { _id: id }, true, projection);
  }

  async exists(filter: AnyObj) {
    const rows = await this._load(filter);
    return rows.length ? { _id: rows[0].obj._id } : null;
  }

  async countDocuments(filter: AnyObj = {}) {
    if (Object.keys(filter).length === 0) {
      await this.ensureReady();
      const result = await this.sql(`SELECT count(*)::int AS n FROM ${this.table}`);
      return result.rows[0]?.n ?? 0;
    }
    return (await this._load(filter)).length;
  }

  estimatedDocumentCount() {
    return this.countDocuments({});
  }

  async distinct(field: string, filter: AnyObj = {}) {
    const rows = await this._load(filter);
    const seen = new Map<string, unknown>();
    for (const { obj } of rows) {
      const value = getPath(obj, field);
      for (const v of Array.isArray(value) ? value : [value]) {
        if (v === undefined) continue;
        const key = v instanceof Date ? `d:${v.getTime()}` : JSON.stringify(v);
        if (!seen.has(key)) seen.set(key, v);
      }
    }
    return [...seen.values()];
  }

  create(input: AnyObj | AnyObj[], ...rest: AnyObj[]): Promise<any> {
    return this.exclusive(() => this.createUnlocked(input, ...rest));
  }

  private async createUnlocked(input: AnyObj | AnyObj[], ...rest: AnyObj[]): Promise<any> {
    if (Array.isArray(input)) {
      const out: MongooseDoc[] = [];
      for (const data of input) out.push(await this.createOne(data));
      return out;
    }
    if (rest.length) {
      const out: MongooseDoc[] = [await this.createOne(input)];
      for (const data of rest) out.push(await this.createOne(data));
      return out;
    }
    return this.createOne(input);
  }

  insertMany(docs: AnyObj[]) {
    return this.create(docs);
  }

  private async createOne(data: AnyObj) {
    await this.ensureReady();
    const doc = new this.M(data) as MongooseDoc;
    await this.writeRow(doc);
    return doc;
  }

  updateOne(filter: AnyObj, update: AnyObj, options?: AnyObj) {
    return this.exclusive(() => this.updateImpl(filter, update, options, false));
  }

  updateMany(filter: AnyObj, update: AnyObj, options?: AnyObj) {
    return this.exclusive(() => this.updateImpl(filter, update, options, true));
  }

  async findOneAndUpdate(filter: AnyObj, update: AnyObj, options?: AnyObj) {
    const before = await this._load(filter);
    await this.exclusive(() => this.updateImpl(filter, update, options, false));
    if (options?.new || options?.returnDocument === 'after') {
      const id = before[0]?.obj._id;
      const after = id ? await this._load({ _id: id }) : await this._load(filter);
      return after[0] ? (options?.lean ? after[0].obj : after[0].doc) : null;
    }
    return before[0] ? (options?.lean ? before[0].obj : before[0].doc) : null;
  }

  deleteOne(filter: AnyObj = {}) {
    return this.exclusive(() => this.deleteImpl(filter, false));
  }

  deleteMany(filter: AnyObj = {}) {
    return this.exclusive(() => this.deleteImpl(filter, true));
  }

  bulkWrite(ops: AnyObj[]) {
    return this.exclusive(() => this.bulkWriteUnlocked(ops));
  }

  private async bulkWriteUnlocked(ops: AnyObj[]) {
    const totals = {
      ok: 1,
      insertedCount: 0,
      matchedCount: 0,
      modifiedCount: 0,
      deletedCount: 0,
      upsertedCount: 0,
    };
    for (const op of ops) {
      if (op.insertOne) {
        await this.createOne(op.insertOne.document ?? op.insertOne);
        totals.insertedCount += 1;
      } else if (op.updateOne || op.updateMany) {
        const spec = op.updateOne ?? op.updateMany;
        const r = await this.updateImpl(spec.filter, spec.update, spec, Boolean(op.updateMany));
        totals.matchedCount += r.matchedCount;
        totals.modifiedCount += r.modifiedCount;
        totals.upsertedCount += r.upsertedCount;
      } else if (op.replaceOne) {
        const spec = op.replaceOne;
        const rows = await this._load(spec.filter);
        if (rows[0]) {
          rows[0].doc.overwrite(spec.replacement);
          await this.writeRow(rows[0].doc);
          totals.matchedCount += 1;
          totals.modifiedCount += 1;
        } else if (spec.upsert) {
          await this.createOne(spec.replacement);
          totals.upsertedCount += 1;
        }
      } else if (op.deleteOne || op.deleteMany) {
        const spec = op.deleteOne ?? op.deleteMany;
        const r = await this.deleteImpl(spec.filter, Boolean(op.deleteMany));
        totals.deletedCount += r.deletedCount;
      } else {
        throw new Error(`PgModel: unsupported bulkWrite op ${Object.keys(op).join(',')}`);
      }
    }
    return totals;
  }

  async aggregate(pipeline: AnyObj[] = []) {
    let stages = pipeline;
    let filter: AnyObj = {};
    if (stages[0]?.$match) {
      filter = stages[0].$match;
      stages = stages.slice(1);
    }
    const rows = await this._load(filter);
    const docs = rows.map(({ obj }) => ({ ...obj, _id: String(obj._id) }));
    return stages.length ? new Aggregator(stages).run(docs) : docs;
  }
}
