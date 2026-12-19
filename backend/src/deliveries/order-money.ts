/** Money on an order that more than one part of the app needs to agree on. */
type MoneyFields = { price?: number | null; goodsAmount?: number | null; collectGoods?: boolean | null };

const round = (n: number) => Math.round(n * 100) / 100;

/** Goods money Parcela collects for a "one payment" business (0 for everyone else). */
export function goodsToCollect(o: MoneyFields) {
  return o.collectGoods && o.goodsAmount && o.goodsAmount > 0 ? round(o.goodsAmount) : 0;
}

/** What the customer pays Parcela: the delivery fee, plus the goods for "one payment" businesses. */
export function amountDue(o: MoneyFields) {
  return round((o.price ?? 0) + goodsToCollect(o));
}
