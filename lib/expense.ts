export const currencies = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'CNY', 'HKD', 'INR', 'JPY', 'KRW', 'BRL', 'SGD'];

// Use the receipt currency's precision, never round an invalid entry or convert FX.
export function receiptTotal(value: string, currency: string) {
  if (!currencies.includes(currency)) return null;
  const format = new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' });
  const digits = format.resolvedOptions().maximumFractionDigits;
  const amount = value.trim();
  const pattern = digits === 0 ? /^\d{1,8}$/ : /^\d{1,8}(?:\.\d{1,2})?$/;
  if (!pattern.test(amount) || Number(amount) <= 0) return null;
  return format.format(Number(amount));
}

export function localToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
