import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  PiggyBank,
  Plus,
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
  onAddTransaction: (tx: Omit<Transaction, 'id'>, newGoalNameIfMissing?: string) => void;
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
  const [quickToast, setQuickToast] = useState<string | null>(null);

  const quickCategories = useMemo(
    () => CATEGORIES.filter((c) => c.type === quickType),
    [quickType]
  );

  const symbol = CURRENCIES[currency]?.symbol ?? 'FCFA';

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

    if (quickType === 'savings') {
      const isCreatingNew = goals.length === 0 || quickGoalChoice === '__new__';
      const chosenNewName = newGoalName.trim() || 'Mon épargne';
      const selectedGoal = goals.find((g) => g.id === quickGoalChoice);

      onAddTransaction(
        {
          type: 'savings',
          title: `Épargne — ${isCreatingNew ? chosenNewName : selectedGoal?.name ?? 'Épargne'}`,
          amount: numeric,
          category: 'projet',
          date: new Date().toISOString().slice(0, 10),
          goalId: isCreatingNew ? undefined : quickGoalChoice,
          note: quickDetail.trim() ? `Provenance : ${quickDetail.trim()}` : undefined,
        },
        isCreatingNew ? chosenNewName : undefined
      );
      setNewGoalName('');
    } else {
      const catMeta = getCategoryMeta(quickCategory);
      onAddTransaction({
        type: quickType,
        title: quickDetail.trim() || catMeta.label,
        amount: numeric,
        category: quickCategory,
        date: new Date().toISOString().slice(0, 10),
      });
    }

    setQuickAmount('');
    setQuickDetail('');
    setQuickToast(
      quickType === 'income'
        ? `Entrée de ${formatMoney(numeric, currency)} ajoutée`
        : quickType === 'savings'
        ? `Épargne de ${formatMoney(numeric, currency)} ajoutée`
        : `Dépense de ${formatMoney(numeric, currency)} ajoutée`
    );
    setTimeout(() => setQuickToast(null), 3000);
  };

  // 100% Unified Financial Equation:
  // Solde disponible = Entrées − Dépenses − Épargne mise de côté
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
      return acc - t.amount; // subtracts both expenses and net savings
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

  const recentTransactions = useMemo(() => {
    return [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);
  }, [transactions]);

  const gridStroke = darkMode ? '#1e3236' : '#e2ece9';
  const tickColor = darkMode ? '#94a3b8' : '#64748b';
  const showNewGoalInput =
    quickType === 'savings' && (goals.length === 0 || quickGoalChoice === '__new__');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Tableau de bord
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Notez ce que vous recevez, dépensez ou épargnez : tout est calculé automatiquement.
        </p>
      </div>

      {/* Direct Inline Quick Entry Card */}
      <div className="rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/20 p-5 shadow-xs space-y-4">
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
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PiggyBank className="w-4 h-4" />
              J’ai épargné
            </button>
          </div>

          {quickToast && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-3 py-1.5 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {quickToast}
            </span>
          )}
        </div>

        <form onSubmit={handleInlineSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Montant */}
          <div className="md:col-span-3 relative">
            <input
              type="number"
              step="any"
              min="1"
              required
              placeholder={`Montant (${symbol})`}
              value={quickAmount}
              onChange={(e) => setQuickAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 pr-14 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              {symbol}
            </span>
          </div>

          {/* Catégorie ou Cagnotte */}
          <div className="md:col-span-3">
            {quickType === 'savings' ? (
              goals.length > 0 ? (
                <select
                  value={quickGoalChoice}
                  onChange={(e) => setQuickGoalChoice(e.target.value)}
                  aria-label="Choisir l’épargne"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer"
                >
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  <option value="__new__">+ Nouvelle épargne...</option>
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Nom (ex : Voyage, Urgence)"
                  value={newGoalName}
                  onChange={(e) => setNewGoalName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              )
            ) : (
              <select
                value={quickCategory}
                onChange={(e) => setQuickCategory(e.target.value)}
                aria-label="Catégorie"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer"
              >
                {quickCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Détail / Provenance (+ nouveau nom si choisi dans liste) */}
          <div className="md:col-span-4 flex gap-2">
            {goals.length > 0 && showNewGoalInput && (
              <input
                type="text"
                required
                placeholder="Nom..."
                value={newGoalName}
                onChange={(e) => setNewGoalName(e.target.value)}
                className="w-2/5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            )}
            <input
              type="text"
              placeholder={
                quickType === 'income'
                  ? 'Comment c’est entré ? (ex : Mobile Money)'
                  : quickType === 'savings'
                  ? 'D’où ça vient ? (ex : Salaire)'
                  : 'Détail (ex : Taxi, Marché...)'
              }
              value={quickDetail}
              onChange={(e) => setQuickDetail(e.target.value)}
              className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className={`w-full h-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white shadow-sm transition-all cursor-pointer ${
                quickType === 'income'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : quickType === 'savings'
                  ? 'bg-teal-600 hover:bg-teal-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <Plus className="w-4 h-4" />
              Ajouter
            </button>
          </div>
        </form>
      </div>

      {/* 4 Coherent KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Entrées */}
        <div className="rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Entrées reçues
            </span>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ArrowDownLeft className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(stats.income, currency)}
          </div>
          <p className="mt-2 text-xs text-slate-400">Total reçu sur la période</p>
        </div>

        {/* 2. Dépenses */}
        <div className="rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Dépenses
            </span>
            <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(stats.expense, currency)}
          </div>
          <p className="mt-2 text-xs text-slate-400">Total dépensé sur la période</p>
        </div>

        {/* 3. Mis en épargne */}
        <div className="rounded-2xl bg-gradient-to-br from-teal-600 via-emerald-600 to-sky-700 text-white p-5 shadow-md shadow-teal-600/20">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-50">
              Mis en épargne
            </span>
            <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <PiggyBank className="w-5 h-5 text-white" />
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums">
            {formatMoney(stats.savedPeriod, currency)}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-teal-50">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/20 font-semibold">
              {stats.savingsRate}% épargné
            </span>
            <span className="opacity-90 tabular-nums">
              Total : {formatMoney(stats.totalAllTimeSaved, currency)}
            </span>
          </div>
        </div>

        {/* 4. Solde disponible */}
        <div className="rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Solde disponible
            </span>
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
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
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-400">
            <span>Reste en poche</span>
            {selectedMonth !== 'all' && (
              <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                Global : {formatMoney(stats.totalAllTimeAvailable, currency)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Recent Operations + Savings Goals (placed right below KPIs for fast editing/deleting!) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Operations with VISIBLE Edit & Delete buttons */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Dernières opérations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Tout voir <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Aucune opération enregistrée pour le moment.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-teal-900/30">
              {recentTransactions.map((tx) => {
                const cat = getCategoryMeta(tx.category);
                const isNegativeSavings = tx.type === 'savings' && tx.amount < 0;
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
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {tx.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {cat.label} • {formatDateFR(tx.date)}
                          {tx.note ? ` • ${tx.note}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : tx.type === 'savings'
                            ? 'text-teal-600 dark:text-teal-400'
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
                        className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-teal-50 dark:hover:text-teal-300 dark:hover:bg-teal-500/15 transition-colors cursor-pointer"
                        title="Modifier"
                        aria-label="Modifier"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 bg-rose-50/70 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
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
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Mes épargnes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('savings')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Gérer & partager <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {goals.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Aucune épargne créée. Utilisez l’onglet « J’ai épargné » ci-dessus ou la page Épargne.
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
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {goal.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums">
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
                          className="p-1 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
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
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Évolution sur 6 mois
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Entrées, dépenses et épargne réelle par mois
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Entrées
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Dépenses
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Épargne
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
                  cursor={{ fill: darkMode ? 'rgba(255,255,255,0.04)' : 'rgba(13,148,136,0.05)' }}
                  contentStyle={{
                    backgroundColor: darkMode ? '#0d191b' : '#ffffff',
                    borderColor: darkMode ? '#1e3236' : '#e2ece9',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => formatMoney(Number(value), currency)}
                />
                <Bar dataKey="Entrées" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Dépenses" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Épargne" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 p-5 shadow-xs flex flex-col">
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
                        backgroundColor: darkMode ? '#0d191b' : '#ffffff',
                        borderColor: darkMode ? '#1e3236' : '#e2ece9',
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
                      <span className="truncate font-medium text-slate-700 dark:text-slate-300">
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
