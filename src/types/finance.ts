export type TransactionType = 'income' | 'expense' | 'savings';

export type CurrencyCode = 'XOF' | 'XAF' | 'EUR' | 'USD' | 'CHF' | 'CAD' | 'MAD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  locale: string;
  decimals: number;
  rateFromEUR: number; // 1 EUR = rateFromEUR units of this currency
}

export interface CategoryMeta {
  id: string;
  label: string;
  type: TransactionType;
  color: string;
  icon: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
  note?: string;
  goalId?: string; // Link to a savings goal when type === 'savings'
  parentIncomeId?: string; // Links an auto-saved portion back to its parent income transaction
}

export interface SavingsGoal {
  id: string;
  parentGoalId?: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string; // YYYY-MM-DD
  color: string;
  icon: string;
}

export interface CategoryBudget {
  categoryId: string;
  monthlyLimit: number;
}

export interface SavingsSurvey {
  id: string;
  goalId?: string;
  goalName?: string;
  title: string;
  description?: string;
  questions?: string[];
  amountPrompt?: string;
  suggestedAmounts: number[];
  currency: CurrencyCode;
  validated: boolean;
  hidden?: boolean;
  createdAt: string;
}

export interface SavingsSurveyResponse {
  id: string;
  surveyId: string;
  contributorName: string;
  accepted?: boolean;
  questionAnswers?: { question: string; answer: 'yes' | 'no' }[];
  objectiveName?: string;
  amount: number;
  goalId: string;
  createdAt: string;
}

export interface FinanceState {
  transactions: Transaction[];
  goals: SavingsGoal[];
  budgets: CategoryBudget[];
  surveys?: SavingsSurvey[];
  surveyResponses?: SavingsSurveyResponse[];
  currency: CurrencyCode;
  savingsTargetRate: number; // Percentage, e.g., 20
  darkMode: boolean;
}

export type NavTab = 'dashboard' | 'assistant' | 'transactions' | 'savings' | 'budgets';
