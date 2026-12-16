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

function loadState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      if (Array.isArray(parsed.transactions)) {
        const fallback = createEmptyInitialState();
        return {
          transactions: parsed.transactions,
          goals: Array.isArray(parsed.goals) ? parsed.goals : fallback.goals,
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
    // Fallback to empty state if storage is unreadable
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

  const addTransaction = (tx: Omit<Transaction, 'id'>) => {
    const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newTx: Transaction = { ...tx, id };

    setState((prev) => {
      const updatedGoals =
        newTx.type === 'savings' && newTx.goalId
          ? prev.goals.map((g) =>
              g.id === newTx.goalId
                ? { ...g, currentAmount: Math.max(0, g.currentAmount + newTx.amount) }
                : g
            )
          : prev.goals;

      return {
        ...prev,
        transactions: [newTx, ...prev.transactions],
        goals: updatedGoals,
      };
    });
  };

  const updateTransaction = (id: string, updates: Omit<Transaction, 'id'>) => {
    setState((prev) => {
      const oldTx = prev.transactions.find((t) => t.id === id);
      let updatedGoals = prev.goals;

      if (oldTx && oldTx.type === 'savings' && oldTx.goalId) {
        updatedGoals = updatedGoals.map((g) =>
          g.id === oldTx.goalId
            ? { ...g, currentAmount: Math.max(0, g.currentAmount - oldTx.amount) }
            : g
        );
      }

      if (updates.type === 'savings' && updates.goalId) {
        updatedGoals = updatedGoals.map((g) =>
          g.id === updates.goalId
            ? { ...g, currentAmount: Math.max(0, g.currentAmount + updates.amount) }
            : g
        );
      }

      return {
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === id ? { ...updates, id } : t)),
        goals: updatedGoals,
      };
    });
  };

  const deleteTransaction = (id: string) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === id);
      const updatedGoals =
        target && target.type === 'savings' && target.goalId
          ? prev.goals.map((g) =>
              g.id === target.goalId
                ? { ...g, currentAmount: Math.max(0, g.currentAmount - target.amount) }
                : g
            )
          : prev.goals;

      return {
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
        goals: updatedGoals,
      };
    });
  };

  const addGoal = (goal: Omit<SavingsGoal, 'id'>) => {
    setState((prev) => {
      const id = slugifyGoalName(
        goal.name,
        prev.goals.map((g) => g.id)
      );
      return {
        ...prev,
        goals: [...prev.goals, { ...goal, id }],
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
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
    if (isSupabaseConfigured) {
      void deleteGoalFromSupabase(id);
    }
  };

  const contributeToGoal = (
    goalId: string,
    amount: number,
    logTransaction: boolean,
    source?: string
  ) => {
    const goal = state.goals.find((g) => g.id === goalId);
    if (!goal || amount === 0) return;

    if (logTransaction && amount > 0) {
      addTransaction({
        type: 'savings',
        title: `Épargne — ${goal.name}`,
        amount,
        category: 'projet',
        date: new Date().toISOString().slice(0, 10),
        goalId,
        note: source?.trim() ? `Provenance : ${source.trim()}` : undefined,
      });
    } else {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? { ...g, currentAmount: Math.max(0, g.currentAmount + amount) }
            : g
        ),
      }));
    }
  };

  const setBudgetLimit = (categoryId: string, monthlyLimit: number) => {
    setState((prev) => {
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
      newBudgets.forEach((nb) => {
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
    setState((prev) => ({ ...fresh, darkMode: prev.darkMode, currency: prev.currency }));
  };

  const clearAllData = () => {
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
    link.download = `clairbudget-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importBackupJSON = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString) as Partial<FinanceState>;
      if (!Array.isArray(parsed.transactions)) return false;
      setState((prev) => ({
        transactions: parsed.transactions ?? [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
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
