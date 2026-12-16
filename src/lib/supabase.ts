import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { CurrencyCode, FinanceState, SavingsGoal, Transaction } from '../types/finance';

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

export type { User };
