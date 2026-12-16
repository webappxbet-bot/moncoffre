import { useEffect, useState } from 'react';
import { createEmptyInitialState, createInitialDemoState } from '../data/defaults';
import {
  deleteGoalFromSupabase,
  isSupabaseConfigured,
  syncGoalToSupabase,
} from '../lib/supabase';
import type {
  CurrencyCode,
  FinanceState,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import { slugifyGoalName, STORAGE_KEY } from '../utils/share';

function recomputeGoalsFromTransactions(
  goals: SavingsGoal[],
  transactions: Transaction[]
): SavingsGoal[] {
  return goals.map((g) => {
    const sum = transactions
      .filter((t) => t.type === 'savings' && t.goalId === g.id)
      .reduce((acc, t) => acc + t.amount, 0);
    return {
      ...g,
      currentAmount: Math.max(0, sum),
    };
  });
}

function loadState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      if (Array.isArray(parsed.transactions)) {
        const fallback = createEmptyInitialState();
        const goals = Array.isArray(parsed.goals) ? parsed.goals : fallback.goals;
        return {
          transactions: parsed.transactions,
          goals: recomputeGoalsFromTransactions(goals, parsed.transactions),
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : fallback.budgets,
          currency: parsed.currency ?? fallback.currency,
          savingsTargetRate:
            typeof parsed.savingsTargetRate === 'number'
              ? parsed.savingsTargetRate
              : fallback.savingsTargetRate,
          darkMode: Boolean(parsed.darkMode),
        };
      }
    }
  } catch {
    // Fallback to empty state
  }
  return createEmptyInitialState();
}

export function useFinanceStore() {
  const [state, setState] = useState<FinanceState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }

    if (isSupabaseConfigured) {
      state.goals.forEach((goal) => {
        void syncGoalToSupabase(goal, state.transactions, state.currency);
      });
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.darkMode]);

  const addTransaction = (
    tx: Omit<Transaction, 'id'>,
    newGoalNameIfMissing?: string
  ) => {
    const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    setState((prev) => {
      let nextGoals = [...prev.goals];
      let resolvedGoalId = tx.goalId;

      // Ensure every savings operation belongs to a visible cagnotte so totals never diverge
      if (tx.type === 'savings') {
        if (newGoalNameIfMissing && newGoalNameIfMissing.trim()) {
          const cleanName = newGoalNameIfMissing.trim();
          const existing = nextGoals.find(
            (g) => g.name.toLowerCase() === cleanName.toLowerCase()
          );
          if (existing) {
            resolvedGoalId = existing.id;
          } else {
            const newId = slugifyGoalName(
              cleanName,
              nextGoals.map((g) => g.id)
            );
            nextGoals.push({
              id: newId,
              name: cleanName,
              targetAmount: 0,
              currentAmount: 0,
              color: '#0d9488',
              icon: 'PiggyBank',
            });
            resolvedGoalId = newId;
          }
        } else if (!resolvedGoalId || !nextGoals.some((g) => g.id === resolvedGoalId)) {
          if (nextGoals.length > 0) {
            resolvedGoalId = nextGoals[0].id;
          } else {
            const defaultId = slugifyGoalName('Mon épargne', []);
            nextGoals.push({
              id: defaultId,
              name: 'Mon épargne',
              targetAmount: 0,
              currentAmount: 0,
              color: '#0d9488',
              icon: 'PiggyBank',
            });
            resolvedGoalId = defaultId;
          }
        }
      }

      const selectedGoal = nextGoals.find((g) => g.id === resolvedGoalId);
      const newTx: Transaction = {
        ...tx,
        id: txId,
        goalId: tx.type === 'savings' ? resolvedGoalId : undefined,
        title:
          tx.type === 'savings' && selectedGoal && !tx.title
            ? `Épargne — ${selectedGoal.name}`
            : tx.title,
      };

      const nextTransactions = [newTx, ...prev.transactions];
      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(nextGoals, nextTransactions),
      };
    });
  };

  const updateTransaction = (id: string, updates: Omit<Transaction, 'id'>) => {
    setState((prev) => {
      const nextTransactions = prev.transactions.map((t) =>
        t.id === id ? { ...updates, id } : t
      );
      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(prev.goals, nextTransactions),
      };
    });
  };

  const deleteTransaction = (id: string) => {
    setState((prev) => {
      const nextTransactions = prev.transactions.filter((t) => t.id !== id);
      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(prev.goals, nextTransactions),
      };
    });
  };

  const addGoal = (goal: Omit<SavingsGoal, 'id'>, initialSource?: string) => {
    setState((prev) => {
      const id = slugifyGoalName(
        goal.name,
        prev.goals.map((g) => g.id)
      );
      const nextGoals = [...prev.goals, { ...goal, id, currentAmount: 0 }];
      let nextTransactions = prev.transactions;

      if (goal.currentAmount > 0) {
        const initTx: Transaction = {
          id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'savings',
          title: `Épargne initiale — ${goal.name}`,
          amount: goal.currentAmount,
          category: 'projet',
          date: new Date().toISOString().slice(0, 10),
          goalId: id,
          note: initialSource?.trim()
            ? `Provenance : ${initialSource.trim()}`
            : 'Solde initial',
        };
        nextTransactions = [initTx, ...prev.transactions];
      }

      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(nextGoals, nextTransactions),
      };
    });
  };

  const updateGoal = (id: string, updates: Partial<SavingsGoal>) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, ...updates } : g)),
    }));
  };

  const deleteGoal = (id: string) => {
    setState((prev) => {
      const nextGoals = prev.goals.filter((g) => g.id !== id);
      const nextTransactions = prev.transactions.filter(
        (t) => !(t.type === 'savings' && t.goalId === id)
      );
      return {
        ...prev,
        goals: nextGoals,
        transactions: nextTransactions,
      };
    });
    if (isSupabaseConfigured) {
      void deleteGoalFromSupabase(id);
    }
  };

  const contributeToGoal = (
    goalId: string,
    amount: number,
    source?: string
  ) => {
    const goal = state.goals.find((g) => g.id === goalId);
    if (!goal || amount === 0) return;

    // Prevent withdrawing more than what is actually saved in this cagnotte
    const effectiveAmount =
      amount < 0 ? -Math.min(Math.abs(amount), goal.currentAmount) : amount;
    if (effectiveAmount === 0) return;

    addTransaction({
      type: 'savings',
      title:
        effectiveAmount > 0
          ? `Épargne — ${goal.name}`
          : `Retrait — ${goal.name}`,
      amount: effectiveAmount,
      category: 'projet',
      date: new Date().toISOString().slice(0, 10),
      goalId,
      note: source?.trim()
        ? effectiveAmount > 0
          ? `Provenance : ${source.trim()}`
          : `Motif : ${source.trim()}`
        : undefined,
    });
  };

  const setBudgetLimit = (categoryId: string, monthlyLimit: number) => {
    setState((prev) => {
      if (monthlyLimit <= 0) {
        return {
          ...prev,
          budgets: prev.budgets.filter((b) => b.categoryId !== categoryId),
        };
      }
      const exists = prev.budgets.some((b) => b.categoryId === categoryId);
      const nextBudgets = exists
        ? prev.budgets.map((b) =>
            b.categoryId === categoryId ? { ...b, monthlyLimit } : b
          )
        : [...prev.budgets, { categoryId, monthlyLimit }];
      return { ...prev, budgets: nextBudgets };
    });
  };

  const applyAutoBudgets = (newBudgets: { categoryId: string; monthlyLimit: number }[]) => {
    setState((prev) => {
      const merged = [...prev.budgets];
      newBudgets
        .filter((nb) => nb.monthlyLimit > 0)
        .forEach((nb) => {
          const idx = merged.findIndex((b) => b.categoryId === nb.categoryId);
          if (idx >= 0) merged[idx] = nb;
          else merged.push(nb);
        });
      return { ...prev, budgets: merged };
    });
  };

  const setCurrency = (currency: CurrencyCode) => {
    setState((prev) => ({ ...prev, currency }));
  };

  const setSavingsTargetRate = (rate: number) => {
    setState((prev) => ({
      ...prev,
      savingsTargetRate: Math.max(5, Math.min(80, rate)),
    }));
  };

  const toggleDarkMode = () => {
    setState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  };

  const resetDemoData = () => {
    const fresh = createInitialDemoState();
    setState((prev) => ({
      ...fresh,
      goals: recomputeGoalsFromTransactions(fresh.goals, fresh.transactions),
      darkMode: prev.darkMode,
      currency: prev.currency,
    }));
  };

  const clearAllData = () => {
    state.goals.forEach((g) => {
      if (isSupabaseConfigured) void deleteGoalFromSupabase(g.id);
    });
    setState((prev) => ({
      ...prev,
      transactions: [],
      goals: [],
      budgets: [],
    }));
  };

  const exportBackupJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `moncoffre-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importBackupJSON = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString) as Partial<FinanceState>;
      if (!Array.isArray(parsed.transactions)) return false;
      const txs = parsed.transactions ?? [];
      const goals = Array.isArray(parsed.goals) ? parsed.goals : [];
      setState((prev) => ({
        transactions: txs,
        goals: recomputeGoalsFromTransactions(goals, txs),
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : prev.budgets,
        currency: parsed.currency ?? prev.currency,
        savingsTargetRate:
          typeof parsed.savingsTargetRate === 'number'
            ? parsed.savingsTargetRate
            : prev.savingsTargetRate,
        darkMode: prev.darkMode,
      }));
      return true;
    } catch {
      return false;
    }
  };

  return {
    state,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addGoal,
    updateGoal,
    deleteGoal,
    contributeToGoal,
    setBudgetLimit,
    applyAutoBudgets,
    setCurrency,
    setSavingsTargetRate,
    toggleDarkMode,
    resetDemoData,
    clearAllData,
    exportBackupJSON,
    importBackupJSON,
  };
}
