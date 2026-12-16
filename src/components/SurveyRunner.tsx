import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { CURRENCIES } from '../data/defaults';
import {
  fetchSharedGoalFromSupabase,
  isSupabaseConfigured,
  submitSurveyResponseToSupabase,
  supabase,
  syncGoalToSupabase,
} from '../lib/supabase';
import type { SavingsGoal, SavingsSurvey } from '../types/finance';
import { formatMoney } from '../utils/format';
import {
  buildSharedGoalUrl,
  createGoalFromSurveyInLocalStorage,
  getOrCreateWorkspaceCode,
  readLiveGoalFromLocalStorage,
  slugifyGoalName,
  type SharedGoalPayload,
} from '../utils/share';
import { ConfirmModal } from './ConfirmModal';

interface SurveyRunnerProps {
  survey: SavingsSurvey;
}

export function SurveyRunner({ survey }: SurveyRunnerProps) {
  const questions =
    survey.questions && survey.questions.length > 0
      ? survey.questions
      : ['Souhaitez-vous participer à cette épargne ?'];

  const [currentStep, setCurrentStep] = useState(0);
  const [declined, setDeclined] = useState(false);
  const [amount, setAmount] = useState('');
  const [goalTitle, setGoalTitle] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [createdGoal, setCreatedGoal] = useState<SavingsGoal | null>(null);
  const [liveGoalData, setLiveGoalData] = useState<SharedGoalPayload | null>(null);
  const [showInlineTracker, setShowInlineTracker] = useState(false);
  const [sentFeedback, setSentFeedback] = useState(false);
  const [confirmChoice, setConfirmChoice] = useState<'show' | 'send' | null>(null);

  const symbol = CURRENCIES[survey.currency]?.symbol ?? 'FCFA';

  const refreshLiveGoal = useCallback(async (goalId: string) => {
    if (isSupabaseConfigured) {
      const remote = await fetchSharedGoalFromSupabase(goalId);
      if (remote) {
        setLiveGoalData({
          id: remote.id,
          name: remote.name,
          currentAmount: Number(remote.current_amount),
          targetAmount: Number(remote.target_amount),
          deadline: remote.deadline ?? undefined,
          color: remote.color,
          icon: remote.icon,
          currency: remote.currency,
          deposits: Array.isArray(remote.deposits) ? remote.deposits : [],
          updatedAt: remote.updated_at.slice(0, 10),
        });
        return;
      }
    }
    const local = readLiveGoalFromLocalStorage(goalId);
    if (local) setLiveGoalData(local);
  }, []);

  useEffect(() => {
    if (!showInlineTracker || !createdGoal) return;
    void refreshLiveGoal(createdGoal.id);
    if (!supabase) return;
    const channel = supabase
      .channel(`survey-goal-${createdGoal.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'shared_goals',
          filter: `id=eq.${createdGoal.id}`,
        },
        () => {
          void refreshLiveGoal(createdGoal.id);
        }
      )
      .subscribe();
    return () => {
      if (supabase) void supabase.removeChannel(channel);
    };
  }, [showInlineTracker, createdGoal, refreshLiveGoal]);

  if (survey.hidden) {
    return (
      <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 text-center space-y-1.5">
        <EyeOff className="w-6 h-6 text-zinc-500 mx-auto" />
        <p className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
          Sondage masqué
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Ce sondage a été masqué par son créateur.
        </p>
      </div>
    );
  }

  if (!survey.validated) {
    return (
      <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-5 text-center space-y-1.5">
        <Lock className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" />
        <p className="text-sm font-bold text-red-700 dark:text-red-300">
          Sondage en attente de validation
        </p>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Ce sondage n’a pas encore été validé par son créateur.
        </p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const numericAmount = parseFloat(amount.replace(',', '.'));
    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      setError('Veuillez saisir un montant cible valide supérieur à 0.');
      return;
    }

    const cleanObjective = goalTitle.trim();
    if (!cleanObjective) {
      setError('Veuillez entrer le nom de l’objectif de l’épargne.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanName = contributorName.trim();
      const today = new Date().toISOString().slice(0, 10);
      const localGoal = createGoalFromSurveyInLocalStorage(
        survey.id,
        cleanObjective,
        cleanName,
        numericAmount
      );

      const finalGoalName = cleanName
        ? `${cleanObjective} — ${cleanName}`
        : cleanObjective;
      const goal: SavingsGoal = localGoal ?? {
        id: slugifyGoalName(finalGoalName),
        name: finalGoalName,
        targetAmount: numericAmount,
        currentAmount: 0,
        color: '#16a34a',
        icon: 'PiggyBank',
      };

      if (isSupabaseConfigured) {
        const ownerCode = getOrCreateWorkspaceCode();
        await Promise.all([
          submitSurveyResponseToSupabase({
            id: `resp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            surveyId: survey.id,
            contributorName: finalGoalName,
            amount: numericAmount,
            goalId: goal.id,
            createdAt: new Date().toISOString(),
          }),
          syncGoalToSupabase(goal, [], survey.currency, ownerCode),
        ]);
      }

      setCreatedGoal(goal);
      setLiveGoalData({
        id: goal.id,
        name: goal.name,
        currentAmount: 0,
        targetAmount: numericAmount,
        color: goal.color,
        icon: goal.icon,
        currency: survey.currency,
        deposits: [],
        updatedAt: today,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmChoice = async () => {
    if (!createdGoal) return;
    if (confirmChoice === 'show') {
      setShowInlineTracker(true);
      return;
    }
    if (confirmChoice === 'send') {
      const goalUrl = buildSharedGoalUrl(createdGoal, survey.currency);
      try {
        if (navigator.share) {
          await navigator.share({
            title: createdGoal.name,
            text: `Suivi de mon objectif d’épargne « ${createdGoal.name} »`,
            url: goalUrl,
          });
        } else {
          await navigator.clipboard.writeText(goalUrl);
        }
        setSentFeedback(true);
        setTimeout(() => setSentFeedback(false), 4000);
      } catch {
        window.prompt('Lien de votre épargne à envoyer :', goalUrl);
      }
    }
  };

  if (createdGoal) {
    return (
      <div className="space-y-4">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-extrabold text-zinc-900 dark:text-white">
            Épargne créée avec succès !
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Objectif <strong>{createdGoal.name}</strong> • Montant cible :{' '}
            <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatMoney(createdGoal.targetAmount, survey.currency)}
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmChoice('show')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            Afficher sur cette page
          </button>
          <button
            type="button"
            onClick={() => setConfirmChoice('send')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-dark-gold bg-dark-gold-hover text-xs font-extrabold transition-colors cursor-pointer"
          >
            {sentFeedback ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                Lien prêt / copié !
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Envoyer l’épargne
              </>
            )}
          </button>
        </div>

        {showInlineTracker && liveGoalData && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Suivi de l’évolution en direct
                </span>
                <h4 className="text-base font-extrabold text-zinc-900 dark:text-white">
                  {liveGoalData.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => void refreshLiveGoal(liveGoalData.id)}
                className="p-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                title="Actualiser"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatMoney(liveGoalData.currentAmount, liveGoalData.currency)}
              </div>
              <div className="text-xs font-bold text-zinc-500 tabular-nums">
                Cible : {formatMoney(liveGoalData.targetAmount, liveGoalData.currency)}
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                style={{
                  width: `${
                    liveGoalData.targetAmount > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (liveGoalData.currentAmount / liveGoalData.targetAmount) * 100
                          )
                        )
                      : 0
                  }%`,
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-zinc-500 truncate">
                {buildSharedGoalUrl(createdGoal, survey.currency)}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    buildSharedGoalUrl(createdGoal, survey.currency)
                  );
                  setSentFeedback(true);
                  setTimeout(() => setSentFeedback(false), 2500);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-[11px] font-bold cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" />
                Copier
              </button>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(confirmChoice)}
          title={
            confirmChoice === 'show'
              ? 'Afficher l’épargne sur cette page ?'
              : 'Envoyer cette épargne ?'
          }
          message={
            confirmChoice === 'show'
              ? 'Voulez-vous afficher le suivi en direct de cette épargne sur la même page ?'
              : 'Voulez-vous préparer et partager le lien de suivi de cette épargne ?'
          }
          confirmLabel="Confirmer"
          onConfirm={() => void handleConfirmChoice()}
          onCancel={() => setConfirmChoice(null)}
        />
      </div>
    );
  }

  if (declined) {
    return (
      <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-6 text-center space-y-3">
        <XCircle className="w-10 h-10 text-red-600 dark:text-red-400 mx-auto" />
        <div>
          <h3 className="text-lg font-extrabold text-red-700 dark:text-red-300">
            Dommage !
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
            Vous avez répondu Non. Aucune épargne n’a été créée.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDeclined(false);
            setCurrentStep(0);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Recommencer
        </button>
      </div>
    );
  }

  // Step-by-step Oui / Non: one question at a time
  if (currentStep < questions.length) {
    return (
      <div className="rounded-xl surface-input border p-4 space-y-3">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500">
          <span>
            Question {currentStep + 1} sur {questions.length + 1}
          </span>
        </div>
        <p className="text-sm font-bold text-zinc-900 dark:text-white">
          {questions[currentStep]}
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setCurrentStep((s) => s + 1)}
            className="py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
          >
            Oui
          </button>
          <button
            type="button"
            onClick={() => setDeclined(true)}
            className="py-2.5 rounded-xl text-xs font-extrabold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
          >
            Non
          </button>
        </div>
      </div>
    );
  }

  // Final Step: Combien ? (Montant cible) + Nom de l'objectif de l'épargne
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-extrabold text-emerald-700 dark:text-emerald-400 mb-2">
          {survey.amountPrompt || 'Combien ?'} — Montant cible ({symbol}) *
        </label>

        {survey.suggestedAmounts.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2.5">
            {survey.suggestedAmounts.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(String(val))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                  Number(amount) === val
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'surface-input text-zinc-800 dark:text-zinc-200 hover:border-emerald-500'
                }`}
              >
                {formatMoney(val, survey.currency)}
              </button>
            ))}
          </div>
        )}

        <input
          type="number"
          min="1"
          step="any"
          required
          placeholder="Entrez votre montant cible"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-xl surface-input border px-3.5 py-2.5 text-base font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        />
      </div>

      <div>
        <label className="block text-sm font-extrabold text-zinc-900 dark:text-white mb-1.5">
          Nom de l’objectif de l’épargne *
        </label>
        <input
          type="text"
          required
          placeholder="Ex : Cerena, Projet maison, Fonds d’urgence..."
          value={goalTitle}
          onChange={(e) => setGoalTitle(e.target.value)}
          className="w-full rounded-xl surface-input border px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
          Votre nom (optionnel)
        </label>
        <input
          type="text"
          placeholder="Ex : Aminata..."
          value={contributorName}
          onChange={(e) => setContributorName(e.target.value)}
          className="w-full rounded-xl surface-input border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        />
      </div>

      {error && (
        <p className="text-xs font-bold text-red-600 dark:text-red-400">{error}</p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold transition-colors cursor-pointer shadow-sm"
      >
        {submitting ? 'Validation en cours...' : 'Valider'}
      </button>
    </form>
  );
}
