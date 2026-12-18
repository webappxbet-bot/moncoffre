import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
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
  SavingsSurveyResponse,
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
  surveyResponses?: SavingsSurveyResponse[];
  currency: CurrencyCode;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>, initialSource?: string) => ActionResult;
  onUpdateGoal: (id: string, updates: Partial<SavingsGoal>) => void;
  onDeleteGoal: (id: string) => void;
  onContributeGoal: (goalId: string, amount: number, source?: string) => ActionResult;
  onDeleteTransaction: (id: string) => void;
  onAddSurvey: (input: {
    goalId?: string;
    goalName?: string;
    title: string;
    description?: string;
    questions?: string[];
    amountPrompt?: string;
    suggestedAmounts: number[];
    validated?: boolean;
  }) => ActionResult;
  onToggleSurveyValidated: (id: string) => void;
  onToggleSurveyHidden: (id: string) => void;
  onLinkSurveyToGoal?: (surveyId: string, goalId: string) => void;
  onDeleteSurvey: (id: string) => void;
}

const GOAL_COLORS = ['#16a34a', '#0a0a0a', '#dc2626', '#15803d', '#52525b', '#b91c1c'];
const GOAL_ICONS = ['PiggyBank', 'ShieldCheck', 'Plane', 'Laptop', 'Home', 'Car', 'Target'];

export function SavingsView({
  transactions,
  allTransactions,
  goals,
  surveys,
  surveyResponses = [],
  currency,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onContributeGoal,
  onDeleteTransaction,
  onAddSurvey,
  onToggleSurveyValidated,
  onToggleSurveyHidden,
  onLinkSurveyToGoal,
  onDeleteSurvey,
}: SavingsViewProps) {
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editingGoalName, setEditingGoalName] = useState('');
  const [showNewSurvey, setShowNewSurvey] = useState(false);
  const [surveyGoalId, setSurveyGoalId] = useState<string>('');
  const [surveyTitle, setSurveyTitle] = useState('');
  const [surveyDesc, setSurveyDesc] = useState('');
  const [surveyQuestions, setSurveyQuestions] = useState<string[]>([
    'Souhaitez-vous participer à cette épargne ?',
  ]);
  const [surveyAmountPrompt, setSurveyAmountPrompt] = useState('Combien ?');
  const [surveySuggestions, setSurveySuggestions] = useState('5000, 10000, 25000');
  const [surveyValidatedNow, setSurveyValidatedNow] = useState(true);
  const [showHiddenSurveys, setShowHiddenSurveys] = useState(false);
  const [copiedSurveyId, setCopiedSurveyId] = useState<string | null>(null);
  const [goalViewMode, setGoalViewMode] = useState<'list' | 'grid'>('list');

  const sortedGoals = useMemo(() => {
    const latestDateByGoal = new Map<string, string>();
    for (const tx of allTransactions) {
      if (tx.type !== 'savings' || !tx.goalId) continue;
      const prev = latestDateByGoal.get(tx.goalId);
      if (!prev || tx.date > prev) {
        latestDateByGoal.set(tx.goalId, tx.date);
      }
    }
    return [...goals]
      .map((goal) => ({
        goal,
        latestDate: latestDateByGoal.get(goal.id) ?? goal.deadline ?? '',
      }))
      .sort((a, b) => b.latestDate.localeCompare(a.latestDate));
  }, [goals, allTransactions]);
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
    const activeSurvey = surveys.find(
      (s) => s.goalId === goal.id && s.validated && !s.hidden
    );
    const shareUrl = buildSharedGoalUrl(goal, currency, activeSurvey);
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
          className="rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-[#16a34a]/40 p-5 shadow-sm space-y-4"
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
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300'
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

      {/* Goals List / Grid sorted by date */}
      {goals.length === 0 ? (
        <div className="rounded-2xl surface-panel border p-12 text-center">
          <PiggyBank className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Aucune épargne créée pour le moment
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Cliquez sur « Nouvelle épargne » pour créer un bloc nommé et obtenir son lien de partage.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Épargnes classées par date ({sortedGoals.length})
            </span>
            <div className="inline-flex rounded-xl surface-panel border p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setGoalViewMode('list')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  goalViewMode === 'list'
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Liste
              </button>
              <button
                type="button"
                onClick={() => setGoalViewMode('grid')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  goalViewMode === 'grid'
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Grille
              </button>
            </div>
          </div>

          <div
            className={
              goalViewMode === 'list'
                ? 'space-y-4'
                : 'grid grid-cols-1 md:grid-cols-2 gap-5'
            }
          >
            {sortedGoals
              .filter(
                ({ goal }) =>
                  !goal.parentGoalId || !goals.some((g) => g.id === goal.parentGoalId)
              )
              .map(({ goal, latestDate }) => {
                const subGoals = goals.filter((g) => g.parentGoalId === goal.id);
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
                      <div className="min-w-0 flex-1">
                        {editingGoalId === goal.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (editingGoalName.trim()) {
                                onUpdateGoal(goal.id, { name: editingGoalName.trim() });
                              }
                              setEditingGoalId(null);
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingGoalName}
                              onChange={(e) => setEditingGoalName(e.target.value)}
                              className="w-full min-w-0 rounded-lg surface-input border px-2 py-1 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                            />
                            <button
                              type="submit"
                              className="p-1 rounded-lg bg-emerald-600 text-white cursor-pointer"
                              title="Enregistrer le nom"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingGoalId(null)}
                              className="p-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                              title="Annuler"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                              {goal.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGoalId(goal.id);
                                setEditingGoalName(goal.name);
                              }}
                              className="p-1 rounded-md text-zinc-400 hover:text-black dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                              title="Modifier le nom de l’épargne"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                          {latestDate && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDateFR(latestDate)}
                            </p>
                          )}
                          {goal.deadline && (
                            <p className="text-xs text-slate-400 flex items-center gap-1">
                              Échéance : {formatDateFR(goal.deadline)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSurveyGoalId(goal.id);
                          setSurveyTitle(`Sondage — ${goal.name}`);
                          setShowNewSurvey(true);
                          document
                            .getElementById('surveys-section')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300 transition-colors cursor-pointer"
                        title="Créer un sondage pour cette épargne"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Sondage</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareGoal(goal)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          copiedGoalId === goal.id
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400'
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
                        href={buildSharedGoalUrl(
                          goal,
                          currency,
                          surveys.find(
                            (s) => s.goalId === goal.id && s.validated && !s.hidden
                          )
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors"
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

                  {/* Sub-savings created from surveys on this goal */}
                  {subGoals.length > 0 && (
                    <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Sous-épargnes ({subGoals.length})
                      </div>
                      <div className="space-y-2">
                        {subGoals.map((sub) => {
                          const subPct =
                            sub.targetAmount > 0
                              ? Math.min(
                                  100,
                                  Math.round((sub.currentAmount / sub.targetAmount) * 100)
                                )
                              : 100;
                          return (
                            <div
                              key={sub.id}
                              className="rounded-lg surface-panel border p-2.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-zinc-900 dark:text-white truncate">
                                  {sub.name}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    {formatMoney(sub.currentAmount, currency)}
                                    {sub.targetAmount > 0
                                      ? ` / ${formatMoney(sub.targetAmount, currency)}`
                                      : ''}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleShareGoal(sub)}
                                    className="p-1 rounded text-zinc-500 hover:text-black dark:hover:text-white cursor-pointer"
                                    title="Partager cette sous-épargne"
                                  >
                                    <Share2 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteGoal(sub.id)}
                                    className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
                                    title="Supprimer cette sous-épargne"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                              {sub.targetAmount > 0 && (
                                <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                                    style={{ width: `${subPct}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Linked Surveys on this goal card */}
                  {surveys.some((s) => s.goalId === goal.id && (showHiddenSurveys || !s.hidden)) && (
                    <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <ClipboardList className="w-3.5 h-3.5" />
                        Sondages sur cette épargne
                      </div>
                      {surveys
                        .filter((s) => s.goalId === goal.id && (showHiddenSurveys || !s.hidden))
                        .map((srv) => (
                          <div
                            key={srv.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-bold text-zinc-800 dark:text-zinc-200 truncate">
                              {srv.title} ({srv.validated && !srv.hidden ? 'Actif sur le lien' : srv.hidden ? 'Masqué' : 'En pause'})
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onToggleSurveyValidated(srv.id)}
                                className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-semibold cursor-pointer"
                              >
                                {srv.validated ? 'Pause' : 'Valider'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleSurveyHidden(srv.id)}
                                className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-semibold cursor-pointer"
                              >
                                {srv.hidden ? 'Afficher' : 'Masquer'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSurvey(srv.id)}
                                className="p-1 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
                                title="Supprimer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}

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
                            <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
                      className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
        </div>
      )}

      {/* Savings Surveys Section */}
      <div id="surveys-section" className="rounded-2xl surface-panel border p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Sondages d’épargne (Oui / Non + Combien ?)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Associez un sondage à une épargne, posez 1 à 3+ questions Oui/Non et la question finale « Combien ? ». Si Oui : elle entre son montant ; si Non : dommage !
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            {surveys.some((s) => s.hidden) && (
              <button
                type="button"
                onClick={() => setShowHiddenSurveys((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {showHiddenSurveys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showHiddenSurveys
                  ? 'Cacher les masqués'
                  : `Masqués (${surveys.filter((s) => s.hidden).length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowNewSurvey((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-dark-gold bg-dark-gold-hover text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouveau sondage
            </button>
          </div>
        </div>

        {showNewSurvey && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = surveySuggestions
                .split(/[,;\s]+/)
                .map((s) => parseFloat(s.replace(',', '.')))
                .filter((n) => !Number.isNaN(n) && n > 0);
              const linkedGoal = goals.find((g) => g.id === surveyGoalId);
              const res = onAddSurvey({
                goalId: linkedGoal?.id,
                goalName: linkedGoal?.name,
                title: surveyTitle,
                description: surveyDesc,
                questions: surveyQuestions,
                amountPrompt: surveyAmountPrompt,
                suggestedAmounts: parsed,
                validated: surveyValidatedNow,
              });
              if (res.ok) {
                setSurveyTitle('');
                setSurveyDesc('');
                setSurveyGoalId('');
                setSurveyQuestions(['Souhaitez-vous participer à cette épargne ?']);
                setSurveyAmountPrompt('Combien ?');
                setShowNewSurvey(false);
              }
            }}
            className="rounded-xl surface-input border p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Épargne concernée
                </label>
                <select
                  value={surveyGoalId}
                  onChange={(e) => {
                    const gid = e.target.value;
                    setSurveyGoalId(gid);
                    const found = goals.find((g) => g.id === gid);
                    if (found && !surveyTitle.trim()) {
                      setSurveyTitle(`Sondage — ${found.name}`);
                    }
                  }}
                  className="w-full rounded-xl surface-panel border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  <option value="">Nouvelle épargne automatique</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Titre du sondage *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex : Cotisation projet"
                  value={surveyTitle}
                  onChange={(e) => setSurveyTitle(e.target.value)}
                  className="w-full rounded-xl surface-panel border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
            </div>

            {/* Dynamic Oui/Non Questions */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                  Questions à répondre par Oui ou Non
                </label>
                <button
                  type="button"
                  onClick={() => setSurveyQuestions((prev) => [...prev, ''])}
                  className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  + Ajouter une question Oui/Non
                </button>
              </div>
              {surveyQuestions.map((q, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs font-bold text-zinc-400 w-5 shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    required
                    placeholder={`Question ${idx + 1} (réponse Oui / Non)`}
                    value={q}
                    onChange={(e) =>
                      setSurveyQuestions((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item))
                      )
                    }
                    className="flex-1 min-w-0 rounded-xl surface-panel border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  {surveyQuestions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSurveyQuestions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
                      title="Retirer cette question"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Dernière question (si Oui)
                </label>
                <input
                  type="text"
                  value={surveyAmountPrompt}
                  onChange={(e) => setSurveyAmountPrompt(e.target.value)}
                  placeholder="Combien ?"
                  className="w-full rounded-xl surface-panel border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Montants suggérés (optionnel)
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

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={surveyValidatedNow}
                onChange={(e) => setSurveyValidatedNow(e.target.checked)}
                className="rounded accent-emerald-600"
              />
              Valider immédiatement lorsque je finis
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
                Enregistrer le sondage
              </button>
            </div>
          </form>
        )}

        {surveys.filter((s) => showHiddenSurveys || !s.hidden).length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-4">
            {surveys.length === 0
              ? 'Aucun sondage créé pour le moment.'
              : 'Tous vos sondages sont masqués.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {surveys
              .filter((s) => showHiddenSurveys || !s.hidden)
              .map((survey) => {
                const surveyUrl = buildSharedSurveyUrl(survey);
                const responses = surveyResponses.filter((r) => r.surveyId === survey.id);
                return (
                  <div
                    key={survey.id}
                    className={`rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-3 ${
                      survey.hidden ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                          {survey.title}
                        </span>
                        {survey.goalName && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            Épargne : {survey.goalName}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            survey.hidden
                              ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                              : survey.validated
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/15 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {survey.hidden
                            ? 'Masqué'
                            : survey.validated
                            ? 'Validé • Lien actif'
                            : 'Non validé'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {(survey.questions?.length ?? 1)} question(s) Oui/Non + « {survey.amountPrompt || 'Combien ?'} »
                      </p>
                      {onLinkSurveyToGoal && goals.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] font-semibold text-zinc-500">
                            Afficher sur le lien de :
                          </span>
                          <select
                            value={survey.goalId ?? ''}
                            onChange={(e) => onLinkSurveyToGoal(survey.id, e.target.value)}
                            className="rounded-lg surface-input border px-2 py-1 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                          >
                            <option value="">Aucune (lien sondage uniquement)</option>
                            {goals
                              .filter((g) => !g.parentGoalId)
                              .map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name}
                                </option>
                              ))}
                          </select>
                        </div>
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
                        {survey.validated ? 'Pause' : 'Valider'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleSurveyHidden(survey.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                        title={survey.hidden ? 'Afficher ce sondage' : 'Masquer ce sondage'}
                      >
                        {survey.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {survey.hidden ? 'Afficher' : 'Masquer'}
                      </button>

                      {survey.validated && !survey.hidden && (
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

                    {responses.length > 0 && (
                      <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Réponses reçues ({responses.length})
                        </div>
                        <div className="space-y-2">
                          {responses.map((resp) => (
                            <div
                              key={resp.id}
                              className="rounded-lg surface-panel border p-2.5 text-xs space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                      resp.accepted !== false
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    }`}
                                  >
                                    {resp.accepted !== false ? 'Oui' : 'Non (Dommage)'}
                                  </span>
                                  <span className="font-bold text-zinc-900 dark:text-white">
                                    {resp.contributorName}
                                  </span>
                                </div>
                                <span className="text-[11px] text-zinc-400">
                                  {formatDateFR(resp.createdAt.slice(0, 10))}
                                </span>
                              </div>

                              {resp.questionAnswers && resp.questionAnswers.length > 0 && (
                                <div className="space-y-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">
                                  {resp.questionAnswers.map((qa, i) => (
                                    <div key={i} className="flex items-center justify-between gap-2">
                                      <span className="truncate">
                                        {i + 1}. {qa.question}
                                      </span>
                                      <span
                                        className={`font-bold shrink-0 ${
                                          qa.answer === 'yes'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-red-600 dark:text-red-400'
                                        }`}
                                      >
                                        {qa.answer === 'yes' ? 'Oui' : 'Non'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {resp.accepted !== false && resp.amount > 0 && (
                                <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 font-bold">
                                  <span className="text-zinc-700 dark:text-zinc-200">
                                    Objectif : {resp.objectiveName || resp.contributorName}
                                  </span>
                                  <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    Cible : {formatMoney(resp.amount, currency)}
                                  </span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}
