const WHOLE_RUPEES = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const WITH_PAISE = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an amount in Indian rupees: 1350.25 -> "₹1,350.25", 266 -> "₹266".
 * The backend sends money as text ("1350.25"), so both text and numbers are
 * accepted. Anything that is not a number gives an empty string.
 */
export function formatCurrency(amount: number | string): string {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(value)) {
    return '';
  }
  return Number.isInteger(value) ? WHOLE_RUPEES.format(value) : WITH_PAISE.format(value);
}
