import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CurrencyCode, SavingsGoal, Transaction } from '../types/finance';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  : null;

export interface SharedGoalRecord {
  id: string;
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
  currency: CurrencyCode
): Promise<boolean> {
  if (!supabase) return false;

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

  return !error;
}

export async function fetchSharedGoalFromSupabase(
  goalId: string
): Promise<SharedGoalRecord | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('shared_goals')
    .select('*')
    .eq('id', goalId)
    .maybeSingle();

  if (error || !data) return null;
  return data as SharedGoalRecord;
}

export async function deleteGoalFromSupabase(goalId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('shared_goals').delete().eq('id', goalId);
}
