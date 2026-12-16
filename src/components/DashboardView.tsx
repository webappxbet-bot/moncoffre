import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  PiggyBank,
  Plus,
  Split,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CATEGORIES, CURRENCIES, getCategoryMeta } from '../data/defaults';
import type { ActionResult, IncomeSavingsSplit } from '../hooks/useFinanceStore';
import type {
  CurrencyCode,
  NavTab,
  SavingsGoal,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  formatDateFR,
  formatMoney,
  formatMonthShort,
  getDefaultDateForMonth,
  getLastNMonthKeys,
  getMonthKey,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface DashboardViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  goals: SavingsGoal[];
  selectedMonth: string;
  currency: CurrencyCode;
  darkMode: boolean;
  onAddTransaction: (
    tx: Omit<Transaction, 'id'>,
    newGoalNameIfMissing?: string,
    incomeSplit?: IncomeSavingsSplit
  ) => ActionResult;
  onDeleteTransaction: (id: string) => void;
  onDeleteGoal: (id: string) => void;
  onNavigate: (tab: NavTab) => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function DashboardView({
  transactions,
  allTransactions,
  goals,
  selectedMonth,
  currency,
  darkMode,
  onAddTransaction,
  onDeleteTransaction,
  onDeleteGoal,
  onNavigate,
  onEditTransaction,
}: DashboardViewProps) {
  const [quickType, setQuickType] = useState<TransactionType>('income');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickCategory, setQuickCategory] = useState('salaire');
  const [quickGoalChoice, setQuickGoalChoice] = useState<string>(() =>
    goals[0]?.id ?? '__new__'
  );
  const [newGoalName, setNewGoalName] = useState('');
  const [quickDetail, setQuickDetail] = useState('');
  const [quickDate, setQuickDate] = useState(() => getDefaultDateForMonth(selectedMonth));
  const [quickToast, setQuickToast] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

  // Split fields when declaring an Entrée ("Ce qu'on a épargné dessus & ce qu'on a gardé")
  const [splitSavedStr, setSplitSavedStr] = useState('');
  const [splitSavingsCat, setSplitSavingsCat] = useState('livret');
  const [splitGoalChoice, setSplitGoalChoice] = useState<string>(() =>
    goals[0]?.id ?? '__new__'
  );
  const [splitNewGoalName, setSplitNewGoalName] = useState('');

  useEffect(() => {
    setQuickDate(getDefaultDateForMonth(selectedMonth));
  }, [selectedMonth]);

  useEffect(() => {
    if (goals.length > 0) {
      if (quickGoalChoice === '__new__' && !newGoalName) {
        setQuickGoalChoice(goals[0].id);
      }
      if (splitGoalChoice === '__new__' && !splitNewGoalName) {
        setSplitGoalChoice(goals[0].id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goals.length]);

  const quickCategories = useMemo(
    () => CATEGORIES.filter((c) => c.type === quickType),
    [quickType]
  );
  const savingsTypeCategories = useMemo(
    () => CATEGORIES.filter((c) => c.type === 'savings'),
    []
  );

  const symbol = CURRENCIES[currency]?.symbol ?? 'FCFA';

  const parsedTotalIncome = Math.max(0, parseFloat(quickAmount.replace(',', '.')) || 0);
  const parsedSplitSaved = Math.min(
    parsedTotalIncome,
    Math.max(0, parseFloat(splitSavedStr.replace(',', '.')) || 0)
  );
  const computedKept = Math.max(0, parsedTotalIncome - parsedSplitSaved);

  const handleSavedOnIncomeChange = (raw: string) => {
    setSplitSavedStr(raw);
  };

  const handleKeptOnIncomeChange = (raw: string) => {
    if (parsedTotalIncome <= 0) return;
    const keptVal = Math.min(
      parsedTotalIncome,
      Math.max(0, parseFloat(raw.replace(',', '.')) || 0)
    );
    const nextSaved = Math.max(0, parsedTotalIncome - keptVal);
    setSplitSavedStr(nextSaved > 0 ? String(nextSaved) : '');
  };

  const applySplitPercent = (pct: number) => {
    if (parsedTotalIncome <= 0) return;
    const val = Math.round((parsedTotalIncome * pct) / 100);
    setSplitSavedStr(val > 0 ? String(val) : '');
  };

  const handleQuickTypeSwitch = (next: TransactionType) => {
    setQuickType(next);
    const firstCat = CATEGORIES.find((c) => c.type === next)?.id ?? '';
    setQuickCategory(firstCat);
    if (next === 'savings') {
      setQuickGoalChoice(goals[0]?.id ?? '__new__');
    }
  };

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(quickAmount.replace(',', '.'));
    if (Number.isNaN(numeric) || numeric <= 0) return;

    let res: ActionResult;
    if (quickType === 'savings') {
      const isCreatingNew = goals.length === 0 || quickGoalChoice === '__new__';
      const chosenNewName =
        newGoalName.trim() || getCategoryMeta(quickCategory).label || 'Mon épargne';
      const selectedGoal = goals.find((g) => g.id === quickGoalChoice);

      res = onAddTransaction(
        {
          type: 'savings',
          title: `Épargne — ${isCreatingNew ? chosenNewName : selectedGoal?.name ?? 'Épargne'}`,
          amount: numeric,
          category: quickCategory || 'livret',
          date: quickDate,
          goalId: isCreatingNew ? undefined : quickGoalChoice,
          note: quickDetail.trim() ? `Provenance : ${quickDetail.trim()}` : undefined,
        },
        isCreatingNew ? chosenNewName : undefined
      );
      if (res.ok) setNewGoalName('');
    } else if (quickType === 'income') {
      const catMeta = getCategoryMeta(quickCategory);
      const isNewSplitGoal = goals.length === 0 || splitGoalChoice === '__new__';
      const defaultSplitGoalName =
        splitNewGoalName.trim() || getCategoryMeta(splitSavingsCat).label;

      const splitPayload: IncomeSavingsSplit | undefined =
        parsedSplitSaved > 0
          ? {
              savedAmount: parsedSplitSaved,
              savingsCategory: splitSavingsCat,
              goalId: isNewSplitGoal ? undefined : splitGoalChoice,
              newGoalName: isNewSplitGoal ? defaultSplitGoalName : undefined,
            }
          : undefined;

      res = onAddTransaction(
        {
          type: 'income',
          title: quickDetail.trim() || catMeta.label,
          amount: numeric,
          category: quickCategory,
          date: quickDate,
        },
        undefined,
        splitPayload
      );
      if (res.ok) {
        setSplitSavedStr('');
        setSplitNewGoalName('');
      }
    } else {
      const catMeta = getCategoryMeta(quickCategory);
      res = onAddTransaction({
        type: 'expense',
        title: quickDetail.trim() || catMeta.label,
        amount: numeric,
        category: quickCategory,
        date: quickDate,
      });
    }

    if (!res.ok) {
      setQuickToast({
        text: res.error ?? 'Impossible d’enregistrer cette opération.',
        isError: true,
      });
      setTimeout(() => setQuickToast(null), 4500);
      return;
    }

    setQuickAmount('');
    setQuickDetail('');
    setQuickToast({
      text:
        quickType === 'income'
          ? parsedSplitSaved > 0
            ? `Entrée enregistrée : ${formatMoney(computedKept, currency)} gardés • ${formatMoney(parsedSplitSaved, currency)} épargnés`
            : `Entrée de ${formatMoney(numeric, currency)} ajoutée`
          : quickType === 'savings'
          ? `Épargne de ${formatMoney(numeric, currency)} ajoutée`
          : `Dépense de ${formatMoney(numeric, currency)} ajoutée`,
    });
    setTimeout(() => setQuickToast(null), 3500);
  };

  const stats = useMemo(() => {
    const income = transactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);
    const expense = transactions
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);
    const savedPeriod = transactions
      .filter((t) => t.type === 'savings')
      .reduce((acc, t) => acc + t.amount, 0);

    const availableBalance = income - expense - savedPeriod;
    const savingsRate =
      income > 0 ? Math.max(0, Math.round((savedPeriod / income) * 100)) : 0;

    const totalAllTimeSaved = goals.reduce((acc, g) => acc + g.currentAmount, 0);
    const totalAllTimeAvailable = allTransactions.reduce((acc, t) => {
      if (t.type === 'income') return acc + t.amount;
      return acc - t.amount;
    }, 0);

    return {
      income,
      expense,
      savedPeriod: Math.max(0, savedPeriod),
      availableBalance,
      savingsRate,
      totalAllTimeSaved,
      totalAllTimeAvailable,
    };
  }, [transactions, allTransactions, goals]);

  const monthlyChartData = useMemo(() => {
    const keys = getLastNMonthKeys(6, selectedMonth);
    return keys.map((key) => {
      const mTxs = allTransactions.filter((t) => getMonthKey(t.date) === key);
      const entrees = mTxs
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + t.amount, 0);
      const depenses = mTxs
        .filter((t) => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);
      const epargne = Math.max(
        0,
        mTxs.filter((t) => t.type === 'savings').reduce((s, t) => s + t.amount, 0)
      );
      return {
        month: formatMonthShort(key),
        Entrées: Math.round(entrees),
        Dépenses: Math.round(depenses),
        Épargne: Math.round(epargne),
      };
    });
  }, [allTransactions, selectedMonth]);

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
      });
    const total = Array.from(map.values()).reduce((a, b) => a + b, 0);
    return Array.from(map.entries())
      .map(([catId, amount]) => {
        const meta = getCategoryMeta(catId);
        return {
          id: catId,
          name: meta.label,
          value: amount,
          color: meta.color,
          icon: meta.icon,
          percent: total > 0 ? Math.round((amount / total) * 100) : 0,
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [transactions]);

  // Hide child auto-split savings rows in the compact preview since they are shown right on the parent income row!
  const recentTransactions = useMemo(() => {
    return [...transactions]
      .filter((t) => !t.parentIncomeId)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);
  }, [transactions]);

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const tickColor = darkMode ? '#94a3b8' : '#64748b';
  const showNewGoalInput =
    quickType === 'savings' && (goals.length === 0 || quickGoalChoice === '__new__');
  const showSplitNewGoal = goals.length === 0 || splitGoalChoice === '__new__';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Tableau de bord
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Déclarez vos entrées (avec ce que vous épargnez dessus et ce que vous gardez) et vos dépenses.
        </p>
      </div>

      {/* Direct Inline Quick Entry Card */}
      <div className="rounded-2xl surface-panel border p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 gap-1">
            <button
              type="button"
              onClick={() => handleQuickTypeSwitch('income')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                quickType === 'income'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              J’ai reçu
            </button>
            <button
              type="button"
              onClick={() => handleQuickTypeSwitch('expense')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                quickType === 'expense'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              J’ai dépensé
            </button>
            <button
              type="button"
              onClick={() => handleQuickTypeSwitch('savings')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                quickType === 'savings'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PiggyBank className="w-4 h-4" />
              Épargner à part
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {quickToast && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${
                  quickToast.isError
                    ? 'text-rose-700 dark:text-rose-200 bg-rose-500/15'
                    : 'text-emerald-700 dark:text-emerald-200 bg-emerald-500/15'
                }`}
              >
                {quickToast.isError ? (
                  <AlertCircle className="w-3.5 h-3.5" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {quickToast.text}
              </span>
            )}
            <input
              type="date"
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value)}
              aria-label="Date de l’opération"
              className="rounded-xl surface-input border px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>
        </div>

        <form onSubmit={handleInlineSubmit} className="space-y-3.5">
          {/* Primary Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3 relative">
              <input
                type="number"
                step="any"
                min="1"
                required
                placeholder={
                  quickType === 'income' ? `Montant reçu (${symbol})` : `Montant (${symbol})`
                }
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                className="w-full rounded-xl surface-input border px-3.5 py-2.5 pr-14 text-sm font-bold tabular-nums text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-500 dark:text-zinc-400">
                {symbol}
              </span>
            </div>

            <div className="md:col-span-3">
              <select
                value={quickCategory}
                onChange={(e) => setQuickCategory(e.target.value)}
                aria-label="Type / Catégorie"
                className="w-full rounded-xl surface-input border px-3.5 py-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50 cursor-pointer"
              >
                {quickCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {quickType === 'savings' ? (
              <div className="md:col-span-4 flex gap-2">
                {goals.length > 0 && (
                  <select
                    value={quickGoalChoice}
                    onChange={(e) => setQuickGoalChoice(e.target.value)}
                    className="w-1/2 rounded-xl surface-input border px-3 py-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50 cursor-pointer"
                  >
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                    <option value="__new__">+ Créer...</option>
                  </select>
                )}
                {showNewGoalInput && (
                  <input
                    type="text"
                    placeholder="Nom épargne (ex : Voyage)"
                    value={newGoalName}
                    onChange={(e) => setNewGoalName(e.target.value)}
                    className="flex-1 min-w-0 rounded-xl surface-input border px-3 py-2.5 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
                  />
                )}
              </div>
            ) : (
              <div className="md:col-span-4">
                <input
                  type="text"
                  placeholder={
                    quickType === 'income'
                      ? 'Comment c’est entré ? (ex : Mobile Money)'
                      : 'Détail (ex : Taxi, Marché...)'
                  }
                  value={quickDetail}
                  onChange={(e) => setQuickDetail(e.target.value)}
                  className="w-full rounded-xl surface-input border px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
                />
              </div>
            )}

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full h-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-dark-gold bg-dark-gold-hover shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </div>
          </div>

          {/* Built-in Split Box when declaring an Entrée ("Ce qu'on a épargné dessus et ce qu'on a gardé") */}
          {quickType === 'income' && (
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-500/30 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  <Split className="w-3.5 h-3.5" />
                  Répartition de cette entrée (Épargné dessus vs Gardé)
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                    Épargner :
                  </span>
                  {[0, 10, 20, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() =>
                        pct === 0 ? setSplitSavedStr('') : applySplitPercent(pct)
                      }
                      className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* 1. Ce que j'épargne dessus */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Ce que j’épargne dessus ({symbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={parsedTotalIncome > 0 ? parsedTotalIncome : undefined}
                    placeholder="0"
                    value={splitSavedStr}
                    onChange={(e) => handleSavedOnIncomeChange(e.target.value)}
                    className="w-full rounded-xl surface-input border px-3 py-2 text-sm font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                {/* 2. Ce que je garde */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Ce que je garde en poche ({symbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={parsedTotalIncome > 0 ? parsedTotalIncome : undefined}
                    placeholder="0"
                    value={parsedTotalIncome > 0 ? String(computedKept) : ''}
                    onChange={(e) => handleKeptOnIncomeChange(e.target.value)}
                    className="w-full rounded-xl surface-input border px-3 py-2 text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>

                {/* 3. Type d'épargne */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Type d’épargne
                  </label>
                  <select
                    value={splitSavingsCat}
                    onChange={(e) => setSplitSavingsCat(e.target.value)}
                    className="w-full rounded-xl surface-input border px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer"
                  >
                    {savingsTypeCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Choisir ou créer une épargne */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Cagnotte / Nom d’épargne
                  </label>
                  <div className="flex gap-1.5">
                    {goals.length > 0 && (
                      <select
                        value={splitGoalChoice}
                        onChange={(e) => setSplitGoalChoice(e.target.value)}
                        className={`${
                          showSplitNewGoal ? 'w-1/2' : 'w-full'
                        } rounded-xl surface-input border px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer`}
                      >
                        {goals.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                        <option value="__new__">+ Créer...</option>
                      </select>
                    )}
                    {showSplitNewGoal && (
                      <input
                        type="text"
                        placeholder="Créer un nom (ex : Tontine)"
                        value={splitNewGoalName}
                        onChange={(e) => setSplitNewGoalName(e.target.value)}
                        className="flex-1 min-w-0 rounded-xl surface-input border px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </form>
      </div>

      {/* 4 Coherent KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl surface-panel border p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Entrées reçues
            </span>
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ArrowDownLeft className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(stats.income, currency)}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Total brut reçu
          </p>
        </div>

        <div className="rounded-2xl surface-panel border p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Dépenses
            </span>
            <span className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(stats.expense, currency)}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Total dépensé
          </p>
        </div>

        <div className="rounded-2xl bg-savings-gradient text-white p-5 shadow-md shadow-emerald-600/20">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-50">
              Mis en épargne
            </span>
            <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <PiggyBank className="w-5 h-5 text-white" />
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums">
            {formatMoney(stats.savedPeriod, currency)}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-emerald-50">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/20 font-semibold">
              {stats.savingsRate}% épargné
            </span>
            <span className="opacity-95 tabular-nums">
              Total : {formatMoney(stats.totalAllTimeSaved, currency)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl surface-panel border p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Gardé disponible
            </span>
            <span className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </span>
          </div>
          <div
            className={`text-2xl font-extrabold tabular-nums ${
              stats.availableBalance < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatMoney(stats.availableBalance, currency)}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500 dark:text-slate-400">
            <span>Reste en poche</span>
            {selectedMonth !== 'all' && (
              <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                Global : {formatMoney(stats.totalAllTimeAvailable, currency)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Recent Operations + Savings Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl surface-panel border p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Dernières opérations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Tout voir <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Aucune opération enregistrée pour le moment.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.map((tx) => {
                const cat = getCategoryMeta(tx.category);
                const isNegativeSavings = tx.type === 'savings' && tx.amount < 0;
                const linkedSplit =
                  tx.type === 'income'
                    ? allTransactions.find((c) => c.parentIncomeId === tx.id)
                    : undefined;
                const linkedGoal = linkedSplit?.goalId
                  ? goals.find((g) => g.id === linkedSplit.goalId)
                  : undefined;
                const keptOnThisIncome = linkedSplit
                  ? Math.max(0, tx.amount - linkedSplit.amount)
                  : tx.amount;

                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {tx.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {cat.label} • {formatDateFR(tx.date)}
                          {tx.note ? ` • ${tx.note}` : ''}
                        </p>
                        {tx.type === 'income' && linkedSplit && (
                          <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                            <span>Gardé : {formatMoney(keptOnThisIncome, currency)}</span>
                            <span>•</span>
                            <span>
                              Épargné : {formatMoney(linkedSplit.amount, currency)}
                              {linkedGoal ? ` (${linkedGoal.name})` : ''}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : tx.type === 'savings'
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.type === 'income'
                          ? '+'
                          : tx.type === 'expense' || isNegativeSavings
                          ? '−'
                          : '↗ '}
                        {formatMoney(Math.abs(tx.amount), currency)}
                      </span>

                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:text-indigo-300 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer"
                        title="Modifier (montant, épargné dessus, gardé...)"
                        aria-label="Modifier"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        className="p-1.5 rounded-lg text-rose-500 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors cursor-pointer"
                        title="Effacer cette opération"
                        aria-label="Effacer cette opération"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Savings Goals Preview */}
        <div className="lg:col-span-5 rounded-2xl surface-panel border p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Mes épargnes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('savings')}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Gérer & partager <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {goals.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Aucune épargne créée. Vous pouvez épargner directement en déclarant une entrée ci-dessus.
            </div>
          ) : (
            <div className="space-y-4">
              {goals.slice(0, 5).map((goal) => {
                const hasTarget = goal.targetAmount > 0;
                const pct = hasTarget
                  ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                  : 100;
                return (
                  <div key={goal.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {goal.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          {formatMoney(goal.currentAmount, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              goal.currentAmount === 0 ||
                              window.confirm(`Supprimer l’épargne « ${goal.name} » ?`)
                            ) {
                              onDeleteGoal(goal.id);
                            }
                          }}
                          className="p-1 rounded-md text-rose-500 dark:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
                          title="Supprimer cette épargne"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {hasTarget && (
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, backgroundColor: goal.color }}
                        />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>{hasTarget ? `${pct}% atteint` : 'Épargne libre'}</span>
                      {hasTarget && (
                        <span>Cible : {formatMoney(goal.targetAmount, currency)}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl surface-panel border p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Évolution sur 6 mois
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Entrées, dépenses et épargne par mois
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Entrées
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Dépenses
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> Épargne
              </span>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 12 }}
                  tickFormatter={(v) => formatMoney(Number(v), currency, true)}
                  width={60}
                />
                <Tooltip
                  cursor={{ fill: darkMode ? 'rgba(255,255,255,0.04)' : 'rgba(99,102,241,0.06)' }}
                  contentStyle={{
                    backgroundColor: darkMode ? '#111827' : '#ffffff',
                    borderColor: darkMode ? '#1f2937' : '#e2e8f0',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => formatMoney(Number(value), currency)}
                />
                <Bar dataKey="Entrées" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Dépenses" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Épargne" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl surface-panel border p-5 shadow-xs flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Répartition des dépenses
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Par catégorie sur la période sélectionnée
            </p>
          </div>

          {expenseByCategory.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-slate-400">
              <p className="text-sm font-medium">Aucune dépense sur cette période</p>
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseByCategory}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {expenseByCategory.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: darkMode ? '#111827' : '#ffffff',
                        borderColor: darkMode ? '#1f2937' : '#e2e8f0',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(value) => formatMoney(Number(value), currency)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {expenseByCategory.slice(0, 6).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                        {item.name}
                      </span>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {item.percent}%
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        {formatMoney(item.value, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
