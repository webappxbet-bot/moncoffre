import type {
  CurrencyCode,
  FinanceState,
  SavingsGoal,
  SavingsSurvey,
  SavingsSurveyResponse,
  Transaction,
} from '../types/finance';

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

export const STORAGE_KEY = 'moncoffre_state_v3';
export const WORKSPACE_CODE_KEY = 'moncoffre_workspace_code_v1';

export function getStorageKeyForUser(userId?: string | null): string {
  return userId ? `moncoffre_user_${userId}` : STORAGE_KEY;
}

function randomToken(length = 5): string {
  const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function getOrCreateWorkspaceCode(): string {
  try {
    const existing = localStorage.getItem(WORKSPACE_CODE_KEY);
    if (existing && existing.trim().length >= 8) return existing.trim();
    const code = `MC-${randomToken(4).toUpperCase()}-${randomToken(4).toUpperCase()}`;
    localStorage.setItem(WORKSPACE_CODE_KEY, code);
    return code;
  } catch {
    return `MC-${randomToken(4).toUpperCase()}-${randomToken(4).toUpperCase()}`;
  }
}

export function setWorkspaceCodeStorage(newCode: string): string {
  const clean = newCode.trim().toUpperCase();
  try {
    localStorage.setItem(WORKSPACE_CODE_KEY, clean);
  } catch {
    // Ignore storage error
  }
  return clean;
}

/**
 * Generates a readable yet unguessable ID (e.g., "voyage-k8p2m")
 * to prevent URL guessing and cross-user collisions on Supabase.
 */
export function slugifyGoalName(name: string, existingIds: string[] = []): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 22) || 'epargne';

  let candidate = `${base}-${randomToken(5)}`;
  while (existingIds.includes(candidate)) {
    candidate = `${base}-${randomToken(5)}`;
  }
  return candidate;
}

export function buildSharedGoalUrl(
  goal: SavingsGoal,
  currency: CurrencyCode = 'XOF',
  activeSurvey?: SavingsSurvey | null
): string {
  const origin = window.location.origin;
  const payload = toBase64Url(
    JSON.stringify({
      n: goal.name,
      a: goal.currentAmount,
      t: goal.targetAmount,
      dl: goal.deadline ?? '',
      co: goal.color,
      i: goal.icon,
      c: currency,
      sv:
        activeSurvey && activeSurvey.validated && !activeSurvey.hidden
          ? {
              id: activeSurvey.id,
              t: activeSurvey.title,
              d: activeSurvey.description ?? '',
              q: activeSurvey.questions ?? [],
              ap: activeSurvey.amountPrompt ?? 'Combien ?',
              s: activeSurvey.suggestedAmounts,
            }
          : undefined,
    })
  );
  return `${origin}/e/${encodeURIComponent(goal.id)}?d=${payload}`;
}

export function getSharedGoalFallbackFromUrl(goalId: string): {
  payload: SharedGoalPayload;
  embeddedSurvey?: SavingsSurvey;
} | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('d');
    if (!raw) return null;
    const parsed = JSON.parse(fromBase64Url(raw)) as {
      n?: string;
      a?: number;
      t?: number;
      dl?: string;
      co?: string;
      i?: string;
      c?: CurrencyCode;
      sv?: {
        id: string;
        t: string;
        d?: string;
        q?: string[];
        ap?: string;
        s?: number[];
      };
    };
    if (!parsed.n) return null;
    const payload: SharedGoalPayload = {
      id: goalId,
      name: parsed.n,
      currentAmount: Number(parsed.a) || 0,
      targetAmount: Number(parsed.t) || 0,
      deadline: parsed.dl || undefined,
      color: parsed.co || '#15803d',
      icon: parsed.i || 'PiggyBank',
      currency: parsed.c ?? 'XOF',
      deposits: [],
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    const embeddedSurvey: SavingsSurvey | undefined = parsed.sv
      ? {
          id: parsed.sv.id,
          goalId,
          goalName: parsed.n,
          title: parsed.sv.t,
          description: parsed.sv.d || undefined,
          questions: Array.isArray(parsed.sv.q) ? parsed.sv.q : [],
          amountPrompt: parsed.sv.ap || 'Combien ?',
          suggestedAmounts: Array.isArray(parsed.sv.s) ? parsed.sv.s : [],
          currency: parsed.c ?? 'XOF',
          validated: true,
          hidden: false,
          createdAt: new Date().toISOString().slice(0, 10),
        }
      : undefined;
    return { payload, embeddedSurvey };
  } catch {
    return null;
  }
}

export function readActiveSurveyForGoalFromLocalStorage(goalId: string): SavingsSurvey | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || (k !== STORAGE_KEY && !k.startsWith('moncoffre_user_'))) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const state = JSON.parse(raw) as Partial<FinanceState>;
      const found = state.surveys?.find(
        (s) => s.goalId === goalId && s.validated && !s.hidden
      );
      if (found) return found;
    }
    return null;
  } catch {
    return null;
  }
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
    const keysToCheck: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k === STORAGE_KEY || k.startsWith('moncoffre_user_'))) {
        keysToCheck.push(k);
      }
    }

    for (const key of keysToCheck) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const state = JSON.parse(raw) as Partial<FinanceState>;
      const goal = state.goals?.find((g) => g.id === goalId);
      if (!goal) continue;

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
    }
    return null;
  } catch {
    return null;
  }
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function buildSharedSurveyUrl(survey: SavingsSurvey): string {
  const origin = window.location.origin;
  const payload = toBase64Url(
    JSON.stringify({
      t: survey.title,
      d: survey.description ?? '',
      g: survey.goalId ?? '',
      gn: survey.goalName ?? '',
      q: survey.questions ?? [],
      ap: survey.amountPrompt ?? 'Combien ?',
      s: survey.suggestedAmounts,
      c: survey.currency,
      v: survey.validated ? 1 : 0,
      h: survey.hidden ? 1 : 0,
    })
  );
  return `${origin}/s/${encodeURIComponent(survey.id)}?d=${payload}`;
}

export function getSharedSurveyFromUrl(): {
  surveyId: string;
  fallbackMeta?: Partial<SavingsSurvey>;
} | null {
  try {
    const pathMatch = window.location.pathname.match(/^\/s\/([^/?#]+)/);
    const params = new URLSearchParams(window.location.search);
    const surveyId = pathMatch?.[1]
      ? decodeURIComponent(pathMatch[1])
      : params.get('sondageId');
    if (!surveyId) return null;

    let fallbackMeta: Partial<SavingsSurvey> | undefined;
    const rawData = params.get('d');
    if (rawData) {
      try {
        const parsed = JSON.parse(fromBase64Url(rawData)) as {
          t?: string;
          d?: string;
          g?: string;
          gn?: string;
          q?: string[];
          ap?: string;
          s?: number[];
          c?: CurrencyCode;
          v?: number;
          h?: number;
        };
        fallbackMeta = {
          id: surveyId,
          title: parsed.t,
          description: parsed.d || undefined,
          goalId: parsed.g || undefined,
          goalName: parsed.gn || undefined,
          questions: Array.isArray(parsed.q) ? parsed.q : [],
          amountPrompt: parsed.ap || 'Combien ?',
          suggestedAmounts: Array.isArray(parsed.s) ? parsed.s : [],
          currency: parsed.c ?? 'XOF',
          validated: parsed.v === 1,
          hidden: parsed.h === 1,
        };
      } catch {
        // Ignore malformed fallback payload
      }
    }
    return { surveyId, fallbackMeta };
  } catch {
    return null;
  }
}

export function readSurveyFromLocalStorage(surveyId: string): SavingsSurvey | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || (k !== STORAGE_KEY && !k.startsWith('moncoffre_user_'))) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const state = JSON.parse(raw) as Partial<FinanceState>;
      const found = state.surveys?.find((s) => s.id === surveyId);
      if (found) return found;
    }
    return null;
  } catch {
    return null;
  }
}

export function createGoalFromSurveyInLocalStorage(
  surveyId: string,
  objectiveName: string,
  contributorName: string,
  targetAmount: number,
  parentGoalId?: string
): SavingsGoal | null {
  try {
    const cleanContributor = contributorName.trim();
    const goalName = cleanContributor
      ? `${objectiveName} — ${cleanContributor}`
      : objectiveName;

    let targetKey: string | null = null;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || (k !== STORAGE_KEY && !k.startsWith('moncoffre_user_'))) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const state = JSON.parse(raw) as Partial<FinanceState>;
      if (
        state.surveys?.some((s) => s.id === surveyId) ||
        (parentGoalId && state.goals?.some((g) => g.id === parentGoalId))
      ) {
        targetKey = k;
        break;
      }
    }
    if (!targetKey) {
      targetKey = localStorage.getItem(STORAGE_KEY) ? STORAGE_KEY : null;
    }

    const existingState: FinanceState = targetKey
      ? (JSON.parse(localStorage.getItem(targetKey)!) as FinanceState)
      : {
          transactions: [],
          goals: [],
          budgets: [],
          surveys: [],
          currency: 'XOF',
          savingsTargetRate: 20,
          darkMode: false,
        };

    const goalId = slugifyGoalName(
      goalName,
      (existingState.goals ?? []).map((g) => g.id)
    );
    const resultGoal: SavingsGoal = {
      id: goalId,
      parentGoalId: parentGoalId || undefined,
      name: goalName,
      targetAmount,
      currentAmount: 0,
      color: '#16a34a',
      icon: 'PiggyBank',
    };

    if (targetKey) {
      const nextState: FinanceState = {
        ...existingState,
        goals: [...(existingState.goals ?? []), resultGoal],
      };
      localStorage.setItem(targetKey, JSON.stringify(nextState));
    }

    return resultGoal;
  } catch {
    return null;
  }
}

export function saveSurveyResponseInLocalStorage(response: SavingsSurveyResponse): void {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || (k !== STORAGE_KEY && !k.startsWith('moncoffre_user_'))) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const state = JSON.parse(raw) as FinanceState;
      if (state.surveys?.some((s) => s.id === response.surveyId)) {
        const existing = state.surveyResponses ?? [];
        if (existing.some((r) => r.id === response.id)) return;
        localStorage.setItem(
          k,
          JSON.stringify({
            ...state,
            surveyResponses: [response, ...existing],
          })
        );
        return;
      }
    }
  } catch {
    // Ignore storage error
  }
}
