import { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Edit2, X } from 'lucide-react';
import { CATEGORIES, CURRENCIES } from '../data/defaults';
import type { CategoryBudget, CurrencyCode, Transaction } from '../types/finance';
import { formatMoney } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface BudgetsViewProps {
  transactions: Transaction[];
  budgets: CategoryBudget[];
  currency: CurrencyCode;
  onSetBudgetLimit: (categoryId: string, monthlyLimit: number) => void;
}

export function BudgetsView({
  transactions,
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

  const symbol = CURRENCIES[currency]?.symbol ?? '€';

  const rows = useMemo(() => {
    const spentByCat = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        spentByCat.set(t.category, (spentByCat.get(t.category) ?? 0) + t.amount);
      });

    return expenseCategories.map((cat) => {
      const limit =
        budgets.find((b) => b.categoryId === cat.id)?.monthlyLimit ?? 0;
      const spent = spentByCat.get(cat.id) ?? 0;
      const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
      return { cat, limit, spent, pct };
    });
  }, [transactions, budgets, expenseCategories]);

  const totalBudget = rows.reduce((s, r) => s + r.limit, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spent, 0);
  const overallPct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;

  const startEdit = (catId: string, currentLimit: number) => {
    setEditingCat(catId);
    setDraftValue(currentLimit > 0 ? String(currentLimit) : '');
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
          Fixez des plafonds mensuels pour maîtriser vos dépenses et protéger votre épargne.
        </p>
      </div>

      {/* Overall Summary */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Budget mensuel global
            </span>
            <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatMoney(totalSpent, currency)}{' '}
              <span className="text-sm font-semibold text-slate-400">
                / {formatMoney(totalBudget, currency)}
              </span>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
              overallPct >= 100
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                : overallPct >= 80
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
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

        <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              overallPct >= 100
                ? 'bg-rose-500'
                : overallPct >= 80
                ? 'bg-amber-500'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.min(100, overallPct)}%` }}
          />
        </div>
      </div>

      {/* Category Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rows.map(({ cat, limit, spent, pct }) => {
          const isOver = limit > 0 && spent > limit;
          const isWarn = limit > 0 && pct >= 75 && !isOver;
          const remaining = limit - spent;

          return (
            <div
              key={cat.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-3.5"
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
                      placeholder={`Plafond (${symbol})`}
                      className="w-24 rounded-lg border border-indigo-400 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(cat.id)}
                      className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                      title="Valider"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(cat.id, limit)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer tabular-nums"
                    >
                      <Edit2 className="w-3 h-3" />
                      {limit > 0 ? formatMoney(limit, currency) : 'Définir'}
                    </button>
                    {limit > 0 && (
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

              {limit > 0 ? (
                <div className="space-y-1.5">
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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
                          : isWarn
                          ? 'text-amber-600 dark:text-amber-400'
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
