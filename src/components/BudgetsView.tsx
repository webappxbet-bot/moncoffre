import { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Edit2, X } from 'lucide-react';
import { CATEGORIES, CURRENCIES } from '../data/defaults';
import type { CategoryBudget, CurrencyCode, Transaction } from '../types/finance';
import { formatMoney, getMonthKey } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface BudgetsViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  selectedMonth: string;
  budgets: CategoryBudget[];
  currency: CurrencyCode;
  onSetBudgetLimit: (categoryId: string, monthlyLimit: number) => void;
}

export function BudgetsView({
  transactions,
  allTransactions,
  selectedMonth,
  budgets,
  currency,
  onSetBudgetLimit,
}: BudgetsViewProps) {
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState('');

  const expenseCategories = useMemo(
    () => CATEGORIES.filter((c) => c.type === 'expense'),
    []
  );

  const symbol = CURRENCIES[currency]?.symbol ?? 'FCFA';

  // When viewing "Tout" (all periods), scale monthly limits by the number of active months
  const activeMonthsCount = useMemo(() => {
    if (selectedMonth !== 'all') return 1;
    const months = new Set(allTransactions.map((t) => getMonthKey(t.date)));
    return Math.max(1, months.size);
  }, [selectedMonth, allTransactions]);

  const rows = useMemo(() => {
    const spentByCat = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        spentByCat.set(t.category, (spentByCat.get(t.category) ?? 0) + t.amount);
      });

    return expenseCategories.map((cat) => {
      const monthlyLimit =
        budgets.find((b) => b.categoryId === cat.id)?.monthlyLimit ?? 0;
      const effectiveLimit = monthlyLimit * activeMonthsCount;
      const spent = spentByCat.get(cat.id) ?? 0;
      const pct = effectiveLimit > 0 ? Math.round((spent / effectiveLimit) * 100) : 0;
      return { cat, monthlyLimit, effectiveLimit, spent, pct };
    });
  }, [transactions, budgets, expenseCategories, activeMonthsCount]);

  const totalEffectiveBudget = rows.reduce((s, r) => s + r.effectiveLimit, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spent, 0);
  const overallPct =
    totalEffectiveBudget > 0 ? Math.round((totalSpent / totalEffectiveBudget) * 100) : 0;

  const startEdit = (catId: string, currentMonthlyLimit: number) => {
    setEditingCat(catId);
    setDraftValue(currentMonthlyLimit > 0 ? String(currentMonthlyLimit) : '');
  };

  const saveEdit = (catId: string) => {
    const val = parseFloat((draftValue || '0').replace(',', '.'));
    if (!Number.isNaN(val) && val >= 0) {
      onSetBudgetLimit(catId, val);
    }
    setEditingCat(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Budgets par catégorie
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Fixez des plafonds mensuels pour maîtriser vos dépenses.
          {selectedMonth === 'all' && activeMonthsCount > 1 && (
            <span className="ml-1 font-semibold text-[#15803d] dark:text-[#4ade80]">
              (Vue globale ajustée sur {activeMonthsCount} mois d’activité)
            </span>
          )}
        </p>
      </div>

      {/* Overall Summary */}
      <div className="rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300/80 dark:border-zinc-800 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {selectedMonth === 'all' && activeMonthsCount > 1
                ? `Budget cumulé (${activeMonthsCount} mois)`
                : 'Budget mensuel global'}
            </span>
            <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatMoney(totalSpent, currency)}{' '}
              <span className="text-sm font-semibold text-slate-400">
                / {formatMoney(totalEffectiveBudget, currency)}
              </span>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
              overallPct >= 100
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {overallPct >= 100 ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {overallPct}% utilisé
          </span>
        </div>

        <div className="h-3 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              overallPct >= 100 ? 'bg-rose-600' : 'bg-dark-gold'
            }`}
            style={{ width: `${Math.min(100, overallPct)}%` }}
          />
        </div>
      </div>

      {/* Category Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rows.map(({ cat, monthlyLimit, effectiveLimit, spent, pct }) => {
          const isOver = effectiveLimit > 0 && spent > effectiveLimit;
          const isWarn = effectiveLimit > 0 && pct >= 75 && !isOver;
          const remaining = effectiveLimit - spent;

          return (
            <div
              key={cat.id}
              className="rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300/80 dark:border-zinc-800 p-5 shadow-xs space-y-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: cat.color }}
                  >
                    <CategoryIcon name={cat.icon} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {cat.label}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Dépensé : <span className="font-semibold">{formatMoney(spent, currency)}</span>
                    </p>
                  </div>
                </div>

                {editingCat === cat.id ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      autoFocus
                      value={draftValue}
                      onChange={(e) => setDraftValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveEdit(cat.id);
                        if (e.key === 'Escape') setEditingCat(null);
                      }}
                      placeholder={`Mensuel (${symbol})`}
                      className="w-28 rounded-lg border border-emerald-600 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(cat.id)}
                      className="p-1.5 rounded-lg bg-dark-gold text-white cursor-pointer"
                      title="Valider"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(cat.id, monthlyLimit)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer tabular-nums"
                      title="Modifier le plafond mensuel"
                    >
                      <Edit2 className="w-3 h-3" />
                      {monthlyLimit > 0
                        ? `${formatMoney(monthlyLimit, currency)} / mois`
                        : 'Définir'}
                    </button>
                    {monthlyLimit > 0 && (
                      <button
                        type="button"
                        onClick={() => onSetBudgetLimit(cat.id, 0)}
                        className="p-1.5 rounded-lg text-rose-500 bg-rose-50/80 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
                        title="Effacer ce plafond"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {effectiveLimit > 0 ? (
                <div className="space-y-1.5">
                  <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isOver
                          ? 'bg-rose-500'
                          : isWarn
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span
                      className={`font-semibold ${
                        isOver
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {pct}% du plafond
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {remaining >= 0
                        ? `Reste ${formatMoney(remaining, currency)}`
                        : `Dépassé de ${formatMoney(Math.abs(remaining), currency)}`}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Aucun plafond défini pour cette catégorie.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
