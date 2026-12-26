import { format, isValid, parseISO } from 'date-fns';

export function formatCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = Math.abs(safe).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function formatDate(value?: string, pattern: string = 'dd MMM yyyy'): string {
  if (!value) return '—';
  const d = parseISO(value);
  if (!isValid(d)) return value;
  return format(d, pattern);
}

export function formatDateTime(value?: string): string {
  if (!value) return '—';
  const d = parseISO(value);
  if (!isValid(d)) return value;
  return format(d, 'dd MMM yyyy, hh:mm a');
}

export function slugStatus(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function createId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createNextRef(prefix: string, existingRefs: string[]): string {
  let max = 0;
  for (const ref of existingRefs) {
    const match = ref.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}

export function hoursBetween(startIso: string, endIso: string): number {
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return Math.round(((e - s) / 3600000) * 10) / 10;
}
