import { MAX_AMOUNT_PAISE } from './validation';

/**
 * Parses an INR string (e.g. "1250", "1,250.5", "₹1,00,000.75") into exact integer paise
 * using string arithmetic to completely avoid IEEE-754 floating-point drift.
 * Returns null if invalid, negative, or exceeding MAX_AMOUNT_PAISE.
 */
export function parseInrToPaise(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const [rupeePart, paisePart = ''] = cleaned.split('.');
  const rupees = BigInt(rupeePart);
  const paiseStr = paisePart.padEnd(2, '0');
  const paise = BigInt(paiseStr);
  const total = rupees * 100n + paise;

  if (total < 0n || total > BigInt(MAX_AMOUNT_PAISE)) return null;
  return Number(total);
}

/**
 * Parses a percentage string (e.g. "33.33", "25", "100.00") into exact integer basis points
 * where 100.00% === 10000 bps. Supports up to 2 decimal places.
 */
export function parsePercentToBps(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[%\s]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const [intPart, fracPart = ''] = cleaned.split('.');
  const bps = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) return null;
  return bps;
}

/**
 * Parses a shares weight string (e.g. "1", "2", "1.5") into integer milli-shares
 * where 1 share === 1000. Supports up to 3 decimal places.
 */
export function parseSharesToMilli(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,3})?$/.test(cleaned)) return null;

  const [intPart, fracPart = ''] = cleaned.split('.');
  const milli = Number(intPart) * 1000 + Number(fracPart.padEnd(3, '0'));
  if (!Number.isSafeInteger(milli) || milli < 0 || milli > 1_000_000_000) return null;
  return milli;
}

/**
 * Converts integer paise to a plain decimal string for form input fields (e.g. 125050 -> "1250.50").
 */
export function paiseToInputString(paise: number): string {
  if (!Number.isInteger(paise)) {
    throw new Error(`Expected integer paise, received ${paise}`);
  }
  const abs = Math.abs(paise);
  const sign = paise < 0 ? '-' : '';
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  if (rem === 0) return `${sign}${rupees}`;
  return `${sign}${rupees}.${String(rem).padStart(2, '0')}`;
}

/**
 * Formats integer basis points (0..10000) into a percentage string (e.g. 3333 -> "33.33").
 */
export function bpsToPercentString(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(2, '0')}`.replace(/0+$/, '');
}

/**
 * Formats integer milli-shares (1000 = 1 share) into a clean decimal string.
 */
export function milliToSharesString(milli: number): string {
  const whole = Math.floor(milli / 1000);
  const frac = milli % 1000;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(3, '0')}`.replace(/0+$/, '');
}

/**
 * Applies Indian numbering system grouping (e.g. 1234567 -> "12,34,567").
 */
function formatIndianInteger(absRupees: bigint): string {
  const s = absRupees.toString();
  if (s.length <= 3) return s;
  const lastThree = s.slice(-3);
  const rest = s.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

export interface FormatInrOptions {
  showSign?: boolean;
  showSymbol?: boolean;
  hideZeroDecimals?: boolean;
}

/**
 * Formats integer paise into a human-readable INR string (e.g. "₹1,23,456.78").
 */
export function formatPaiseToInr(paise: number, options: FormatInrOptions = {}): string {
  if (!Number.isFinite(paise)) return '₹0.00';
  const rounded = Math.trunc(paise);
  const { showSign = false, showSymbol = true, hideZeroDecimals = false } = options;

  const isNeg = rounded < 0;
  const abs = BigInt(Math.abs(rounded));
  const rupees = abs / 100n;
  const rem = Number(abs % 100n);

  const groupedRupees = formatIndianInteger(rupees);
  const decimals = hideZeroDecimals && rem === 0 ? '' : `.${String(rem).padStart(2, '0')}`;
  const symbol = showSymbol ? '₹' : '';

  let sign = '';
  if (isNeg) sign = '−';
  else if (showSign && rounded > 0) sign = '+';

  return `${sign}${symbol}${groupedRupees}${decimals}`;
}
