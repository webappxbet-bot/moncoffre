import { CURRENCIES } from '../data/defaults';
import type { CurrencyCode, Transaction } from '../types/finance';

export function formatMoney(amount: number, currency: CurrencyCode = 'XOF', compact = false): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.XOF;
  if (compact) {
    if (Math.abs(amount) >= 1_000_000) {
      const val = (amount / 1_000_000).toLocaleString(cfg.locale, {
        maximumFractionDigits: 1,
      });
      return `${val} M`;
    }
    if (Math.abs(amount) >= 1_000) {
      const val = (amount / 1_000).toLocaleString(cfg.locale, {
        maximumFractionDigits: 0,
      });
      return `${val} k`;
    }
  }

  const formatted = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  }).format(amount);

  return `${formatted} ${cfg.symbol}`;
}

export function formatDateFR(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7); // YYYY-MM
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'all') return 'Toutes les périodes';
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  const label = date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatMonthShort(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  const label = date.toLocaleDateString('fr-FR', { month: 'short' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getLastNMonthKeys(n: number, anchorMonth?: string): string[] {
  const keys: string[] = [];
  let y: number;
  let m: number;
  if (anchorMonth && anchorMonth !== 'all') {
    [y, m] = anchorMonth.split('-').map(Number);
  } else {
    const now = new Date();
    y = now.getFullYear();
    m = now.getMonth() + 1;
  }
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

export function convertCurrencyAmount(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode
): number {
  if (from === to) return amount;
  const fromCfg = CURRENCIES[from] ?? CURRENCIES.XOF;
  const toCfg = CURRENCIES[to] ?? CURRENCIES.XOF;
  const inEur = amount / fromCfg.rateFromEUR;
  const converted = inEur * toCfg.rateFromEUR;
  const factor = Math.pow(10, toCfg.decimals);
  return Math.round(converted * factor) / factor;
}

export function getDefaultDateForMonth(selectedMonth: string): string {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const currentMk = getCurrentMonthKey();
  if (!selectedMonth || selectedMonth === 'all' || selectedMonth === currentMk) {
    return todayIso;
  }
  const [y, m] = selectedMonth.split('-').map(Number);
  if (!y || !m) return todayIso;
  const daysInTargetMonth = new Date(y, m, 0).getDate();
  const day = Math.min(today.getDate(), daysInTargetMonth);
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function exportTransactionsToCSV(transactions: Transaction[]): void {
  const headers = ['Date', 'Type', 'Titre', 'Catégorie', 'Montant', 'Note'];
  const typeLabels = {
    income: 'Entrée',
    expense: 'Dépense',
    savings: 'Épargne',
  };

  const rows = transactions.map((t) => [
    t.date,
    typeLabels[t.type],
    `"${(t.title || '').replace(/"/g, '""')}"`,
    t.category,
    t.amount.toFixed(2),
    `"${(t.note || '').replace(/"/g, '""')}"`,
  ]);

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `moncoffre-operations-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
