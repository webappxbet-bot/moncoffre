import { useEffect, useState } from 'react';
import { ClipboardList, Lock, PiggyBank, RefreshCw } from 'lucide-react';
import {
  fetchSharedSurveyFromSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';
import type { SavingsSurvey } from '../types/finance';
import { readSurveyFromLocalStorage } from '../utils/share';
import { SurveyRunner } from './SurveyRunner';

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

          <div className="p-6">
            <SurveyRunner survey={survey} />
          </div>
        </div>
      </div>
    </div>
  );
}
