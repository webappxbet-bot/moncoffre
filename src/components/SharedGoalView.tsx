import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, ClipboardList, Lock, PiggyBank, RefreshCw } from 'lucide-react';
import {
  fetchGoalSurveyFromSupabase,
  fetchSharedGoalFromSupabase,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import type { SavingsSurvey } from '../types/finance';
import { formatDateFR, formatMoney } from '../utils/format';
import {
  getSharedGoalFallbackFromUrl,
  readActiveSurveyForGoalFromLocalStorage,
  readLiveGoalFromLocalStorage,
  STORAGE_KEY,
  type SharedGoalPayload,
} from '../utils/share';
import { CategoryIcon } from './CategoryIcon';
import { SurveyRunner } from './SurveyRunner';

interface SharedGoalViewProps {
  goalId: string;
}

export function SharedGoalView({ goalId }: SharedGoalViewProps) {
  const [data, setData] = useState<SharedGoalPayload | null>(
    () =>
      readLiveGoalFromLocalStorage(goalId) ??
      getSharedGoalFallbackFromUrl(goalId)?.payload ??
      null
  );
  const [embeddedSurvey, setEmbeddedSurvey] = useState<SavingsSurvey | null>(
    () =>
      readActiveSurveyForGoalFromLocalStorage(goalId) ??
      getSharedGoalFallbackFromUrl(goalId)?.embeddedSurvey ??
      null
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured && !data);
  const [liveSource, setLiveSource] = useState<'supabase' | 'local'>(
    isSupabaseConfigured ? 'supabase' : 'local'
  );

  const loadLatest = useCallback(async () => {
    if (isSupabaseConfigured) {
      const [remote, remoteSurvey] = await Promise.all([
        fetchSharedGoalFromSupabase(goalId),
        fetchGoalSurveyFromSupabase(goalId),
      ]);
      if (remoteSurvey) {
        setEmbeddedSurvey(remoteSurvey);
      } else {
        const localSurvey =
          readActiveSurveyForGoalFromLocalStorage(goalId) ??
          getSharedGoalFallbackFromUrl(goalId)?.embeddedSurvey ??
          null;
        setEmbeddedSurvey(localSurvey);
      }
      if (remote) {
        setData({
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
        setLiveSource('supabase');
        setLoading(false);
        return;
      }
    }

    const local =
      readLiveGoalFromLocalStorage(goalId) ??
      getSharedGoalFallbackFromUrl(goalId)?.payload ??
      null;
    if (local) {
      setData(local);
      setLiveSource('local');
    }
    const localSurvey =
      readActiveSurveyForGoalFromLocalStorage(goalId) ??
      getSharedGoalFallbackFromUrl(goalId)?.embeddedSurvey ??
      null;
    setEmbeddedSurvey(localSurvey);
    setLoading(false);
  }, [goalId]);

  useEffect(() => {
    void loadLatest();

    // 1. Live sync across browser tabs on same device
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || (e.key && e.key.startsWith('moncoffre_user_'))) {
        const local = readLiveGoalFromLocalStorage(goalId);
        if (local) setData(local);
        const localSurvey = readActiveSurveyForGoalFromLocalStorage(goalId);
        setEmbeddedSurvey(localSurvey);
      }
    };
    window.addEventListener('storage', onStorage);

    // 2. Live sync across ANY device via Supabase Realtime
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      channel = supabase
        .channel(`shared-goal-${goalId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'shared_goals',
            filter: `id=eq.${goalId}`,
          },
          () => {
            void loadLatest();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'shared_goals',
            filter: `id=eq.survey_for_${goalId}`,
          },
          () => {
            void loadLatest();
          }
        )
        .subscribe();
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [goalId, loadLatest]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f4f7f6] dark:bg-[#071112] flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <RefreshCw className="w-4 h-4 animate-spin" />
          Chargement de l’épargne partagée...
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#f4f7f6] dark:bg-[#071112] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0d191b] border border-teal-900/10 p-6 text-center space-y-2 shadow-sm">
          <Lock className="w-8 h-8 text-emerald-600 mx-auto" />
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            Épargne introuvable
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ce lien d’épargne n’est pas encore synchronisé en ligne ou a été supprimé.
          </p>
        </div>
      </div>
    );
  }

  const hasTarget = data.targetAmount > 0;
  const pct = hasTarget
    ? Math.min(100, Math.round((data.currentAmount / data.targetAmount) * 100))
    : 100;
  const remaining = Math.max(0, data.targetAmount - data.currentAmount);
  const completed = hasTarget && data.currentAmount >= data.targetAmount;

  return (
    <div className="min-h-screen surface-canvas text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg space-y-5">
        {/* Privacy + Live status badge */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-semibold border border-emerald-500/30">
            <Lock className="w-3.5 h-3.5" />
            Accès restreint — Uniquement cette épargne
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {liveSource === 'supabase' ? 'En direct (Supabase)' : 'En direct'}
          </span>
        </div>

        {/* Main Card */}
        <div className="rounded-3xl surface-panel border shadow-xl overflow-hidden">
          <div
            className="p-6 text-white"
            style={{
              background: `linear-gradient(135deg, ${data.color || '#15803d'}, #0a0a0a)`,
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                  <CategoryIcon name={data.icon} className="w-6 h-6 text-white" />
                </span>
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                    Épargne partagée
                  </span>
                  <h1 className="text-xl sm:text-2xl font-extrabold truncate">
                    {data.name}
                  </h1>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadLatest()}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
                title="Actualiser"
              >
                <RefreshCw className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="mt-6 flex items-baseline justify-between gap-2">
              <div>
                <div className="text-3xl font-extrabold tabular-nums">
                  {formatMoney(data.currentAmount, data.currency)}
                </div>
                <div className="text-xs text-white/85 mt-0.5 tabular-nums">
                  {hasTarget
                    ? `sur un objectif de ${formatMoney(data.targetAmount, data.currency)}`
                    : 'Total épargné (épargne libre)'}
                </div>
              </div>
              {hasTarget && (
                <span className="text-lg font-extrabold px-3 py-1 rounded-full bg-white/20 tabular-nums">
                  {pct}%
                </span>
              )}
            </div>

            {hasTarget && (
              <div className="mt-4 h-3 w-full rounded-full bg-black/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
              {hasTarget ? (
                completed ? (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <CheckCircle2 className="w-4 h-4" /> Objectif atteint !
                  </span>
                ) : (
                  <span className="tabular-nums">
                    Reste {formatMoney(remaining, data.currency)} à épargner
                  </span>
                )
              ) : (
                <span>Suivi en lecture seule</span>
              )}
              {data.deadline && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Échéance : {formatDateFR(data.deadline)}
                </span>
              )}
            </div>
          </div>

          <div className="p-6 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <PiggyBank className="w-4 h-4 text-[#16a34a]" />
              Historique de cette épargne
            </h2>

            {data.deposits.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Aucun versement détaillé enregistré pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-teal-900/30">
                {data.deposits.map((dep, idx) => (
                  <div
                    key={`${dep.date}-${idx}`}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {dep.source}
                      </p>
                      <p className="text-xs text-slate-400">{formatDateFR(dep.date)}</p>
                    </div>
                    <span className="font-bold text-[#15803d] dark:text-[#4ade80] tabular-nums shrink-0">
                      {dep.amount >= 0 ? '+' : '−'}
                      {formatMoney(Math.abs(dep.amount), data.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Embedded Survey on the same shared goal page */}
        {embeddedSurvey && (
          <div className="rounded-3xl surface-panel border shadow-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                {embeddedSurvey.title}
              </h2>
            </div>
            <SurveyRunner survey={embeddedSurvey} />
          </div>
        )}

        <p className="text-center text-[11px] text-slate-400">
          MonCoffre • Mis à jour automatiquement en lecture seule
        </p>
      </div>
    </div>
  );
}
