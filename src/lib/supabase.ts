import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type {
  CurrencyCode,
  FinanceState,
  SavingsGoal,
  SavingsSurvey,
  SavingsSurveyResponse,
  Transaction,
} from '../types/finance';

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  'https://iaciyhsvbdmyvoncdjtj.supabase.co';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  'sb_publishable_WPXRYggcIKNa1go4rPo4PQ_IaX2t8q1';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  : null;

export type CloudSyncStatus = 'unconfigured' | 'ready' | 'tables_missing' | 'synced';

let sharedGoalsTableMissing = false;
let sharedSurveysTableMissing = false;
let workspacesTableMissing = false;
let userStateTableMissing = false;

function isMissingTableError(err: { code?: string; message?: string; status?: number } | null): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    err.status === 404 ||
    Boolean(err.message && err.message.includes('Could not find the table'))
  );
}

export function resetSupabaseCircuitBreaker(): void {
  sharedGoalsTableMissing = false;
  sharedSurveysTableMissing = false;
  workspacesTableMissing = false;
  userStateTableMissing = false;
}

export function getCloudSyncStatus(isAuthenticated = false): CloudSyncStatus {
  if (!isSupabaseConfigured) return 'unconfigured';
  if (isAuthenticated && userStateTableMissing) return 'tables_missing';
  if (!isAuthenticated && (sharedGoalsTableMissing || workspacesTableMissing)) return 'tables_missing';
  return 'ready';
}

export interface SharedGoalRecord {
  id: string;
  user_id?: string | null;
  owner_code?: string;
  name: string;
  current_amount: number;
  target_amount: number;
  deadline: string | null;
  color: string;
  icon: string;
  currency: CurrencyCode;
  deposits: {
    date: string;
    amount: number;
    source: string;
  }[];
  updated_at: string;
}

export async function syncGoalToSupabase(
  goal: SavingsGoal,
  allTransactions: Transaction[],
  currency: CurrencyCode,
  ownerCode: string,
  userId?: string | null
): Promise<boolean> {
  if (!supabase || sharedGoalsTableMissing) return false;

  const deposits = allTransactions
    .filter((t) => t.type === 'savings' && t.goalId === goal.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 50)
    .map((t) => ({
      date: t.date,
      amount: t.amount,
      source: t.note || t.title,
    }));

  const record: SharedGoalRecord = {
    id: goal.id,
    user_id: userId ?? null,
    owner_code: ownerCode,
    name: goal.name,
    current_amount: goal.currentAmount,
    target_amount: goal.targetAmount,
    deadline: goal.deadline ?? null,
    color: goal.color,
    icon: goal.icon,
    currency,
    deposits,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('shared_goals')
    .upsert(record, { onConflict: 'id' });

  if (error) {
    if (isMissingTableError(error)) {
      sharedGoalsTableMissing = true;
    }
    return false;
  }
  return true;
}

export async function fetchSharedGoalFromSupabase(
  goalId: string
): Promise<SharedGoalRecord | null> {
  if (!supabase || sharedGoalsTableMissing) return null;

  const { data, error } = await supabase
    .from('shared_goals')
    .select('*')
    .eq('id', goalId)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      sharedGoalsTableMissing = true;
    }
    return null;
  }
  return (data as SharedGoalRecord | null) ?? null;
}

export async function deleteGoalFromSupabase(
  goalId: string,
  ownerCode: string,
  userId?: string | null
): Promise<void> {
  if (!supabase || sharedGoalsTableMissing) return;
  let query = supabase.from('shared_goals').delete().eq('id', goalId);
  if (userId) {
    query = query.eq('user_id', userId);
  } else {
    query = query.eq('owner_code', ownerCode);
  }
  const { error } = await query;

  if (error && isMissingTableError(error)) {
    sharedGoalsTableMissing = true;
  }
}

// Authenticated account cloud sync (user_finance_state)
export async function pushUserAccountState(
  userId: string,
  state: FinanceState
): Promise<boolean> {
  if (!supabase || userStateTableMissing || !userId) return false;

  const { error } = await supabase.from('user_finance_state').upsert(
    {
      user_id: userId,
      state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    if (isMissingTableError(error)) {
      userStateTableMissing = true;
    }
    return false;
  }
  return true;
}

export async function pullUserAccountState(
  userId: string
): Promise<FinanceState | null> {
  if (!supabase || userStateTableMissing || !userId) return null;

  const { data, error } = await supabase
    .from('user_finance_state')
    .select('state')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      userStateTableMissing = true;
    }
    return null;
  }
  if (!data || !data.state) return null;
  return data.state as FinanceState;
}

// Guest fallback sync by workspace code
export async function pushWorkspaceToSupabase(
  workspaceCode: string,
  state: FinanceState
): Promise<boolean> {
  if (!supabase || workspacesTableMissing || !workspaceCode) return false;

  const { error } = await supabase.from('user_workspaces').upsert(
    {
      workspace_code: workspaceCode,
      state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'workspace_code' }
  );

  if (error) {
    if (isMissingTableError(error)) {
      workspacesTableMissing = true;
    }
    return false;
  }
  return true;
}

export async function pullWorkspaceFromSupabase(
  workspaceCode: string
): Promise<FinanceState | null> {
  if (!supabase || !workspaceCode) return null;
  resetSupabaseCircuitBreaker();

  const { data, error } = await supabase
    .from('user_workspaces')
    .select('state')
    .eq('workspace_code', workspaceCode.trim().toUpperCase())
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      workspacesTableMissing = true;
    }
    return null;
  }
  if (!data || !data.state) return null;
  return data.state as FinanceState;
}

// Friendly French translation for Supabase Auth errors
export function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email ou mot de passe incorrect.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Votre adresse email n’est pas encore confirmée. Vérifiez votre boîte mail (et vos spams).';
  }
  if (lower.includes('user already registered')) {
    return 'Un compte existe déjà avec cet email. Connectez-vous directement.';
  }
  if (lower.includes('password should be at least')) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Trop de tentatives rapprochées. Patientez une minute avant de réessayer.';
  }
  if (lower.includes('unable to validate email')) {
    return 'Veuillez entrer une adresse email valide.';
  }
  return message;
}

export async function syncSurveyToSupabase(
  survey: SavingsSurvey,
  ownerCode: string,
  userId?: string | null
): Promise<boolean> {
  // Also mirror linked goal surveys into existing `shared_goals` table so /e/<goalId>
  // always shows the live survey across any device without requiring extra SQL tables.
  if (supabase && !sharedGoalsTableMissing && survey.goalId) {
    const metaPayload = JSON.stringify({
      q: survey.questions ?? [],
      ap: survey.amountPrompt ?? 'Combien ?',
      s: survey.suggestedAmounts ?? [],
      h: Boolean(survey.hidden),
      d: survey.description ?? '',
      c: survey.currency,
    });
    const { error: mirrorErr } = await supabase.from('shared_goals').upsert(
      {
        id: `survey_for_${survey.goalId}`,
        user_id: userId ?? null,
        owner_code: `goal_survey:${survey.goalId}`,
        name: survey.title,
        current_amount: survey.validated && !survey.hidden ? 1 : 0,
        target_amount: 0,
        deadline: null,
        color: '#16a34a',
        icon: 'ClipboardList',
        currency: survey.currency,
        deposits: [
          {
            date: survey.id,
            amount: survey.validated && !survey.hidden ? 1 : 0,
            source: metaPayload,
          },
        ],
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (mirrorErr && userId) {
      // Fallback without user_id if RLS or existing row ownership differs
      await supabase.from('shared_goals').upsert(
        {
          id: `survey_for_${survey.goalId}`,
          user_id: null,
          owner_code: `goal_survey:${survey.goalId}`,
          name: survey.title,
          current_amount: survey.validated && !survey.hidden ? 1 : 0,
          target_amount: 0,
          deadline: null,
          color: '#16a34a',
          icon: 'ClipboardList',
          currency: survey.currency,
          deposits: [
            {
              date: survey.id,
              amount: survey.validated && !survey.hidden ? 1 : 0,
              source: metaPayload,
            },
          ],
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    }
  }

  if (!supabase || sharedSurveysTableMissing) return false;

  const { error } = await supabase.from('shared_surveys').upsert(
    {
      id: survey.id,
      user_id: userId ?? null,
      owner_code: ownerCode,
      title: survey.title,
      description: survey.description ?? null,
      suggested_amounts: survey.suggestedAmounts,
      currency: survey.currency,
      validated: survey.validated,
      created_at: survey.createdAt,
    },
    { onConflict: 'id' }
  );

  if (error) {
    if (isMissingTableError(error)) {
      sharedSurveysTableMissing = true;
    }
    return false;
  }
  return true;
}

export async function fetchGoalSurveyFromSupabase(
  goalId: string
): Promise<SavingsSurvey | null> {
  if (!supabase || sharedGoalsTableMissing) return null;

  const { data, error } = await supabase
    .from('shared_goals')
    .select('*')
    .eq('id', `survey_for_${goalId}`)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      sharedGoalsTableMissing = true;
    }
    return null;
  }
  if (!data) return null;

  const firstDep = Array.isArray(data.deposits) ? data.deposits[0] : null;
  if (!firstDep || Number(firstDep.amount) <= 0) return null;

  try {
    const meta = JSON.parse(String(firstDep.source || '{}')) as {
      q?: string[];
      ap?: string;
      s?: number[];
      h?: boolean;
      d?: string;
      c?: CurrencyCode;
    };
    if (meta.h) return null;
    return {
      id: String(firstDep.date || `srv_${goalId}`),
      goalId,
      title: data.name,
      description: meta.d || undefined,
      questions: Array.isArray(meta.q) ? meta.q : [],
      amountPrompt: meta.ap || 'Combien ?',
      suggestedAmounts: Array.isArray(meta.s) ? meta.s : [],
      currency: meta.c ?? data.currency ?? 'XOF',
      validated: true,
      hidden: false,
      createdAt: String(data.updated_at || '').slice(0, 10),
    };
  } catch {
    return null;
  }
}

export async function fetchSharedSurveyFromSupabase(
  surveyId: string
): Promise<SavingsSurvey | null> {
  if (!supabase || sharedSurveysTableMissing) return null;

  const { data, error } = await supabase
    .from('shared_surveys')
    .select('*')
    .eq('id', surveyId)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      sharedSurveysTableMissing = true;
    }
    return null;
  }
  if (!data) return null;
  return {
    id: data.id,
    title: data.title,
    description: data.description ?? undefined,
    suggestedAmounts: Array.isArray(data.suggested_amounts) ? data.suggested_amounts : [],
    currency: data.currency ?? 'XOF',
    validated: Boolean(data.validated),
    createdAt: data.created_at ?? new Date().toISOString().slice(0, 10),
  };
}

export async function submitSurveyResponseToSupabase(
  response: SavingsSurveyResponse
): Promise<boolean> {
  if (!supabase || sharedSurveysTableMissing) return false;

  const { error } = await supabase.from('shared_survey_responses').insert({
    id: response.id,
    survey_id: response.surveyId,
    contributor_name: response.contributorName,
    amount: response.amount,
    goal_id: response.goalId,
    created_at: response.createdAt,
  });

  if (error) {
    if (isMissingTableError(error)) {
      sharedSurveysTableMissing = true;
    }
    return false;
  }
  return true;
}

export async function fetchSurveyResponsesFromSupabase(
  surveyIds: string[]
): Promise<SavingsSurveyResponse[]> {
  if (!supabase || sharedSurveysTableMissing || surveyIds.length === 0) return [];

  const { data, error } = await supabase
    .from('shared_survey_responses')
    .select('*')
    .in('survey_id', surveyIds);

  if (error) {
    if (isMissingTableError(error)) {
      sharedSurveysTableMissing = true;
    }
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data.map((row) => ({
    id: row.id,
    surveyId: row.survey_id,
    contributorName: row.contributor_name || 'Participant',
    amount: Number(row.amount) || 0,
    goalId: row.goal_id,
    createdAt: row.created_at ?? new Date().toISOString().slice(0, 10),
  }));
}

export async function fetchSurveyGoalsFromSharedGoals(
  surveyIds: string[]
): Promise<{ surveyId: string; goal: SavingsGoal }[]> {
  if (!supabase || sharedGoalsTableMissing || surveyIds.length === 0) return [];

  const ownerCodes = surveyIds.map((id) => `survey:${id}`);
  const { data, error } = await supabase
    .from('shared_goals')
    .select('*')
    .in('owner_code', ownerCodes);

  if (error) {
    if (isMissingTableError(error)) {
      sharedGoalsTableMissing = true;
    }
    return [];
  }
  if (!Array.isArray(data)) return [];

  return data.map((row) => {
    const oc = String(row.owner_code || '');
    const surveyId = oc.startsWith('survey:') ? oc.slice('survey:'.length) : '';
    return {
      surveyId,
      goal: {
        id: row.id,
        name: row.name,
        targetAmount: Number(row.target_amount) || 0,
        currentAmount: Number(row.current_amount) || 0,
        deadline: row.deadline ?? undefined,
        color: row.color || '#16a34a',
        icon: row.icon || 'PiggyBank',
      },
    };
  });
}

export async function saveSurveyResponseToSharedGoals(
  response: SavingsSurveyResponse,
  currency: CurrencyCode
): Promise<boolean> {
  if (!supabase || sharedGoalsTableMissing) return false;
  const metaPayload = JSON.stringify({
    accepted: Boolean(response.accepted),
    objectiveName: response.objectiveName ?? '',
    qa: response.questionAnswers ?? [],
  });
  const { error } = await supabase.from('shared_goals').upsert(
    {
      id: response.id,
      user_id: null,
      owner_code: `survey_resp:${response.surveyId}`,
      name: response.contributorName || 'Participant',
      current_amount: response.accepted ? 1 : 0,
      target_amount: response.amount || 0,
      deadline: null,
      color: response.accepted ? '#16a34a' : '#dc2626',
      icon: 'ClipboardList',
      currency,
      deposits: [
        {
          date: response.createdAt,
          amount: response.amount || 0,
          source: metaPayload,
        },
      ],
      updated_at: response.createdAt,
    },
    { onConflict: 'id' }
  );
  if (error) {
    if (isMissingTableError(error)) sharedGoalsTableMissing = true;
    return false;
  }
  return true;
}

export async function fetchSurveyResponsesFromSharedGoals(
  surveyIds: string[]
): Promise<SavingsSurveyResponse[]> {
  if (!supabase || sharedGoalsTableMissing || surveyIds.length === 0) return [];
  const ownerCodes = surveyIds.map((id) => `survey_resp:${id}`);
  const { data, error } = await supabase
    .from('shared_goals')
    .select('*')
    .in('owner_code', ownerCodes);
  if (error) {
    if (isMissingTableError(error)) sharedGoalsTableMissing = true;
    return [];
  }
  if (!Array.isArray(data)) return [];

  return data.map((row) => {
    const oc = String(row.owner_code || '');
    const surveyId = oc.startsWith('survey_resp:') ? oc.slice('survey_resp:'.length) : '';
    const firstDep = Array.isArray(row.deposits) ? row.deposits[0] : null;
    let accepted = Number(row.current_amount) > 0;
    let objectiveName = '';
    let questionAnswers: { question: string; answer: 'yes' | 'no' }[] = [];
    if (firstDep?.source) {
      try {
        const parsed = JSON.parse(String(firstDep.source)) as {
          accepted?: boolean;
          objectiveName?: string;
          qa?: { question: string; answer: 'yes' | 'no' }[];
        };
        if (typeof parsed.accepted === 'boolean') accepted = parsed.accepted;
        objectiveName = parsed.objectiveName ?? '';
        if (Array.isArray(parsed.qa)) questionAnswers = parsed.qa;
      } catch {
        // Ignore parse error
      }
    }
    return {
      id: row.id,
      surveyId,
      contributorName: row.name || 'Participant',
      accepted,
      questionAnswers,
      objectiveName: objectiveName || undefined,
      amount: Number(row.target_amount) || 0,
      goalId: '',
      createdAt: String(row.updated_at || new Date().toISOString()),
    };
  });
}

export async function deleteSurveyFromSupabase(
  surveyId: string,
  ownerCode: string,
  userId?: string | null,
  goalId?: string | null
): Promise<void> {
  if (supabase && !sharedGoalsTableMissing && goalId) {
    await supabase.from('shared_goals').delete().eq('id', `survey_for_${goalId}`);
  }
  if (!supabase || sharedSurveysTableMissing) return;
  let query = supabase.from('shared_surveys').delete().eq('id', surveyId);
  if (userId) {
    query = query.eq('user_id', userId);
  } else {
    query = query.eq('owner_code', ownerCode);
  }
  const { error } = await query;
  if (error && isMissingTableError(error)) {
    sharedSurveysTableMissing = true;
  }
}

export type { User };
