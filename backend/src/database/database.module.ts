import { DynamicModule, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule, ModelDefinition, getModelToken } from '@nestjs/mongoose';
import { getDbDriver } from './db-driver';
import { PgService } from './pg.service';

/**
 * Database switch for the whole API.
 *  - postgres (Neon): DATABASE_URL set, or DB_DRIVER=postgres
 *  - mongo:           DB_DRIVER=mongo, or no DATABASE_URL (uses MONGODB_URI)
 *
 * Services keep using @InjectModel(...) — in postgres mode the injected model is a PgModel
 * with the same API, backed by a Neon table per collection.
 */
@Module({})
export class DatabaseModule {
  static forRoot(): DynamicModule {
    if (getDbDriver() === 'mongo') {
      return {
        module: DatabaseModule,
        imports: [
          MongooseModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService) => ({
              uri: config.get<string>('mongoUri'),
            }),
          }),
        ],
      };
    }
    return {
      module: DatabaseModule,
      global: true,
      providers: [PgService],
      exports: [PgService],
    };
  }

  static forFeature(models: ModelDefinition[]): DynamicModule {
    if (getDbDriver() === 'mongo') {
      return {
        module: DatabaseFeatureModule,
        imports: [MongooseModule.forFeature(models)],
        exports: [MongooseModule],
      };
    }
    const providers = models.map((definition) => ({
      provide: getModelToken(definition.name),
      useFactory: (pg: PgService) => pg.model(definition.name, definition.schema),
      inject: [PgService],
    }));
    return {
      module: DatabaseFeatureModule,
      providers,
      exports: providers.map((p) => p.provide),
    };
  }
}

/** Holder class for per-feature model registrations (re-export it to share models). */
@Module({})
export class DatabaseFeatureModule {}
