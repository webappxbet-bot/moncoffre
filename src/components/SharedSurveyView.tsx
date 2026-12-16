import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  EyeOff,
  Lock,
  PiggyBank,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { CURRENCIES } from '../data/defaults';
import {
  fetchSharedSurveyFromSupabase,
  isSupabaseConfigured,
  submitSurveyResponseToSupabase,
  syncGoalToSupabase,
} from '../lib/supabase';
import type { SavingsGoal, SavingsSurvey } from '../types/finance';
import { formatMoney } from '../utils/format';
import {
  buildSharedGoalUrl,
  createGoalFromSurveyInLocalStorage,
  getOrCreateWorkspaceCode,
  readSurveyFromLocalStorage,
  slugifyGoalName,
} from '../utils/share';

interface SharedSurveyViewProps {
  surveyId: string;
  fallbackMeta?: Partial<SavingsSurvey>;
}

export function SharedSurveyView({
  surveyId,
  fallbackMeta,
}: SharedSurveyViewProps) {
  const [survey, setSurvey] = useState<SavingsSurvey | null>(() => {
    const local = readSurveyFromLocalStorage(surveyId);
    if (local) return local;
    if (fallbackMeta?.title) {
      return {
        id: surveyId,
        goalId: fallbackMeta.goalId,
        goalName: fallbackMeta.goalName,
        title: fallbackMeta.title,
        description: fallbackMeta.description,
        questions:
          fallbackMeta.questions && fallbackMeta.questions.length > 0
            ? fallbackMeta.questions
            : ['Souhaitez-vous participer à cette épargne ?'],
        amountPrompt: fallbackMeta.amountPrompt || 'Combien ?',
        suggestedAmounts: fallbackMeta.suggestedAmounts ?? [],
        currency: fallbackMeta.currency ?? 'XOF',
        validated: Boolean(fallbackMeta.validated),
        hidden: Boolean(fallbackMeta.hidden),
        createdAt: new Date().toISOString().slice(0, 10),
      };
    }
    return null;
  });

  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured && !survey);
  const [answers, setAnswers] = useState<Record<number, 'yes' | 'no'>>({});
  const [amount, setAmount] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdGoal, setCreatedGoal] = useState<SavingsGoal | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (isSupabaseConfigured) {
        const remote = await fetchSharedSurveyFromSupabase(surveyId);
        if (active && remote) {
          setSurvey(remote);
          setLoading(false);
          return;
        }
      }
      const local = readSurveyFromLocalStorage(surveyId);
      if (active && local) {
        setSurvey(local);
      }
      if (active) setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [surveyId]);

  if (loading) {
    return (
      <div className="min-h-screen surface-canvas flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          <RefreshCw className="w-4 h-4 animate-spin" />
          Chargement du sondage...
        </div>
      </div>
    );
  }

  if (!survey) {
    return (
      <div className="min-h-screen surface-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl surface-panel border p-6 text-center space-y-2 shadow-sm">
          <Lock className="w-8 h-8 text-red-600 mx-auto" />
          <h1 className="text-base font-bold text-zinc-900 dark:text-white">
            Sondage introuvable
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Ce lien de sondage n’est plus disponible ou a été supprimé.
          </p>
        </div>
      </div>
    );
  }

  const questions =
    survey.questions && survey.questions.length > 0
      ? survey.questions
      : ['Souhaitez-vous participer à cette épargne ?'];

  const hasSaidNo = Object.values(answers).some((v) => v === 'no');
  const allAnsweredYes =
    questions.length > 0 && questions.every((_, idx) => answers[idx] === 'yes');
  const symbol = CURRENCIES[survey.currency]?.symbol ?? 'FCFA';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!survey.validated || survey.hidden) {
      setError('Ce sondage n’est pas actif actuellement.');
      return;
    }

    const numericAmount = parseFloat(amount.replace(',', '.'));
    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      setError('Veuillez saisir un montant valide supérieur à 0.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanName = contributorName.trim();
      const baseTitle = survey.goalName || survey.title;
      const localGoal = createGoalFromSurveyInLocalStorage(
        survey.id,
        baseTitle,
        cleanName,
        numericAmount,
        survey.goalId
      );

      const goalName = cleanName ? `${baseTitle} — ${cleanName}` : baseTitle;
      const goal: SavingsGoal = localGoal ?? {
        id: survey.goalId || slugifyGoalName(goalName),
        name: goalName,
        targetAmount: 0,
        currentAmount: numericAmount,
        color: '#16a34a',
        icon: 'PiggyBank',
      };

      if (isSupabaseConfigured) {
        const today = new Date().toISOString().slice(0, 10);
        const ownerCode = getOrCreateWorkspaceCode();
        await Promise.all([
          submitSurveyResponseToSupabase({
            id: `resp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            surveyId: survey.id,
            contributorName: cleanName || 'Participant',
            amount: numericAmount,
            goalId: goal.id,
            createdAt: new Date().toISOString(),
          }),
          syncGoalToSupabase(
            goal,
            [
              {
                id: `tx_srv_${Date.now()}`,
                type: 'savings',
                title: `Épargne • ${goal.name}`,
                amount: numericAmount,
                category: 'projet',
                date: today,
                note: cleanName
                  ? `Sondage « ${survey.title} » • ${cleanName}`
                  : `Sondage « ${survey.title} »`,
                goalId: goal.id,
              },
            ],
            survey.currency,
            ownerCode
          ),
        ]);
      }

      setCreatedGoal(goal);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen surface-canvas text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <div className="flex justify-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-500/30">
            <ClipboardList className="w-3.5 h-3.5" />
            Sondage d’épargne • MonCoffre
          </span>
        </div>

        <div className="rounded-3xl surface-panel border shadow-xl overflow-hidden">
          <div className="p-6 bg-savings-gradient text-white">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <PiggyBank className="w-6 h-6 text-white" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                  {survey.goalName ? `Épargne : ${survey.goalName}` : 'Sondage épargne'}
                </span>
                <h1 className="text-xl font-extrabold truncate">{survey.title}</h1>
              </div>
            </div>
            {survey.description && (
              <p className="mt-3 text-sm text-white/90 leading-relaxed">
                {survey.description}
              </p>
            )}
          </div>

          <div className="p-6 space-y-5">
            {survey.hidden ? (
              <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 text-center space-y-1.5">
                <EyeOff className="w-6 h-6 text-zinc-500 mx-auto" />
                <p className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
                  Sondage masqué
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Ce sondage a été masqué par son créateur.
                </p>
              </div>
            ) : !survey.validated ? (
              <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-5 text-center space-y-1.5">
                <Lock className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" />
                <p className="text-sm font-bold text-red-700 dark:text-red-300">
                  Sondage en attente de validation
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Ce sondage n’a pas encore été validé par son créateur.
                </p>
              </div>
            ) : createdGoal ? (
              <div className="space-y-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-zinc-900 dark:text-white">
                    Épargne validée !
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-1">
                    <strong>{createdGoal.name}</strong> a bien enregistré{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatMoney(Number(amount), survey.currency)}
                    </strong>
                    .
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <a
                    href={buildSharedGoalUrl(createdGoal)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Voir l’épargne
                  </a>
                  <a
                    href="/"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-dark-gold bg-dark-gold-hover text-xs font-extrabold transition-colors"
                  >
                    Retour à MonCoffre
                  </a>
                </div>
              </div>
            ) : hasSaidNo ? (
              <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-6 text-center space-y-3">
                <XCircle className="w-10 h-10 text-red-600 dark:text-red-400 mx-auto" />
                <div>
                  <h2 className="text-lg font-extrabold text-red-700 dark:text-red-300">
                    Dommage !
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                    Vous avez répondu Non. Aucune épargne n’a été créée.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAnswers({})}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Modifier mes réponses
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Oui / Non Questions */}
                <div className="space-y-3">
                  {questions.map((question, idx) => {
                    const ans = answers[idx];
                    return (
                      <div
                        key={idx}
                        className="rounded-xl surface-input border p-3.5 space-y-2.5"
                      >
                        <p className="text-sm font-bold text-zinc-900 dark:text-white">
                          {idx + 1}. {question}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [idx]: 'yes' }))
                            }
                            className={`py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                              ans === 'yes'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'surface-panel text-zinc-700 dark:text-zinc-200 hover:border-emerald-500'
                            }`}
                          >
                            Oui
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [idx]: 'no' }))
                            }
                            className={`py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                              ans === 'no'
                                ? 'bg-red-600 text-white border-red-600'
                                : 'surface-panel text-zinc-700 dark:text-zinc-200 hover:border-red-500'
                            }`}
                          >
                            Non
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Final Question: Combien ? (Only when all Oui) */}
                {allAnsweredYes && (
                  <form
                    onSubmit={handleSubmit}
                    className="space-y-4 pt-3 border-t border-zinc-200 dark:border-zinc-800"
                  >
                    <div>
                      <label className="block text-sm font-extrabold text-emerald-700 dark:text-emerald-400 mb-2">
                        {questions.length + 1}. {survey.amountPrompt || 'Combien ?'} ({symbol}) *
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
                        placeholder="Entrez votre montant"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="w-full rounded-xl surface-input border px-3.5 py-2.5 text-base font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Votre nom ou libellé (optionnel)
                      </label>
                      <input
                        type="text"
                        placeholder="Ex : Aminata, Ma contribution..."
                        value={contributorName}
                        onChange={(e) => setContributorName(e.target.value)}
                        className="w-full rounded-xl surface-input border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>

                    {error && (
                      <p className="text-xs font-bold text-red-600 dark:text-red-400">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold transition-colors cursor-pointer shadow-sm"
                    >
                      {submitting ? 'Validation en cours...' : 'Valider mon montant'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
