import type { CurrencyCode, FinanceState, SavingsGoal, Transaction } from '../types/finance';

export interface SharedGoalPayload {
  id: string;
  name: string;
  currentAmount: number;
  targetAmount: number;
  deadline?: string;
  color: string;
  icon: string;
  currency: CurrencyCode;
  deposits: {
    date: string;
    amount: number;
    source: string;
  }[];
  updatedAt: string;
}

export const STORAGE_KEY = 'moncoffre_state_v2';

export function slugifyGoalName(name: string, existingIds: string[] = []): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'epargne';

  if (!existingIds.includes(base)) return base;
  let i = 2;
  while (existingIds.includes(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

export function buildSharedGoalUrl(goal: SavingsGoal): string {
  const origin = window.location.origin;
  return `${origin}/e/${encodeURIComponent(goal.id)}`;
}

export function getSharedGoalIdFromUrl(): string | null {
  try {
    const pathMatch = window.location.pathname.match(/^\/e\/([^/?#]+)/);
    if (pathMatch?.[1]) {
      return decodeURIComponent(pathMatch[1]);
    }
    const params = new URLSearchParams(window.location.search);
    return params.get('epargneId');
  } catch {
    return null;
  }
}

export function readLiveGoalFromLocalStorage(goalId: string): SharedGoalPayload | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as Partial<FinanceState>;
    const goal = state.goals?.find((g) => g.id === goalId);
    if (!goal) return null;

    const deposits = (state.transactions ?? [])
      .filter((t: Transaction) => t.type === 'savings' && t.goalId === goal.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 50)
      .map((t) => ({
        date: t.date,
        amount: t.amount,
        source: t.note || t.title,
      }));

    return {
      id: goal.id,
      name: goal.name,
      currentAmount: goal.currentAmount,
      targetAmount: goal.targetAmount,
      deadline: goal.deadline,
      color: goal.color,
      icon: goal.icon,
      currency: state.currency ?? 'XOF',
      deposits,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
  } catch {
    return null;
  }
}
