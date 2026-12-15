export type TransactionType = 'income' | 'expense' | 'savings';

export type CurrencyCode = 'XOF' | 'XAF' | 'EUR' | 'USD' | 'CHF' | 'CAD' | 'MAD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  locale: string;
  decimals: number;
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
  goalId?: string; // Optional link to a savings goal when type === 'savings'
}

export interface SavingsGoal {
  id: string;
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

export interface FinanceState {
  transactions: Transaction[];
  goals: SavingsGoal[];
  budgets: CategoryBudget[];
  currency: CurrencyCode;
  savingsTargetRate: number; // Percentage, e.g., 20
  darkMode: boolean;
}

export type NavTab = 'dashboard' | 'assistant' | 'transactions' | 'savings' | 'budgets';
