import { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Lightbulb,
  Sparkles,
  Target,
} from 'lucide-react';
import { CURRENCIES, getCategoryMeta } from '../data/defaults';
import type {
  CategoryBudget,
  CurrencyCode,
  Transaction,
} from '../types/finance';
import {
  formatMoney,
  formatMonthLabel,
  getCurrentMonthKey,
  getMonthKey,
} from '../utils/format';

interface AssistantViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  selectedMonth: string;
  budgets: CategoryBudget[];
  currency: CurrencyCode;
  onApplyAutoBudgets: (newBudgets: CategoryBudget[]) => void;
}

export function AssistantView({
  transactions,
  allTransactions,
  selectedMonth,
  budgets,
  currency,
  onApplyAutoBudgets,
}: AssistantViewProps) {
  const [appliedBanner, setAppliedBanner] = useState(false);

  const periodStats = useMemo(() => {
    const income = transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const saved = Math.max(
      0,
      transactions
        .filter((t) => t.type === 'savings')
        .reduce((s, t) => s + t.amount, 0)
    );
    const availableBalance = income - expense - saved;

    const currentMk = getCurrentMonthKey();
    const isCurrentMonth = selectedMonth === currentMk;
    const now = new Date();

    let elapsedDays = 30;
    let totalPeriodDays = 30;
    let remainingDays = 1;

    if (isCurrentMonth) {
      elapsedDays = Math.max(1, now.getDate());
      totalPeriodDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      remainingDays = Math.max(1, totalPeriodDays - elapsedDays + 1);
    } else if (selectedMonth !== 'all') {
      const [y, m] = selectedMonth.split('-').map(Number);
      totalPeriodDays = y && m ? new Date(y, m, 0).getDate() : 30;
      elapsedDays = totalPeriodDays;
      remainingDays = totalPeriodDays;
    } else {
      const uniqueMonths = new Set(allTransactions.map((t) => getMonthKey(t.date)));
      const monthCount = Math.max(1, uniqueMonths.size);
      totalPeriodDays = monthCount * 30;
      elapsedDays = totalPeriodDays;
      remainingDays = 30;
    }

    const avgDailyExpense = expense / elapsedDays;
    const projectedPeriodExpense = isCurrentMonth
      ? Math.round(avgDailyExpense * totalPeriodDays)
      : Math.round(expense);

    const safeDailyAllowance = Math.max(0, Math.round(availableBalance / remainingDays));

    // Top expense category
    const byCat = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amount));
    const topCatEntry = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0];
    const topCategory = topCatEntry
      ? { meta: getCategoryMeta(topCatEntry[0]), amount: topCatEntry[1] }
      : null;

    const activeMonthsMultiplier =
      selectedMonth === 'all'
        ? Math.max(1, new Set(allTransactions.map((t) => getMonthKey(t.date))).size)
        : 1;

    const alerts = budgets
      .map((b) => {
        const spent = byCat.get(b.categoryId) ?? 0;
        const limit = b.monthlyLimit * activeMonthsMultiplier;
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
        return { meta: getCategoryMeta(b.categoryId), spent, limit, pct };
      })
      .filter((a) => a.limit > 0 && a.pct >= 80)
      .sort((a, b) => b.pct - a.pct);

    // Average monthly actual savings
    const monthSavings = new Map<string, number>();
    allTransactions
      .filter((t) => t.type === 'savings')
      .forEach((t) => {
        const mk = t.date.slice(0, 7);
        monthSavings.set(mk, (monthSavings.get(mk) ?? 0) + t.amount);
      });
    const avgMonthlySaved =
      monthSavings.size > 0
        ? Array.from(monthSavings.values()).reduce((s, v) => s + v, 0) / monthSavings.size
        : 0;

    return {
      income,
      expense,
      saved,
      availableBalance,
      isCurrentMonth,
      remainingDays,
      totalPeriodDays,
      avgDailyExpense: Math.round(avgDailyExpense),
      projectedPeriodExpense,
      safeDailyAllowance,
      topCategory,
      alerts,
      projected6Months: Math.round(Math.max(0, avgMonthlySaved) * 6),
      projected12Months: Math.round(Math.max(0, avgMonthlySaved) * 12),
    };
  }, [transactions, allTransactions, selectedMonth, budgets]);

  // Auto-distributor state
  const [customSimIncome, setCustomSimIncome] = useState<string | null>(null);
  const simIncome = customSimIncome ?? (periodStats.income > 0 ? String(periodStats.income) : '');
  const [needsPct, setNeedsPct] = useState(50);
  const [wantsPct, setWantsPct] = useState(30);
  const savingsPct = Math.max(0, 100 - needsPct - wantsPct);

  const numericSimIncome = Math.max(0, parseFloat(simIncome.replace(',', '.')) || 0);
  const needsAmount = Math.round((numericSimIncome * needsPct) / 100);
  const wantsAmount = Math.round((numericSimIncome * wantsPct) / 100);
  const saveAmount = Math.round((numericSimIncome * savingsPct) / 100);

  // Goal simulator state
  const [goalTarget, setGoalTarget] = useState('');
  const [goalMonths, setGoalMonths] = useState('6');
  const numericGoalTarget = Math.max(0, parseFloat(goalTarget.replace(',', '.')) || 0);
  const numericGoalMonths = Math.max(1, parseInt(goalMonths, 10) || 1);
  const perMonth = numericGoalTarget > 0 ? Math.ceil(numericGoalTarget / numericGoalMonths) : 0;
  const perWeek = numericGoalTarget > 0 ? Math.ceil(perMonth / 4.33) : 0;
  const perDay = numericGoalTarget > 0 ? Math.ceil(perMonth / 30) : 0;

  const symbol = CURRENCIES[currency]?.symbol ?? 'FCFA';

  const handleApplyBudgets = () => {
    if (numericSimIncome <= 0) return;
    const autoBudgets: CategoryBudget[] = [
      { categoryId: 'logement', monthlyLimit: Math.round(needsAmount * 0.4) },
      { categoryId: 'alimentation', monthlyLimit: Math.round(needsAmount * 0.35) },
      { categoryId: 'transport', monthlyLimit: Math.round(needsAmount * 0.15) },
      { categoryId: 'abonnements', monthlyLimit: Math.round(needsAmount * 0.1) },
      { categoryId: 'loisirs', monthlyLimit: Math.round(wantsAmount * 0.5) },
      { categoryId: 'shopping', monthlyLimit: Math.round(wantsAmount * 0.5) },
    ];
    onApplyAutoBudgets(autoBudgets);
    setAppliedBanner(true);
    setTimeout(() => setAppliedBanner(false), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold mb-2">
          <Sparkles className="w-3.5 h-3.5" />
          Analyses & Simulateurs ({formatMonthLabel(selectedMonth)})
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Calculs & Prévisions
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Votre rythme journalier, votre répartition idéale de budget et votre simulateur d’objectif calculés automatiquement.
        </p>
      </div>

      {/* 1. Automatic Daily Budget & Forecasts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300/80 dark:border-zinc-800 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {periodStats.isCurrentMonth
              ? 'Budget disponible / jour'
              : 'Moyenne disponible / jour'}
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
            {formatMoney(periodStats.safeDailyAllowance, currency)}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
            {periodStats.isCurrentMonth
              ? `Votre solde disponible réparti sur les ${periodStats.remainingDays} jours restants du mois.`
              : `Calculé sur ${periodStats.remainingDays} jours pour la période sélectionnée.`}
          </p>
        </div>

        <div className="rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300/80 dark:border-zinc-800 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Dépense moyenne / jour
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-zinc-900 dark:text-white mt-1.5">
            {formatMoney(periodStats.avgDailyExpense, currency)}{' '}
            <span className="text-xs font-semibold text-zinc-400">/ jour</span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
            {periodStats.isCurrentMonth ? (
              <>
                Projection fin de mois :{' '}
                <span className="font-bold text-zinc-700 dark:text-zinc-200 tabular-nums">
                  {formatMoney(periodStats.projectedPeriodExpense, currency)}
                </span>
              </>
            ) : (
              <>
                Total dépensé sur la période :{' '}
                <span className="font-bold text-zinc-700 dark:text-zinc-200 tabular-nums">
                  {formatMoney(periodStats.projectedPeriodExpense, currency)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300/80 dark:border-zinc-800 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Projection d’épargne
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
            {formatMoney(periodStats.projected12Months, currency)}{' '}
            <span className="text-xs font-semibold text-slate-400">/ an</span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
            Soit environ{' '}
            <span className="font-bold text-zinc-700 dark:text-zinc-200 tabular-nums">
              {formatMoney(periodStats.projected6Months, currency)}
            </span>{' '}
            sur 6 mois à votre rythme réel d’épargne.
          </p>
        </div>
      </div>

      {/* 2. Auto Budget Distributor + Goal Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300/80 dark:border-zinc-800 p-5 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#16a34a]" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Répartiteur automatique de budget
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Calculez automatiquement combien consacrer aux besoins, loisirs et épargne.
                </p>
              </div>
            </div>
            {periodStats.income > 0 && customSimIncome !== null && (
              <button
                type="button"
                onClick={() => setCustomSimIncome(null)}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Utiliser mes entrées ({formatMoney(periodStats.income, currency)})
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Revenu mensuel à répartir ({symbol})
            </label>
            <input
              type="number"
              min="0"
              step="1000"
              placeholder="Entrez un revenu (ex : 100000)"
              value={simIncome}
              onChange={(e) => setCustomSimIncome(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-4 py-2.5 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3.5 border border-slate-200/60 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>Besoins</span>
                <span>{needsPct}%</span>
              </div>
              <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
                {formatMoney(needsAmount, currency)}
              </div>
              <input
                type="range"
                min={30}
                max={75}
                step={5}
                value={needsPct}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setNeedsPct(next);
                  if (next + wantsPct > 95) setWantsPct(Math.max(5, 95 - next));
                }}
                className="w-full mt-2 accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3.5 border border-slate-200/60 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>Envies / Loisirs</span>
                <span>{wantsPct}%</span>
              </div>
              <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
                {formatMoney(wantsAmount, currency)}
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={wantsPct}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (needsPct + next <= 95) setWantsPct(next);
                }}
                className="w-full mt-2 accent-amber-500 cursor-pointer"
              />
            </div>

            <div className="rounded-xl bg-emerald-500/15 p-3.5 border border-emerald-500/30">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <span>Épargne</span>
                <span>{savingsPct}%</span>
              </div>
              <div className="text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {formatMoney(saveAmount, currency)}
              </div>
              <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-2">
                À mettre de côté / mois
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={numericSimIncome <= 0}
              onClick={handleApplyBudgets}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-dark-gold bg-dark-gold-hover disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Appliquer ces plafonds mensuels à mes Budgets
            </button>

            {appliedBanner && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803d] dark:text-[#4ade80]">
                <CheckCircle2 className="w-4 h-4" />
                Budgets mis à jour !
              </span>
            )}
          </div>
        </div>

        {/* Goal Simulator */}
        <div className="lg:col-span-5 rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300/80 dark:border-zinc-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-[#16a34a]" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Simulateur d’objectif
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Combien mettre de côté pour atteindre un montant précis ?
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Objectif ({symbol})
              </label>
              <input
                type="number"
                min="0"
                step="5000"
                placeholder="Ex : 100000"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                En combien de mois ?
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={goalMonths}
                onChange={(e) => setGoalMonths(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2.5 border border-slate-200/60 dark:border-slate-800">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">À épargner / mois</span>
              <span className="font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatMoney(perMonth, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Soit par semaine</span>
              <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                {formatMoney(perWeek, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Soit par jour</span>
              <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                {formatMoney(perDay, currency)}
              </span>
            </div>
          </div>

          {/* Automatic Insights */}
          <div className="pt-2 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              Diagnostic automatique
            </div>
            {periodStats.topCategory ? (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Premier poste de dépense :{' '}
                <span className="font-bold text-slate-900 dark:text-white">
                  {periodStats.topCategory.meta.label}
                </span>{' '}
                ({formatMoney(periodStats.topCategory.amount, currency)}).
                {periodStats.alerts.length > 0 && (
                  <>
                    {' '}
                    Attention :{' '}
                    <span className="font-bold text-rose-600 dark:text-rose-400">
                      {periodStats.alerts[0].meta.label} ({periodStats.alerts[0].pct}%)
                    </span>{' '}
                    approche ou dépasse son plafond.
                  </>
                )}
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                Ajoutez quelques opérations sur l’accueil pour obtenir un diagnostic personnalisé.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
