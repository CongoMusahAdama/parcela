/** Money on an order that more than one part of the app needs to agree on. */
type MoneyFields = { price?: number | null; goodsAmount?: number | null; collectGoods?: boolean | null; goodsFee?: number | null };

const round = (n: number) => Math.round(n * 100) / 100;

/** Goods money Parcela collects for a "one payment" business (0 for everyone else). */
export function goodsToCollect(o: MoneyFields) {
  return o.collectGoods && o.goodsAmount && o.goodsAmount > 0 ? round(o.goodsAmount) : 0;
}

/** What Paystack takes from an online payment in Ghana, in percent. */
export const PAYSTACK_FEE_PERCENT = 1.95;

/**
 * "One payment" businesses pay Paystack's fee on the whole online payment, out of their goods
 * money. 0 when there are no goods, or they cost too little to cover it (Paystack refuses that
 * split), so Parcela pays the fee instead. `actual` is the fee Paystack reported, once paid.
 */
export function businessFee(o: MoneyFields, actual?: number) {
  const goods = goodsToCollect(o);
  const fee = round((amountDue(o) * PAYSTACK_FEE_PERCENT) / 100);
  // 1 cedi of room, so rounding never leaves the business with nothing.
  if (goods < fee + 1) return 0;
  return actual != null && actual >= 0 && actual < goods ? round(actual) : fee;
}

/** What the business receives: the goods money less the Paystack fee, if one was taken. */
export function goodsToSend(o: MoneyFields) {
  return round(goodsToCollect(o) - (o.goodsFee ?? 0));
}

/** What the customer pays Parcela: the delivery fee, plus the goods for "one payment" businesses. */
export function amountDue(o: MoneyFields) {
  return round((o.price ?? 0) + goodsToCollect(o));
}
