import { useCallback, useEffect, useState } from 'react';
import {
  createEmptyInitialState,
  createInitialDemoState,
  getCategoryMeta,
} from '../data/defaults';
import {
  deleteGoalFromSupabase,
  deleteSurveyFromSupabase,
  fetchSurveyGoalsFromSharedGoals,
  fetchSurveyResponsesFromSharedGoals,
  fetchSurveyResponsesFromSupabase,
  getCloudSyncStatus,
  isSupabaseConfigured,
  pullUserAccountState,
  pullWorkspaceFromSupabase,
  pushUserAccountState,
  pushWorkspaceToSupabase,
  syncGoalToSupabase,
  syncSurveyToSupabase,
  type CloudSyncStatus,
} from '../lib/supabase';
import type {
  CurrencyCode,
  FinanceState,
  SavingsGoal,
  SavingsSurvey,
  SavingsSurveyResponse,
  Transaction,
} from '../types/finance';
import { convertCurrencyAmount, formatMoney } from '../utils/format';
import {
  getOrCreateWorkspaceCode,
  getStorageKeyForUser,
  setWorkspaceCodeStorage,
  slugifyGoalName,
  STORAGE_KEY,
} from '../utils/share';

export interface IncomeSavingsSplit {
  savedAmount: number;
  savingsCategory: string; // 'livret' | 'urgence' | 'projet' | 'placement'
  goalId?: string;
  newGoalName?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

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

export function computeGlobalAvailableBalance(transactions: Transaction[]): number {
  return transactions.reduce((acc, t) => {
    if (t.type === 'income') return acc + t.amount;
    return acc - t.amount;
  }, 0);
}

function resolveOrCreateGoal(
  goals: SavingsGoal[],
  goalId?: string,
  newGoalName?: string,
  fallbackCategory = 'livret'
): { nextGoals: SavingsGoal[]; resolvedGoalId: string; goalName: string } {
  const nextGoals = [...goals];
  const cleanNewName = newGoalName?.trim();

  if (cleanNewName) {
    const existing = nextGoals.find(
      (g) => g.name.toLowerCase() === cleanNewName.toLowerCase()
    );
    if (existing) {
      return { nextGoals, resolvedGoalId: existing.id, goalName: existing.name };
    }
    const catMeta = getCategoryMeta(fallbackCategory);
    const newId = slugifyGoalName(
      cleanNewName,
      nextGoals.map((g) => g.id)
    );
    nextGoals.push({
      id: newId,
      name: cleanNewName,
      targetAmount: 0,
      currentAmount: 0,
      color: catMeta.color || '#16a34a',
      icon: catMeta.icon || 'PiggyBank',
    });
    return { nextGoals, resolvedGoalId: newId, goalName: cleanNewName };
  }

  if (goalId) {
    const found = nextGoals.find((g) => g.id === goalId);
    if (found) {
      return { nextGoals, resolvedGoalId: found.id, goalName: found.name };
    }
  }

  if (nextGoals.length > 0) {
    return {
      nextGoals,
      resolvedGoalId: nextGoals[0].id,
      goalName: nextGoals[0].name,
    };
  }

  const catMeta = getCategoryMeta(fallbackCategory);
  const defaultName = catMeta.type === 'savings' ? catMeta.label : 'Mon épargne';
  const defaultId = slugifyGoalName(defaultName, []);
  nextGoals.push({
    id: defaultId,
    name: defaultName,
    targetAmount: 0,
    currentAmount: 0,
    color: catMeta.color || '#16a34a',
    icon: catMeta.icon || 'PiggyBank',
  });
  return { nextGoals, resolvedGoalId: defaultId, goalName: defaultName };
}

function loadStateFromKey(storageKey: string): FinanceState {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      if (Array.isArray(parsed.transactions)) {
        const fallback = createEmptyInitialState();
        const goals = Array.isArray(parsed.goals) ? parsed.goals : fallback.goals;
        return {
          transactions: parsed.transactions,
          goals: recomputeGoalsFromTransactions(goals, parsed.transactions),
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : fallback.budgets,
          surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [],
          surveyResponses: Array.isArray(parsed.surveyResponses) ? parsed.surveyResponses : [],
          currency: parsed.currency ?? fallback.currency,
          savingsTargetRate:
            typeof parsed.savingsTargetRate === 'number'
              ? parsed.savingsTargetRate
              : fallback.savingsTargetRate,
          darkMode:
            typeof parsed.darkMode === 'boolean' ? parsed.darkMode : true,
        };
      }
    }
  } catch {
    // Fallback to empty state
  }
  return createEmptyInitialState();
}

export function useFinanceStore(userId?: string | null) {
  const activeStorageKey = getStorageKeyForUser(userId);
  const [state, setState] = useState<FinanceState>(() =>
    loadStateFromKey(activeStorageKey)
  );
  const [workspaceCode, setWorkspaceCode] = useState<string>(getOrCreateWorkspaceCode);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() =>
    getCloudSyncStatus(Boolean(userId))
  );
  const [hasGuestDataToImport, setHasGuestDataToImport] = useState(false);

  const syncToCloud = useCallback(
    async (nextState: FinanceState, code: string, uid?: string | null) => {
      if (!isSupabaseConfigured) return;
      const wsOk = uid
        ? await pushUserAccountState(uid, nextState)
        : await pushWorkspaceToSupabase(code, nextState);
      for (const goal of nextState.goals) {
        await syncGoalToSupabase(goal, nextState.transactions, nextState.currency, code, uid);
      }
      for (const srv of nextState.surveys ?? []) {
        await syncSurveyToSupabase(srv, code, uid);
      }
      setCloudStatus(wsOk ? 'synced' : getCloudSyncStatus(Boolean(uid)));
    },
    []
  );

  const commitState = useCallback(
    (updater: (prev: FinanceState) => FinanceState) => {
      setState((prev) => {
        const latestBase = localStorage.getItem(activeStorageKey)
          ? loadStateFromKey(activeStorageKey)
          : prev;
        const next = updater(latestBase);
        try {
          localStorage.setItem(activeStorageKey, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        void syncToCloud(next, workspaceCode, userId);
        return next;
      });
    },
    [activeStorageKey, syncToCloud, workspaceCode, userId]
  );

  useEffect(() => {
    const localForTarget = loadStateFromKey(activeStorageKey);
    setState(localForTarget);
    setCloudStatus(getCloudSyncStatus(Boolean(userId)));

    if (userId) {
      const guestState = loadStateFromKey(STORAGE_KEY);
      const guestNonEmpty =
        guestState.transactions.length > 0 ||
        guestState.goals.length > 0 ||
        guestState.budgets.length > 0;

      if (!isSupabaseConfigured) {
        setHasGuestDataToImport(guestNonEmpty);
        return;
      }

      void pullUserAccountState(userId).then((remote) => {
        if (
          remote &&
          Array.isArray(remote.transactions) &&
          (remote.transactions.length > 0 ||
            (remote.goals?.length ?? 0) > 0 ||
            (remote.surveys?.length ?? 0) > 0)
        ) {
          const remoteGoals = Array.isArray(remote.goals) ? remote.goals : [];
          const remoteGoalIds = new Set(remoteGoals.map((g) => g.id));
          const mergedGoals = [
            ...remoteGoals,
            ...localForTarget.goals.filter((g) => !remoteGoalIds.has(g.id)),
          ];
          const remoteSurveys = Array.isArray(remote.surveys) ? remote.surveys : [];
          const remoteSurveyIds = new Set(remoteSurveys.map((s) => s.id));
          const mergedSurveys = [
            ...remoteSurveys,
            ...(localForTarget.surveys ?? []).filter((s) => !remoteSurveyIds.has(s.id)),
          ];
          const hydrated: FinanceState = {
            ...remote,
            goals: recomputeGoalsFromTransactions(mergedGoals, remote.transactions),
            surveys: mergedSurveys,
          };
          try {
            localStorage.setItem(activeStorageKey, JSON.stringify(hydrated));
          } catch {
            // Ignore
          }
          setState(hydrated);
          setCloudStatus('synced');
          setHasGuestDataToImport(guestNonEmpty);
        } else if (
          localForTarget.transactions.length === 0 &&
          localForTarget.goals.length === 0 &&
          guestNonEmpty
        ) {
          try {
            localStorage.setItem(activeStorageKey, JSON.stringify(guestState));
            localStorage.removeItem(STORAGE_KEY);
          } catch {
            // Ignore
          }
          setState(guestState);
          setHasGuestDataToImport(false);
          void syncToCloud(guestState, workspaceCode, userId);
        } else {
          setCloudStatus(getCloudSyncStatus(true));
          setHasGuestDataToImport(guestNonEmpty);
        }
      });
    } else {
      setHasGuestDataToImport(false);
      if (!isSupabaseConfigured) return;
      const hasLocal = Boolean(localStorage.getItem(STORAGE_KEY));
      if (!hasLocal && localForTarget.transactions.length === 0 && localForTarget.goals.length === 0) {
        void pullWorkspaceFromSupabase(workspaceCode).then((remote) => {
          if (remote && Array.isArray(remote.transactions) && remote.transactions.length > 0) {
            const goals = Array.isArray(remote.goals) ? remote.goals : [];
            const hydrated: FinanceState = {
              ...remote,
              goals: recomputeGoalsFromTransactions(goals, remote.transactions),
            };
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(hydrated));
            } catch {
              // Ignore
            }
            setState(hydrated);
            setCloudStatus('synced');
          } else {
            setCloudStatus(getCloudSyncStatus(false));
          }
        });
      }
    }
  }, [userId, activeStorageKey, workspaceCode, syncToCloud]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === activeStorageKey && e.newValue) {
        setState(loadStateFromKey(activeStorageKey));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [activeStorageKey]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.darkMode]);

  const importGuestDataIntoAccount = () => {
    if (!userId) return;
    const guest = loadStateFromKey(STORAGE_KEY);
    if (guest.transactions.length === 0 && guest.goals.length === 0 && guest.budgets.length === 0) {
      setHasGuestDataToImport(false);
      return;
    }
    commitState((prev) => {
      const existingTxIds = new Set(prev.transactions.map((t) => t.id));
      const existingGoalIds = new Set(prev.goals.map((g) => g.id));
      const mergedGoals = [
        ...prev.goals,
        ...guest.goals.filter((g) => !existingGoalIds.has(g.id)),
      ];
      const mergedTxs = [
        ...prev.transactions,
        ...guest.transactions
          .filter((t) => !existingTxIds.has(t.id))
          .map((t) => ({
            ...t,
            amount:
              guest.currency === prev.currency
                ? t.amount
                : convertCurrencyAmount(t.amount, guest.currency, prev.currency),
          })),
      ];
      return {
        ...prev,
        transactions: mergedTxs,
        goals: recomputeGoalsFromTransactions(mergedGoals, mergedTxs),
      };
    });
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setHasGuestDataToImport(false);
  };

  const restoreWorkspaceByCode = async (inputCode: string): Promise<ActionResult> => {
    const clean = inputCode.trim().toUpperCase();
    if (clean.length < 8) {
      return { ok: false, error: 'Code invalide (minimum 8 caractères).' };
    }
    const remote = await pullWorkspaceFromSupabase(clean);
    setCloudStatus(getCloudSyncStatus(Boolean(userId)));
    if (!remote) {
      if (getCloudSyncStatus(Boolean(userId)) === 'tables_missing') {
        return {
          ok: false,
          error: 'Exécutez d’abord supabase/schema.sql dans votre éditeur SQL Supabase.',
        };
      }
      return { ok: false, error: 'Aucune sauvegarde trouvée pour ce code.' };
    }
    setWorkspaceCodeStorage(clean);
    setWorkspaceCode(clean);
    const goals = Array.isArray(remote.goals) ? remote.goals : [];
    const txs = Array.isArray(remote.transactions) ? remote.transactions : [];
    commitState((prev) => ({
      ...remote,
      transactions: txs,
      goals: recomputeGoalsFromTransactions(goals, txs),
      darkMode: prev.darkMode,
    }));
    setCloudStatus('synced');
    return { ok: true };
  };

  const addTransaction = (
    tx: Omit<Transaction, 'id'>,
    newGoalNameIfMissing?: string,
    incomeSplit?: IncomeSavingsSplit
  ): ActionResult => {
    if (tx.type === 'savings' && tx.amount > 0) {
      const available = computeGlobalAvailableBalance(state.transactions);
      if (tx.amount > available) {
        return {
          ok: false,
          error: `Solde disponible insuffisant (${formatMoney(
            Math.max(0, available),
            state.currency
          )} disponibles). Enregistrez d’abord une entrée !`,
        };
      }
    }

    if (tx.type === 'income' && incomeSplit && incomeSplit.savedAmount > 0) {
      if (incomeSplit.savedAmount > tx.amount) {
        return {
          ok: false,
          error: 'Le montant épargné sur cette entrée ne peut pas dépasser le montant reçu.',
        };
      }
    }

    const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    commitState((prev) => {
      let nextGoals = [...prev.goals];
      let resolvedGoalId = tx.goalId;

      if (tx.type === 'savings') {
        const res = resolveOrCreateGoal(
          nextGoals,
          tx.goalId,
          newGoalNameIfMissing,
          tx.category
        );
        nextGoals = res.nextGoals;
        resolvedGoalId = res.resolvedGoalId;
      }

      const selectedGoal = nextGoals.find((g) => g.id === resolvedGoalId);
      const mainTx: Transaction = {
        ...tx,
        id: txId,
        goalId: tx.type === 'savings' ? resolvedGoalId : undefined,
        title:
          tx.type === 'savings' && selectedGoal && !tx.title
            ? `Épargne — ${selectedGoal.name}`
            : tx.title,
      };

      const addedList: Transaction[] = [mainTx];

      // Automatic savings split right when declaring an income!
      if (tx.type === 'income' && incomeSplit && incomeSplit.savedAmount > 0) {
        const res = resolveOrCreateGoal(
          nextGoals,
          incomeSplit.goalId,
          incomeSplit.newGoalName,
          incomeSplit.savingsCategory || 'livret'
        );
        nextGoals = res.nextGoals;
        const childSavingsTx: Transaction = {
          id: `${txId}-sav`,
          type: 'savings',
          title: `Épargne (${res.goalName}) sur ${mainTx.title}`,
          amount: incomeSplit.savedAmount,
          category: incomeSplit.savingsCategory || 'livret',
          date: mainTx.date,
          goalId: res.resolvedGoalId,
          parentIncomeId: txId,
          note: `Prélevé sur : ${mainTx.title}`,
        };
        addedList.unshift(childSavingsTx);
      }

      const nextTransactions = [...addedList, ...prev.transactions];
      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(nextGoals, nextTransactions),
      };
    });

    return { ok: true };
  };

  const updateTransaction = (
    id: string,
    updates: Omit<Transaction, 'id'>,
    newGoalNameIfMissing?: string,
    incomeSplit?: IncomeSavingsSplit
  ): ActionResult => {
    const others = state.transactions.filter(
      (t) => t.id !== id && t.parentIncomeId !== id
    );

    if (updates.type === 'savings' && updates.amount > 0) {
      const availableWithoutThis = computeGlobalAvailableBalance(others);
      if (updates.amount > availableWithoutThis) {
        return {
          ok: false,
          error: `Solde disponible insuffisant (${formatMoney(
            Math.max(0, availableWithoutThis),
            state.currency
          )} disponibles).`,
        };
      }
    }

    if (updates.type === 'savings' && updates.amount < 0 && updates.goalId) {
      const goalSavedWithoutThis = others
        .filter((t) => t.type === 'savings' && t.goalId === updates.goalId)
        .reduce((s, t) => s + t.amount, 0);
      if (Math.abs(updates.amount) > goalSavedWithoutThis) {
        return {
          ok: false,
          error: `Ce retrait dépasse le montant présent dans cette épargne (${formatMoney(
            Math.max(0, goalSavedWithoutThis),
            state.currency
          )}).`,
        };
      }
    }

    if (updates.type === 'income' && incomeSplit && incomeSplit.savedAmount > updates.amount) {
      return {
        ok: false,
        error: 'Le montant épargné sur cette entrée ne peut pas dépasser le montant reçu.',
      };
    }

    commitState((prev) => {
      let nextGoals = [...prev.goals];
      let resolvedGoalId = updates.goalId;

      if (updates.type === 'savings') {
        const res = resolveOrCreateGoal(
          nextGoals,
          updates.goalId,
          newGoalNameIfMissing,
          updates.category
        );
        nextGoals = res.nextGoals;
        resolvedGoalId = res.resolvedGoalId;
      }

      const updatedMain: Transaction = {
        ...updates,
        id,
        goalId: updates.type === 'savings' ? resolvedGoalId : undefined,
      };

      // Filter out any old child savings split belonging to this income
      let nextTransactions = prev.transactions
        .filter((t) => t.parentIncomeId !== id)
        .map((t) => (t.id === id ? updatedMain : t));

      if (updates.type === 'income' && incomeSplit && incomeSplit.savedAmount > 0) {
        const existingChild = prev.transactions.find((t) => t.parentIncomeId === id);
        const res = resolveOrCreateGoal(
          nextGoals,
          incomeSplit.goalId,
          incomeSplit.newGoalName,
          incomeSplit.savingsCategory || 'livret'
        );
        nextGoals = res.nextGoals;

        const childSavingsTx: Transaction = {
          id: existingChild?.id ?? `${id}-sav`,
          type: 'savings',
          title: `Épargne (${res.goalName}) sur ${updatedMain.title}`,
          amount: incomeSplit.savedAmount,
          category: incomeSplit.savingsCategory || 'livret',
          date: updatedMain.date,
          goalId: res.resolvedGoalId,
          parentIncomeId: id,
          note: `Prélevé sur : ${updatedMain.title}`,
        };

        const mainIdx = nextTransactions.findIndex((t) => t.id === id);
        if (mainIdx >= 0) {
          nextTransactions.splice(mainIdx, 0, childSavingsTx);
        } else {
          nextTransactions = [childSavingsTx, ...nextTransactions];
        }
      }

      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(nextGoals, nextTransactions),
      };
    });

    return { ok: true };
  };

  const deleteTransaction = (id: string) => {
    commitState((prev) => {
      const nextTransactions = prev.transactions.filter(
        (t) => t.id !== id && t.parentIncomeId !== id
      );
      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(prev.goals, nextTransactions),
      };
    });
  };

  const addGoal = (goal: Omit<SavingsGoal, 'id'>, initialSource?: string): ActionResult => {
    commitState((prev) => {
      const id = slugifyGoalName(
        goal.name,
        prev.goals.map((g) => g.id)
      );
      const nextGoals = [...prev.goals, { ...goal, id, currentAmount: 0 }];
      let nextTransactions = [...prev.transactions];

      if (goal.currentAmount > 0) {
        const today = new Date().toISOString().slice(0, 10);
        const available = computeGlobalAvailableBalance(prev.transactions);
        if (goal.currentAmount > available) {
          const shortfall = goal.currentAmount - Math.max(0, available);
          nextTransactions = [
            {
              id: `tx-${Date.now()}-cap`,
              type: 'income',
              title: `Capital initial (${goal.name})`,
              amount: shortfall,
              category: 'autres_entrees',
              date: today,
              note: initialSource?.trim() || 'Épargne déjà détenue',
            },
            ...nextTransactions,
          ];
        }

        const initTx: Transaction = {
          id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'savings',
          title: `Épargne initiale — ${goal.name}`,
          amount: goal.currentAmount,
          category: 'projet',
          date: today,
          goalId: id,
          note: initialSource?.trim()
            ? `Provenance : ${initialSource.trim()}`
            : 'Solde initial',
        };
        nextTransactions = [initTx, ...nextTransactions];
      }

      return {
        ...prev,
        transactions: nextTransactions,
        goals: recomputeGoalsFromTransactions(nextGoals, nextTransactions),
      };
    });

    return { ok: true };
  };

  const updateGoal = (id: string, updates: Partial<SavingsGoal>) => {
    commitState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, ...updates } : g)),
    }));
  };

  const deleteGoal = (id: string) => {
    commitState((prev) => {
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
      void deleteGoalFromSupabase(id, workspaceCode, userId);
    }
  };

  const contributeToGoal = (
    goalId: string,
    amount: number,
    source?: string
  ): ActionResult => {
    const goal = state.goals.find((g) => g.id === goalId);
    if (!goal || amount === 0) return { ok: false };

    if (amount > 0) {
      return addTransaction({
        type: 'savings',
        title: `Épargne — ${goal.name}`,
        amount,
        category: 'projet',
        date: new Date().toISOString().slice(0, 10),
        goalId,
        note: source?.trim() ? `Provenance : ${source.trim()}` : undefined,
      });
    }

    if (goal.currentAmount <= 0) {
      return { ok: false, error: 'Cette épargne est déjà à 0.' };
    }
    const effectiveWithdrawal = -Math.min(Math.abs(amount), goal.currentAmount);
    return addTransaction({
      type: 'savings',
      title: `Retrait — ${goal.name}`,
      amount: effectiveWithdrawal,
      category: 'projet',
      date: new Date().toISOString().slice(0, 10),
      goalId,
      note: source?.trim() ? `Motif : ${source.trim()}` : undefined,
    });
  };

  const setBudgetLimit = (categoryId: string, monthlyLimit: number) => {
    commitState((prev) => {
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
    commitState((prev) => {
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

  const setCurrency = (nextCurrency: CurrencyCode) => {
    commitState((prev) => {
      if (prev.currency === nextCurrency) return prev;
      const from = prev.currency;
      const convertedTransactions = prev.transactions.map((t) => ({
        ...t,
        amount:
          t.amount < 0
            ? -convertCurrencyAmount(Math.abs(t.amount), from, nextCurrency)
            : convertCurrencyAmount(t.amount, from, nextCurrency),
      }));
      const convertedGoals = prev.goals.map((g) => ({
        ...g,
        targetAmount: convertCurrencyAmount(g.targetAmount, from, nextCurrency),
        currentAmount: convertCurrencyAmount(g.currentAmount, from, nextCurrency),
      }));
      const convertedBudgets = prev.budgets.map((b) => ({
        ...b,
        monthlyLimit: convertCurrencyAmount(b.monthlyLimit, from, nextCurrency),
      }));
      return {
        ...prev,
        currency: nextCurrency,
        transactions: convertedTransactions,
        goals: recomputeGoalsFromTransactions(convertedGoals, convertedTransactions),
        budgets: convertedBudgets,
      };
    });
  };

  const setSavingsTargetRate = (rate: number) => {
    commitState((prev) => ({
      ...prev,
      savingsTargetRate: Math.max(5, Math.min(80, rate)),
    }));
  };

  const toggleDarkMode = () => {
    commitState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  };

  const resetDemoData = () => {
    const fresh = createInitialDemoState();
    commitState((prev) => {
      const targetCurrency = prev.currency;
      const convertedTxs = fresh.transactions.map((t) => ({
        ...t,
        amount: convertCurrencyAmount(t.amount, 'XOF', targetCurrency),
      }));
      const convertedGoals = fresh.goals.map((g) => ({
        ...g,
        targetAmount: convertCurrencyAmount(g.targetAmount, 'XOF', targetCurrency),
        currentAmount: convertCurrencyAmount(g.currentAmount, 'XOF', targetCurrency),
      }));
      const convertedBudgets = fresh.budgets.map((b) => ({
        ...b,
        monthlyLimit: convertCurrencyAmount(b.monthlyLimit, 'XOF', targetCurrency),
      }));
      return {
        ...fresh,
        currency: targetCurrency,
        transactions: convertedTxs,
        goals: recomputeGoalsFromTransactions(convertedGoals, convertedTxs),
        budgets: convertedBudgets,
        darkMode: prev.darkMode,
      };
    });
  };

  const clearAllData = () => {
    state.goals.forEach((g) => {
      if (isSupabaseConfigured) void deleteGoalFromSupabase(g.id, workspaceCode, userId);
    });
    (state.surveys ?? []).forEach((s) => {
      if (isSupabaseConfigured) void deleteSurveyFromSupabase(s.id, workspaceCode, userId);
    });
    commitState((prev) => ({
      ...prev,
      transactions: [],
      goals: [],
      budgets: [],
      surveys: [],
      surveyResponses: [],
    }));
  };

  const addSurvey = (input: {
    goalId?: string;
    goalName?: string;
    title: string;
    description?: string;
    questions?: string[];
    amountPrompt?: string;
    suggestedAmounts: number[];
    validated?: boolean;
  }): ActionResult => {
    const cleanTitle = input.title.trim();
    if (!cleanTitle) {
      return { ok: false, error: 'Le titre du sondage est requis.' };
    }
    const cleanQuestions = (input.questions ?? [])
      .map((q) => q.trim())
      .filter(Boolean);
    const existingIds = (state.surveys ?? []).map((s) => s.id);
    const id = slugifyGoalName(cleanTitle, existingIds);
    const survey: SavingsSurvey = {
      id,
      goalId: input.goalId || undefined,
      goalName: input.goalName?.trim() || undefined,
      title: cleanTitle,
      description: input.description?.trim() || undefined,
      questions: cleanQuestions.length > 0 ? cleanQuestions : ['Souhaitez-vous participer à cette épargne ?'],
      amountPrompt: input.amountPrompt?.trim() || 'Combien ?',
      suggestedAmounts: input.suggestedAmounts.filter((n) => n > 0).slice(0, 5),
      currency: state.currency,
      validated: Boolean(input.validated),
      hidden: false,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    commitState((prev) => ({
      ...prev,
      surveys: [survey, ...(prev.surveys ?? [])],
    }));
    if (isSupabaseConfigured) {
      void syncSurveyToSupabase(survey, workspaceCode, userId);
    }
    return { ok: true };
  };

  const toggleSurveyValidated = (id: string) => {
    let updated: SavingsSurvey | undefined;
    commitState((prev) => ({
      ...prev,
      surveys: (prev.surveys ?? []).map((s) => {
        if (s.id !== id) return s;
        updated = { ...s, validated: !s.validated };
        return updated;
      }),
    }));
    if (isSupabaseConfigured && updated) {
      void syncSurveyToSupabase(updated, workspaceCode, userId);
    }
  };

  const toggleSurveyHidden = (id: string) => {
    let updated: SavingsSurvey | undefined;
    commitState((prev) => ({
      ...prev,
      surveys: (prev.surveys ?? []).map((s) => {
        if (s.id !== id) return s;
        updated = { ...s, hidden: !s.hidden };
        return updated;
      }),
    }));
    if (isSupabaseConfigured && updated) {
      void syncSurveyToSupabase(updated, workspaceCode, userId);
    }
  };

  const linkSurveyToGoal = (surveyId: string, goalId: string) => {
    const goal = state.goals.find((g) => g.id === goalId);
    let updated: SavingsSurvey | undefined;
    commitState((prev) => ({
      ...prev,
      surveys: (prev.surveys ?? []).map((s) => {
        if (s.id !== surveyId) return s;
        updated = {
          ...s,
          goalId: goal?.id || undefined,
          goalName: goal?.name || undefined,
        };
        return updated;
      }),
    }));
    if (isSupabaseConfigured && updated) {
      void syncSurveyToSupabase(updated, workspaceCode, userId);
    }
  };

  const deleteSurvey = (id: string) => {
    const target = (state.surveys ?? []).find((s) => s.id === id);
    commitState((prev) => ({
      ...prev,
      surveys: (prev.surveys ?? []).filter((s) => s.id !== id),
    }));
    if (isSupabaseConfigured) {
      void deleteSurveyFromSupabase(id, workspaceCode, userId, target?.goalId);
    }
  };

  // Sync any remote survey responses & shared_goals into new savings sub-goals
  useEffect(() => {
    const surveyList = state.surveys ?? [];
    if (!isSupabaseConfigured || surveyList.length === 0) return;

    let cancelled = false;
    const syncResponses = async () => {
      // Ensure all linked surveys (including older ones) are mirrored to shared_goals
      for (const srv of surveyList) {
        if (srv.goalId) {
          void syncSurveyToSupabase(srv, workspaceCode, userId);
        }
      }
      const surveyIds = surveyList.map((s) => s.id);
      const [responses, sharedRespGoals, sharedSurveyGoals] = await Promise.all([
        fetchSurveyResponsesFromSupabase(surveyIds),
        fetchSurveyResponsesFromSharedGoals(surveyIds),
        fetchSurveyGoalsFromSharedGoals(surveyIds),
      ]);
      if (
        cancelled ||
        (responses.length === 0 &&
          sharedRespGoals.length === 0 &&
          sharedSurveyGoals.length === 0)
      ) {
        return;
      }

      commitState((prev) => {
        const existingGoalIds = new Set(prev.goals.map((g) => g.id));
        const existingRespIds = new Set((prev.surveyResponses ?? []).map((r) => r.id));
        const newGoals: SavingsGoal[] = [];
        const newResponses: SavingsSurveyResponse[] = [];

        for (const r of sharedRespGoals) {
          if (!existingRespIds.has(r.id)) {
            existingRespIds.add(r.id);
            newResponses.push(r);
          }
        }

        for (const item of sharedSurveyGoals) {
          if (existingGoalIds.has(item.goal.id)) continue;
          const survey = (prev.surveys ?? []).find((s) => s.id === item.surveyId);
          if (!survey || !survey.validated) continue;
          existingGoalIds.add(item.goal.id);
          newGoals.push({
            ...item.goal,
            parentGoalId: survey.goalId,
          });
        }

        for (const resp of responses) {
          if (resp.amount <= 0 || existingGoalIds.has(resp.goalId)) continue;
          const survey = (prev.surveys ?? []).find((s) => s.id === resp.surveyId);
          if (!survey || !survey.validated) continue;

          const goalName = resp.contributorName.trim() || survey.title;
          existingGoalIds.add(resp.goalId);
          newGoals.push({
            id: resp.goalId,
            parentGoalId: survey.goalId,
            name: goalName,
            targetAmount: resp.amount,
            currentAmount: 0,
            color: '#16a34a',
            icon: 'PiggyBank',
          });
        }

        if (newGoals.length === 0 && newResponses.length === 0) return prev;
        return {
          ...prev,
          goals: [...prev.goals, ...newGoals],
          surveyResponses: [...newResponses, ...(prev.surveyResponses ?? [])],
        };
      });
    };

    void syncResponses();
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        setState(loadStateFromKey(activeStorageKey));
        void syncResponses();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [state.surveys, commitState, activeStorageKey, workspaceCode, userId]);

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
      commitState((prev) => ({
        transactions: txs,
        goals: recomputeGoalsFromTransactions(goals, txs),
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : prev.budgets,
        surveys: Array.isArray(parsed.surveys) ? parsed.surveys : (prev.surveys ?? []),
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
    workspaceCode,
    cloudStatus,
    hasGuestDataToImport,
    importGuestDataIntoAccount,
    restoreWorkspaceByCode,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addGoal,
    updateGoal,
    deleteGoal,
    contributeToGoal,
    addSurvey,
    toggleSurveyValidated,
    toggleSurveyHidden,
    linkSurveyToGoal,
    deleteSurvey,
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
