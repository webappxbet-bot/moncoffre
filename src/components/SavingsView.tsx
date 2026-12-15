import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  PiggyBank,
  Plus,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CURRENCIES } from '../data/defaults';
import type { CurrencyCode, SavingsGoal, Transaction } from '../types/finance';
import { formatDateFR, formatMoney } from '../utils/format';
import { buildSharedGoalUrl } from '../utils/share';
import { CategoryIcon } from './CategoryIcon';

interface SavingsViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  goals: SavingsGoal[];
  currency: CurrencyCode;
  savingsTargetRate: number;
  onSetSavingsTargetRate: (rate: number) => void;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onDeleteGoal: (id: string) => void;
  onContributeGoal: (
    goalId: string,
    amount: number,
    logTransaction: boolean,
    source?: string
  ) => void;
}

const GOAL_COLORS = ['#0d9488', '#0284c7', '#10b981', '#f59e0b', '#8b5cf6', '#f43f5e'];
const GOAL_ICONS = ['ShieldCheck', 'Plane', 'Laptop', 'Home', 'Car', 'PiggyBank', 'Target'];

export function SavingsView({
  transactions,
  allTransactions,
  goals,
  currency,
  savingsTargetRate,
  onSetSavingsTargetRate,
  onAddGoal,
  onDeleteGoal,
  onContributeGoal,
}: SavingsViewProps) {
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [icon, setIcon] = useState(GOAL_ICONS[0]);

  const [contribAmounts, setContribAmounts] = useState<Record<string, string>>({});
  const [contribSources, setContribSources] = useState<Record<string, string>>({});
  const [copiedGoalId, setCopiedGoalId] = useState<string | null>(null);

  const symbol = CURRENCIES[currency]?.symbol ?? '€';

  const summary = useMemo(() => {
    const periodIncome = transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const periodExpense = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const periodNetSaved = periodIncome - periodExpense;
    const periodRate = periodIncome > 0 ? Math.round((periodNetSaved / periodIncome) * 100) : 0;

    const totalGoalsSaved = goals.reduce((s, g) => s + g.currentAmount, 0);
    const totalGoalsTarget = goals.reduce((s, g) => s + g.targetAmount, 0);

    const allTimeIncome = allTransactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const allTimeExpense = allTransactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const allTimeNetSaved = allTimeIncome - allTimeExpense;

    return {
      periodIncome,
      periodNetSaved,
      periodRate,
      totalGoalsSaved,
      totalGoalsTarget,
      allTimeNetSaved,
    };
  }, [transactions, allTransactions, goals]);

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = targetAmount.trim() ? parseFloat(targetAmount.replace(',', '.')) : 0;
    const current = parseFloat((currentAmount || '0').replace(',', '.'));
    if (!name.trim() || (targetAmount.trim() && (Number.isNaN(target) || target < 0))) return;

    onAddGoal({
      name: name.trim(),
      targetAmount: Number.isNaN(target) ? 0 : Math.max(0, target),
      currentAmount: Number.isNaN(current) ? 0 : Math.max(0, current),
      deadline: deadline || undefined,
      color,
      icon,
    });

    setName('');
    setTargetAmount('');
    setCurrentAmount('');
    setDeadline('');
    setShowNewGoal(false);
  };

  const handleQuickContribute = (goalId: string, sign: 1 | -1) => {
    const raw = contribAmounts[goalId];
    const value = parseFloat((raw || '').replace(',', '.'));
    if (Number.isNaN(value) || value <= 0) return;
    const source = contribSources[goalId] ?? '';
    onContributeGoal(goalId, sign * value, sign > 0, source);
    setContribAmounts((prev) => ({ ...prev, [goalId]: '' }));
    setContribSources((prev) => ({ ...prev, [goalId]: '' }));
  };

  const handleShareGoal = async (goal: SavingsGoal) => {
    const shareUrl = buildSharedGoalUrl(goal);
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      window.prompt('Copiez ce lien privé (mise à jour en direct) :', shareUrl);
    }
    setCopiedGoalId(goal.id);
    setTimeout(() => setCopiedGoalId(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Épargne & Objectifs
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Suivez tout ce que vous avez pu économiser et faites grandir vos projets.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewGoal((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nouvel objectif
        </button>
      </div>

      {/* Hero Savings Summary */}
      <div className="rounded-2xl bg-gradient-to-br from-teal-600 via-emerald-600 to-sky-700 text-white p-6 shadow-lg shadow-teal-600/20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-100 mb-2">
              <PiggyBank className="w-4 h-4" />
              Total dans vos objectifs
            </div>
            <div className="text-3xl font-extrabold tabular-nums">
              {formatMoney(summary.totalGoalsSaved, currency)}
            </div>
            <p className="text-xs text-indigo-100/90 mt-1">
              sur {formatMoney(summary.totalGoalsTarget, currency)} visés • Cumul net global :{' '}
              <span className="font-bold">
                {formatMoney(Math.max(0, summary.allTimeNetSaved), currency)}
              </span>
            </p>
          </div>

          <div className="md:border-l md:border-white/15 md:pl-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-100 mb-1">
              Économisé sur la période
            </div>
            <div className="text-2xl font-extrabold tabular-nums">
              {summary.periodNetSaved >= 0 ? '+' : ''}
              {formatMoney(summary.periodNetSaved, currency)}
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 font-bold">
                Taux réel : {summary.periodRate}%
              </span>
              {summary.periodRate >= savingsTargetRate ? (
                <span className="inline-flex items-center gap-1 text-emerald-200 font-semibold">
                  <Sparkles className="w-3.5 h-3.5" /> Objectif atteint !
                </span>
              ) : (
                <span className="text-indigo-100/80">
                  Cible : {savingsTargetRate}%
                </span>
              )}
            </div>
          </div>

          <div className="md:border-l md:border-white/15 md:pl-6">
            <div className="flex items-center justify-between text-xs font-semibold text-indigo-100 mb-2">
              <span>Cible d’épargne mensuelle</span>
              <span className="font-extrabold text-white">{savingsTargetRate}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={60}
              step={5}
              value={savingsTargetRate}
              onChange={(e) => onSetSavingsTargetRate(Number(e.target.value))}
              className="w-full accent-white cursor-pointer"
            />
            <p className="text-[11px] text-indigo-100/80 mt-1.5">
              Soit environ{' '}
              <span className="font-bold text-white tabular-nums">
                {formatMoney((summary.periodIncome * savingsTargetRate) / 100, currency)}
              </span>{' '}
              à mettre de côté sur cette période.
            </p>
          </div>
        </div>
      </div>

      {/* Create New Goal Inline Panel */}
      {showNewGoal && (
        <form
          onSubmit={handleCreateGoal}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/40 p-5 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Créer un objectif d’épargne
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Nom du projet
              </label>
              <input
                type="text"
                required
                placeholder="Ex : Apport maison, Vacances..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Montant cible ({symbol}) — optionnel
              </label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="Laisser vide si libre"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Déjà épargné ({symbol})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Échéance (optionnel)
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1.5">
                {GOAL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                      color === c ? 'scale-115 ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {GOAL_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setIcon(ic)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      icon === ic
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <CategoryIcon name={ic} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNewGoal(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                Créer l’objectif
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-12 text-center">
          <PiggyBank className="w-10 h-10 text-indigo-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Aucun objectif d’épargne pour le moment
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Créez une cagnotte (fonds d’urgence, voyage, projet...) pour visualiser vos progrès.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {goals.map((goal) => {
            const hasTarget = goal.targetAmount > 0;
            const pct = hasTarget
              ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
              : 100;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const completed = hasTarget && goal.currentAmount >= goal.targetAmount;

            return (
              <div
                key={goal.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: goal.color }}
                      >
                        <CategoryIcon name={goal.icon} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {goal.name}
                        </h3>
                        {goal.deadline && (
                          <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3" />
                            Échéance : {formatDateFR(goal.deadline)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleShareGoal(goal)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          copiedGoalId === goal.id
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25'
                        }`}
                        title="Copier le lien privé (ne montre que cette épargne)"
                      >
                        {copiedGoalId === goal.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Lien copié
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5" />
                            Partager
                          </>
                        )}
                      </button>
                      <a
                        href={buildSharedGoalUrl(goal)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-500/15 transition-colors"
                        title="Ouvrir l’aperçu du lien partagé"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(goal.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                        title="Supprimer cet objectif"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(goal.currentAmount, currency)}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400">
                        {hasTarget ? `${pct}%` : 'Épargne libre'}
                      </span>
                    </div>

                    {hasTarget && (
                      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, backgroundColor: goal.color }}
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {hasTarget ? (
                        <>
                          <span>Cible : {formatMoney(goal.targetAmount, currency)}</span>
                          {completed ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Atteint
                            </span>
                          ) : (
                            <span>Reste {formatMoney(remaining, currency)}</span>
                          )}
                        </>
                      ) : (
                        <span>Sans plafond fixe — épargnez à votre rythme</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Contribute with Provenance */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <input
                    type="text"
                    placeholder="D’où ça vient ? (ex : Salaire, Extra, Tontine...)"
                    value={contribSources[goal.id] ?? ''}
                    onChange={(e) =>
                      setContribSources((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="any"
                      min="1"
                      placeholder={`Montant (${symbol})`}
                      value={contribAmounts[goal.id] ?? ''}
                      onChange={(e) =>
                        setContribAmounts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => handleQuickContribute(goal.id, 1)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition-colors cursor-pointer"
                    >
                      + Épargner
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickContribute(goal.id, -1)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      title="Retirer de la cagnotte"
                    >
                      −
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
