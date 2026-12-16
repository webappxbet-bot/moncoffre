import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  PiggyBank,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { CURRENCIES } from '../data/defaults';
import type { ActionResult } from '../hooks/useFinanceStore';
import type {
  CurrencyCode,
  SavingsGoal,
  SavingsSurvey,
  Transaction,
} from '../types/finance';
import { formatDateFR, formatMoney } from '../utils/format';
import { buildSharedGoalUrl, buildSharedSurveyUrl } from '../utils/share';
import { CategoryIcon } from './CategoryIcon';

interface SavingsViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  goals: SavingsGoal[];
  surveys: SavingsSurvey[];
  currency: CurrencyCode;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>, initialSource?: string) => ActionResult;
  onDeleteGoal: (id: string) => void;
  onContributeGoal: (goalId: string, amount: number, source?: string) => ActionResult;
  onDeleteTransaction: (id: string) => void;
  onAddSurvey: (input: {
    title: string;
    description?: string;
    suggestedAmounts: number[];
    validated?: boolean;
  }) => ActionResult;
  onToggleSurveyValidated: (id: string) => void;
  onDeleteSurvey: (id: string) => void;
}

const GOAL_COLORS = ['#16a34a', '#0a0a0a', '#dc2626', '#15803d', '#52525b', '#b91c1c'];
const GOAL_ICONS = ['PiggyBank', 'ShieldCheck', 'Plane', 'Laptop', 'Home', 'Car', 'Target'];

export function SavingsView({
  transactions,
  allTransactions,
  goals,
  surveys,
  currency,
  onAddGoal,
  onDeleteGoal,
  onContributeGoal,
  onDeleteTransaction,
  onAddSurvey,
  onToggleSurveyValidated,
  onDeleteSurvey,
}: SavingsViewProps) {
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [showNewSurvey, setShowNewSurvey] = useState(false);
  const [surveyTitle, setSurveyTitle] = useState('');
  const [surveyDesc, setSurveyDesc] = useState('');
  const [surveySuggestions, setSurveySuggestions] = useState('5000, 10000, 25000');
  const [surveyValidatedNow, setSurveyValidatedNow] = useState(true);
  const [copiedSurveyId, setCopiedSurveyId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [initialSource, setInitialSource] = useState('');
  const [deadline, setDeadline] = useState('');
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [icon, setIcon] = useState(GOAL_ICONS[0]);

  const [contribAmounts, setContribAmounts] = useState<Record<string, string>>({});
  const [contribSources, setContribSources] = useState<Record<string, string>>({});
  const [goalErrors, setGoalErrors] = useState<Record<string, string>>({});
  const [copiedGoalId, setCopiedGoalId] = useState<string | null>(null);

  const symbol = CURRENCIES[currency]?.symbol ?? 'FCFA';

  const summary = useMemo(() => {
    const periodIncome = transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const periodExpense = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const periodSaved = Math.max(
      0,
      transactions
        .filter((t) => t.type === 'savings')
        .reduce((s, t) => s + t.amount, 0)
    );
    const availableBalance = periodIncome - periodExpense - periodSaved;
    const totalGoalsSaved = goals.reduce((s, g) => s + g.currentAmount, 0);

    return {
      periodSaved,
      availableBalance,
      totalGoalsSaved,
    };
  }, [transactions, goals]);

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = targetAmount.trim() ? parseFloat(targetAmount.replace(',', '.')) : 0;
    const current = parseFloat((currentAmount || '0').replace(',', '.'));
    if (!name.trim() || (targetAmount.trim() && (Number.isNaN(target) || target < 0))) return;

    onAddGoal(
      {
        name: name.trim(),
        targetAmount: Number.isNaN(target) ? 0 : Math.max(0, target),
        currentAmount: Number.isNaN(current) ? 0 : Math.max(0, current),
        deadline: deadline || undefined,
        color,
        icon,
      },
      initialSource
    );

    setName('');
    setTargetAmount('');
    setCurrentAmount('');
    setInitialSource('');
    setDeadline('');
    setShowNewGoal(false);
  };

  const handleQuickContribute = (goalId: string, sign: 1 | -1) => {
    const raw = contribAmounts[goalId];
    const value = parseFloat((raw || '').replace(',', '.'));
    if (Number.isNaN(value) || value <= 0) return;
    const source = contribSources[goalId] ?? '';
    const res = onContributeGoal(goalId, sign * value, source);
    if (!res.ok) {
      setGoalErrors((prev) => ({
        ...prev,
        [goalId]: res.error ?? 'Opération impossible.',
      }));
      setTimeout(() => {
        setGoalErrors((prev) => {
          const next = { ...prev };
          delete next[goalId];
          return next;
        });
      }, 4500);
      return;
    }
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
            Épargne & Partage
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Créez vos épargnes nommées, ajoutez ou effacez des versements et partagez un lien isolé.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewGoal((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-dark-gold bg-dark-gold-hover shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nouvelle épargne
        </button>
      </div>

      {/* Coherent Savings Summary */}
      <div className="rounded-2xl bg-savings-gradient text-white p-6 shadow-lg shadow-black/25">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#d1d0d0] mb-1.5">
              <PiggyBank className="w-4 h-4" />
              Total épargné (cumulé)
            </div>
            <div className="text-3xl font-extrabold tabular-nums">
              {formatMoney(summary.totalGoalsSaved, currency)}
            </div>
            <p className="text-xs text-[#d1d0d0]/90 mt-1 font-medium">
              Somme exacte de toutes vos épargnes actives
            </p>
          </div>

          <div className="md:border-l md:border-white/15 md:pl-6">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#d1d0d0] mb-1">
              Mis de côté sur la période
            </div>
            <div className="text-2xl font-extrabold tabular-nums">
              {formatMoney(summary.periodSaved, currency)}
            </div>
            <p className="text-xs text-[#d1d0d0]/90 mt-1 font-medium">
              Versements enregistrés sur la période choisie
            </p>
          </div>

          <div className="md:border-l md:border-white/15 md:pl-6">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#d1d0d0] mb-1">
              Solde disponible restant
            </div>
            <div className="text-2xl font-extrabold tabular-nums">
              {formatMoney(summary.availableBalance, currency)}
            </div>
            <p className="text-xs text-[#d1d0d0]/90 mt-1 font-medium">
              Entrées − Dépenses − Épargne
            </p>
          </div>
        </div>
      </div>

      {/* Create New Goal Inline Panel */}
      {showNewGoal && (
        <form
          onSubmit={handleCreateGoal}
          className="rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-[#b8862d]/40 p-5 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Créer une nouvelle épargne
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Nom de l’épargne *
              </label>
              <input
                type="text"
                required
                placeholder="Ex : Tontine, Voyage, Urgence..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Premier versement ({symbol}) — optionnel
              </label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                D’où ça vient ? — optionnel
              </label>
              <input
                type="text"
                placeholder="Ex : Salaire, Espèces..."
                value={initialSource}
                onChange={(e) => setInitialSource(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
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
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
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
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <CategoryIcon name={ic} className="w-4 h-4" />
                  </button>
                ))}
              </div>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                title="Échéance (optionnel)"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200"
              />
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
                className="px-4 py-2 rounded-xl text-xs font-extrabold bg-dark-gold bg-dark-gold-hover cursor-pointer"
              >
                Créer l’épargne
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="rounded-2xl surface-panel border p-12 text-center">
          <PiggyBank className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Aucune épargne créée pour le moment
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Cliquez sur « Nouvelle épargne » pour créer un bloc nommé et obtenir son lien de partage.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {goals.map((goal) => {
            const hasTarget = goal.targetAmount > 0;
            const pct = hasTarget
              ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
              : 100;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const completed = hasTarget && goal.currentAmount >= goal.targetAmount;
            const goalDeposits = allTransactions
              .filter((t) => t.type === 'savings' && t.goalId === goal.id)
              .sort((a, b) => b.date.localeCompare(a.date));

            return (
              <div
                key={goal.id}
                className="rounded-2xl surface-panel border p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: goal.color }}
                      >
                        <CategoryIcon name={goal.icon} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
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

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleShareGoal(goal)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          copiedGoalId === goal.id
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-indigo-500/15 text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-300'
                        }`}
                        title="Copier le lien privé"
                      >
                        {copiedGoalId === goal.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copié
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
                        title="Ouvrir le lien partagé"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(goal.id)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                        title="Supprimer cette épargne"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Balance + Progress */}
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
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
                        <span>Sans montant cible obligatoire</span>
                      )}
                    </div>
                  </div>

                  {/* Individual deposits list with 1-click delete */}
                  {goalDeposits.length > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 p-3 space-y-1.5 max-h-36 overflow-y-auto">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Versements ({goalDeposits.length})
                      </div>
                      {goalDeposits.map((dep) => (
                        <div
                          key={dep.id}
                          className="flex items-center justify-between gap-2 text-xs py-1 border-b last:border-b-0 border-slate-200/60 dark:border-slate-800"
                        >
                          <span className="truncate text-slate-600 dark:text-slate-300">
                            {formatDateFR(dep.date)} • {dep.note || dep.title}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                              {dep.amount >= 0 ? '+' : '−'}
                              {formatMoney(Math.abs(dep.amount), currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteTransaction(dep.id)}
                              className="p-1 rounded text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer"
                              title="Effacer ce versement"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick Contribute with Provenance */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  {goalErrors[goal.id] && (
                    <div className="flex items-start gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{goalErrors[goal.id]}</span>
                    </div>
                  )}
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
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                    >
                      + Épargner
                    </button>
                    <button
                      type="button"
                      disabled={goal.currentAmount <= 0}
                      onClick={() => handleQuickContribute(goal.id, -1)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Retirer de la cagnotte"
                    >
                      − Retirer
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Savings Surveys Section */}
      <div className="rounded-2xl surface-panel border p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Sondages d’épargne par lien
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Créez un sondage depuis votre compte, validez-le puis envoyez le lien : la personne saisit le montant voulu et cela crée une nouvelle épargne.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewSurvey((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-dark-gold bg-dark-gold-hover text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Nouveau sondage
          </button>
        </div>

        {showNewSurvey && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = surveySuggestions
                .split(/[,;\s]+/)
                .map((s) => parseFloat(s.replace(',', '.')))
                .filter((n) => !Number.isNaN(n) && n > 0);
              const res = onAddSurvey({
                title: surveyTitle,
                description: surveyDesc,
                suggestedAmounts: parsed,
                validated: surveyValidatedNow,
              });
              if (res.ok) {
                setSurveyTitle('');
                setSurveyDesc('');
                setShowNewSurvey(false);
              }
            }}
            className="rounded-xl surface-input border p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Titre / Question du sondage *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex : Cotisation projet, Épargne libre..."
                  value={surveyTitle}
                  onChange={(e) => setSurveyTitle(e.target.value)}
                  className="w-full rounded-xl surface-panel border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Montants suggérés (optionnel, séparés par virgule)
                </label>
                <input
                  type="text"
                  placeholder="Ex : 5000, 10000, 25000"
                  value={surveySuggestions}
                  onChange={(e) => setSurveySuggestions(e.target.value)}
                  className="w-full rounded-xl surface-panel border px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                Message pour le destinataire (optionnel)
              </label>
              <input
                type="text"
                placeholder="Ex : Choisissez ou entrez le montant que vous souhaitez épargner"
                value={surveyDesc}
                onChange={(e) => setSurveyDesc(e.target.value)}
                className="w-full rounded-xl surface-panel border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={surveyValidatedNow}
                onChange={(e) => setSurveyValidatedNow(e.target.checked)}
                className="rounded accent-emerald-600"
              />
              Valider immédiatement pour activer le lien de partage
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewSurvey(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                Créer le sondage
              </button>
            </div>
          </form>
        )}

        {surveys.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-4">
            Aucun sondage créé pour le moment.
          </p>
        ) : (
          <div className="space-y-2.5">
            {surveys.map((survey) => {
              const surveyUrl = buildSharedSurveyUrl(survey);
              return (
                <div
                  key={survey.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                        {survey.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          survey.validated
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {survey.validated ? 'Validé • Lien actif' : 'En attente de validation'}
                      </span>
                    </div>
                    {survey.description && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {survey.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleSurveyValidated(survey.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        survey.validated
                          ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {survey.validated ? 'Mettre en pause' : 'Valider le sondage'}
                    </button>

                    {survey.validated && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(surveyUrl);
                              setCopiedSurveyId(survey.id);
                              setTimeout(() => setCopiedSurveyId(null), 2500);
                            } catch {
                              window.prompt('Lien du sondage :', surveyUrl);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-black text-white dark:bg-white dark:text-black cursor-pointer"
                        >
                          {copiedSurveyId === survey.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                              Copié
                            </>
                          ) : (
                            <>
                              <Share2 className="w-3.5 h-3.5" />
                              Lien
                            </>
                          )}
                        </button>
                        <a
                          href={surveyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors"
                          title="Ouvrir le sondage"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteSurvey(survey.id)}
                      className="p-1.5 rounded-lg text-red-600 bg-red-50 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                      title="Supprimer ce sondage"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
