import type { CategoryMeta, CurrencyConfig, FinanceState } from '../types/finance';

export const CURRENCIES: Record<string, CurrencyConfig> = {
  XOF: { code: 'XOF', symbol: 'FCFA', label: 'Franc CFA (XOF / FCFA)', locale: 'fr-FR', decimals: 0, rateFromEUR: 655.957 },
  XAF: { code: 'XAF', symbol: 'FCFA', label: 'Franc CFA (XAF / FCFA)', locale: 'fr-FR', decimals: 0, rateFromEUR: 655.957 },
  EUR: { code: 'EUR', symbol: '€', label: 'Euro (€)', locale: 'fr-FR', decimals: 2, rateFromEUR: 1 },
  USD: { code: 'USD', symbol: '$', label: 'Dollar ($)', locale: 'fr-FR', decimals: 2, rateFromEUR: 1.08 },
  CHF: { code: 'CHF', symbol: 'CHF', label: 'Franc suisse (CHF)', locale: 'fr-CH', decimals: 2, rateFromEUR: 0.95 },
  CAD: { code: 'CAD', symbol: '$ CA', label: 'Dollar canadien ($ CA)', locale: 'fr-CA', decimals: 2, rateFromEUR: 1.5 },
  MAD: { code: 'MAD', symbol: 'DH', label: 'Dirham (DH)', locale: 'fr-FR', decimals: 2, rateFromEUR: 10.8 },
};

export const CATEGORIES: CategoryMeta[] = [
  // Entrées (Income) — #000000 & #5C4E4E
  { id: 'salaire', label: 'Salaire / Revenu', type: 'income', color: '#000000', icon: 'Briefcase' },
  { id: 'freelance', label: 'Activité / Extra', type: 'income', color: '#5c4e4e', icon: 'Laptop' },
  { id: 'primes', label: 'Primes & Cadeaux', type: 'income', color: '#786767', icon: 'Award' },
  { id: 'investissements', label: 'Intérêts & Gains', type: 'income', color: '#988686', icon: 'TrendingUp' },
  { id: 'remboursement', label: 'Remboursements', type: 'income', color: '#3b3232', icon: 'RotateCcw' },
  { id: 'autres_entrees', label: 'Autres entrées', type: 'income', color: '#847474', icon: 'PlusCircle' },

  // Dépenses (Expenses) — Nuances #5C4E4E, #988686 & #D1D0D0
  { id: 'logement', label: 'Logement & Charges', type: 'expense', color: '#5c4e4e', icon: 'Home' },
  { id: 'alimentation', label: 'Alimentation & Marché', type: 'expense', color: '#988686', icon: 'ShoppingCart' },
  { id: 'transport', label: 'Transport & Carburant', type: 'expense', color: '#3b3232', icon: 'Car' },
  { id: 'sante', label: 'Santé & Pharmacie', type: 'expense', color: '#756464', icon: 'HeartPulse' },
  { id: 'loisirs', label: 'Loisirs & Sorties', type: 'expense', color: '#b0a2a2', icon: 'Sparkles' },
  { id: 'abonnements', label: 'Internet, Mobile & Factures', type: 'expense', color: '#473c3c', icon: 'Wifi' },
  { id: 'shopping', label: 'Achats & Maison', type: 'expense', color: '#877676', icon: 'ShoppingBag' },
  { id: 'autres_depenses', label: 'Autres dépenses', type: 'expense', color: '#6b5c5c', icon: 'MoreHorizontal' },

  // Épargne (Savings) — #000000 & #5C4E4E
  { id: 'livret', label: 'Épargne libre / Tontine', type: 'savings', color: '#000000', icon: 'PiggyBank' },
  { id: 'urgence', label: 'Fonds d’urgence', type: 'savings', color: '#5c4e4e', icon: 'ShieldCheck' },
  { id: 'projet', label: 'Épargne Projet', type: 'savings', color: '#988686', icon: 'Target' },
  { id: 'placement', label: 'Investissement', type: 'savings', color: '#3b3232', icon: 'LineChart' },
];

export function getCategoryMeta(categoryId: string): CategoryMeta {
  return (
    CATEGORIES.find((c) => c.id === categoryId) ?? {
      id: categoryId,
      label: categoryId,
      type: 'expense',
      color: '#64748b',
      icon: 'Tag',
    }
  );
}

function makeDate(monthsAgo: number, day: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, Math.min(day, 28));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export function createEmptyInitialState(): FinanceState {
  return {
    currency: 'XOF',
    savingsTargetRate: 20,
    darkMode: true,
    goals: [],
    budgets: [],
    transactions: [],
  };
}

export function createInitialDemoState(): FinanceState {
  return {
    currency: 'XOF',
    savingsTargetRate: 20,
    darkMode: true,
    goals: [
      {
        id: 'goal-urgence',
        name: 'Fonds d’urgence',
        targetAmount: 300000,
        currentAmount: 120000,
        deadline: makeDate(-6, 15),
        color: '#000000',
        icon: 'ShieldCheck',
      },
      {
        id: 'goal-materiel',
        name: 'Téléphone / PC',
        targetAmount: 150000,
        currentAmount: 65000,
        deadline: makeDate(-4, 1),
        color: '#5c4e4e',
        icon: 'Laptop',
      },
      {
        id: 'goal-projet',
        name: 'Projet personnel',
        targetAmount: 100000,
        currentAmount: 40000,
        deadline: makeDate(-3, 20),
        color: '#988686',
        icon: 'Target',
      },
    ],
    budgets: [
      { categoryId: 'logement', monthlyLimit: 40000 },
      { categoryId: 'alimentation', monthlyLimit: 45000 },
      { categoryId: 'transport', monthlyLimit: 15000 },
      { categoryId: 'loisirs', monthlyLimit: 10000 },
      { categoryId: 'abonnements', monthlyLimit: 10000 },
      { categoryId: 'shopping', monthlyLimit: 15000 },
    ],
    transactions: [
      // Mois en cours (0)
      { id: 't-01', type: 'income', title: 'Revenu mensuel', amount: 125000, category: 'salaire', date: makeDate(0, 1) },
      { id: 't-02', type: 'income', title: 'Petit service / Extra', amount: 25000, category: 'freelance', date: makeDate(0, 6) },
      { id: 't-03', type: 'expense', title: 'Loyer & charges', amount: 35000, category: 'logement', date: makeDate(0, 2) },
      { id: 't-04', type: 'expense', title: 'Marché & nourriture', amount: 15000, category: 'alimentation', date: makeDate(0, 4) },
      { id: 't-05', type: 'expense', title: 'Crédit Internet & Mobile', amount: 5500, category: 'abonnements', date: makeDate(0, 5) },
      { id: 't-06', type: 'expense', title: 'Transport semaine', amount: 9500, category: 'transport', date: makeDate(0, 7) },
      { id: 't-07', type: 'expense', title: 'Courses alimentaires', amount: 12500, category: 'alimentation', date: makeDate(0, 10) },
      { id: 't-08', type: 'expense', title: 'Sortie entre amis', amount: 6000, category: 'loisirs', date: makeDate(0, 11) },
      { id: 't-09', type: 'expense', title: 'Pharmacie', amount: 4500, category: 'sante', date: makeDate(0, 12) },
      { id: 't-10', type: 'expense', title: 'Achats divers', amount: 7500, category: 'shopping', date: makeDate(0, 13) },
      { id: 't-11', type: 'savings', title: 'Épargne Fonds d’urgence', amount: 25000, category: 'urgence', date: makeDate(0, 3), goalId: 'goal-urgence' },
      { id: 't-12', type: 'savings', title: 'Cagnotte Projet', amount: 10000, category: 'projet', date: makeDate(0, 8), goalId: 'goal-projet' },

      // Mois -1
      { id: 't-13', type: 'income', title: 'Revenu mensuel', amount: 125000, category: 'salaire', date: makeDate(1, 1) },
      { id: 't-14', type: 'income', title: 'Remboursement', amount: 10000, category: 'remboursement', date: makeDate(1, 14) },
      { id: 't-15', type: 'expense', title: 'Loyer & charges', amount: 35000, category: 'logement', date: makeDate(1, 2) },
      { id: 't-16', type: 'expense', title: 'Alimentation du mois', amount: 36000, category: 'alimentation', date: makeDate(1, 9) },
      { id: 't-17', type: 'expense', title: 'Transport', amount: 12000, category: 'transport', date: makeDate(1, 11) },
      { id: 't-18', type: 'expense', title: 'Loisirs', amount: 8000, category: 'loisirs', date: makeDate(1, 16) },
      { id: 't-19', type: 'expense', title: 'Internet & factures', amount: 7500, category: 'abonnements', date: makeDate(1, 5) },
      { id: 't-20', type: 'expense', title: 'Achats maison', amount: 9000, category: 'shopping', date: makeDate(1, 20) },
      { id: 't-21', type: 'savings', title: 'Épargne Fonds d’urgence', amount: 20000, category: 'urgence', date: makeDate(1, 3), goalId: 'goal-urgence' },
      { id: 't-22', type: 'savings', title: 'Épargne Téléphone / PC', amount: 7500, category: 'projet', date: makeDate(1, 18), goalId: 'goal-materiel' },

      // Mois -2
      { id: 't-23', type: 'income', title: 'Revenu mensuel', amount: 125000, category: 'salaire', date: makeDate(2, 1) },
      { id: 't-24', type: 'income', title: 'Extra week-end', amount: 20000, category: 'freelance', date: makeDate(2, 12) },
      { id: 't-25', type: 'expense', title: 'Loyer & charges', amount: 35000, category: 'logement', date: makeDate(2, 2) },
      { id: 't-26', type: 'expense', title: 'Alimentation', amount: 38000, category: 'alimentation', date: makeDate(2, 10) },
      { id: 't-27', type: 'expense', title: 'Transport', amount: 11500, category: 'transport', date: makeDate(2, 15) },
      { id: 't-28', type: 'expense', title: 'Sorties', amount: 9000, category: 'loisirs', date: makeDate(2, 19) },
      { id: 't-29', type: 'expense', title: 'Factures & internet', amount: 7000, category: 'abonnements', date: makeDate(2, 6) },
      { id: 't-30', type: 'savings', title: 'Épargne mensuelle', amount: 35000, category: 'livret', date: makeDate(2, 4) },

      // Mois -3
      { id: 't-31', type: 'income', title: 'Revenu mensuel', amount: 120000, category: 'salaire', date: makeDate(3, 1) },
      { id: 't-32', type: 'expense', title: 'Loyer & charges', amount: 35000, category: 'logement', date: makeDate(3, 2) },
      { id: 't-33', type: 'expense', title: 'Alimentation', amount: 40000, category: 'alimentation', date: makeDate(3, 11) },
      { id: 't-34', type: 'expense', title: 'Transport', amount: 13000, category: 'transport', date: makeDate(3, 14) },
      { id: 't-35', type: 'expense', title: 'Loisirs', amount: 10000, category: 'loisirs', date: makeDate(3, 22) },
      { id: 't-36', type: 'expense', title: 'Internet & mobile', amount: 6500, category: 'abonnements', date: makeDate(3, 5) },
      { id: 't-37', type: 'savings', title: 'Épargne mensuelle', amount: 15000, category: 'livret', date: makeDate(3, 4) },
    ],
  };
}
