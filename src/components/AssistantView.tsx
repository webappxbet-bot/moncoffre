import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Lightbulb,
  PiggyBank,
  Send,
  Sparkles,
  Target,
  Wand2,
} from 'lucide-react';
import { CURRENCIES, getCategoryMeta } from '../data/defaults';
import type {
  CategoryBudget,
  CurrencyCode,
  Transaction,
  TransactionType,
} from '../types/finance';
import { formatMoney } from '../utils/format';

interface AssistantViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  budgets: CategoryBudget[];
  currency: CurrencyCode;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  onApplyAutoBudgets: (newBudgets: CategoryBudget[]) => void;
}

interface ParsedEntry {
  type: TransactionType;
  amount: number;
  category: string;
  title: string;
}

function parseSmartInput(raw: string): ParsedEntry | null {
  const text = raw.trim();
  if (!text) return null;

  const lower = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Extract amount: supports "15 000", "15000", "15k", "15,5k", "2.5k"
  const amountMatch = lower.match(/(\d+(?:[\s.]\d{3})+|\d+(?:[.,]\d+)?)\s*(k\b|m\b)?/i);
  if (!amountMatch) return null;

  let numStr = amountMatch[1].replace(/\s+/g, '');
  // If format is 15.000 (thousands separator), remove dot
  if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) {
    numStr = numStr.replace(/\./g, '');
  } else {
    numStr = numStr.replace(',', '.');
  }

  let amount = parseFloat(numStr);
  if (Number.isNaN(amount) || amount <= 0) return null;

  const unit = amountMatch[2]?.toLowerCase();
  if (unit === 'k') amount *= 1000;
  if (unit === 'm') amount *= 1_000_000;
  amount = Math.round(amount);

  // Detect type
  let type: TransactionType = 'expense';
  if (
    /(epargn|economis|cagnot|cote|tontine|livret|coffre|reserve|garde)/.test(lower)
  ) {
    type = 'savings';
  } else if (
    /(salaire|recu|gagne|revenu|paye|prime|bonus|vente|vendu|client|freelance|mission|rembours|cadeau|entree|virement recu|depot)/.test(
      lower
    )
  ) {
    type = 'income';
  }

  // Detect category
  let category =
    type === 'income'
      ? 'salaire'
      : type === 'savings'
      ? 'livret'
      : 'autres_depenses';

  if (type === 'income') {
    if (/(freelance|mission|client|extra|service|vente)/.test(lower)) category = 'freelance';
    else if (/(prime|bonus|cadeau)/.test(lower)) category = 'primes';
    else if (/(rembours)/.test(lower)) category = 'remboursement';
    else if (/(interet|dividende|gain)/.test(lower)) category = 'investissements';
  } else if (type === 'savings') {
    if (/(urgence|securite)/.test(lower)) category = 'urgence';
    else if (/(projet|voyage|pc|telephone|achat)/.test(lower)) category = 'projet';
    else if (/(invest|bourse|placement)/.test(lower)) category = 'placement';
  } else {
    if (/(loyer|maison|appart|electricite|eau|facture logement|charge)/.test(lower))
      category = 'logement';
    else if (
      /(course|marche|manger|repas|nourriture|aliment|pain|riz|supermarche|dejeuner|diner|resto|restaurant|cafe|boisson)/.test(
        lower
      )
    )
      category = 'alimentation';
    else if (
      /(transport|taxi|bus|essence|carburant|moto|voiture|uber|yango|ticket|voyage)/.test(lower)
    )
      category = 'transport';
    else if (/(sante|pharmacie|medecin|hopital|medicament|docteur)/.test(lower))
      category = 'sante';
    else if (/(loisir|sortie|cinema|sport|jeu|fete|bar|concert)/.test(lower))
      category = 'loisirs';
    else if (/(internet|wifi|mobile|credit|forfait|telephone|abonnement|canal|netflix)/.test(lower))
      category = 'abonnements';
    else if (/(vetement|chaussure|shopping|habit|meuble|achat)/.test(lower))
      category = 'shopping';
  }

  // Build clean title
  const cleaned = text
    .replace(amountMatch[0], '')
    .replace(/\b(fcfa|xof|xaf|cfa|fr|f|€|\$|j'ai|jai|depense|depensé|recu|reçu|mis de cote|mis de côté|pour|de|du|des|le|la|les|un|une)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const catMeta = getCategoryMeta(category);
  const title =
    cleaned.length >= 2
      ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      : catMeta.label;

  return { type, amount, category, title };
}

export function AssistantView({
  transactions,
  allTransactions,
  budgets,
  currency,
  onAddTransaction,
  onApplyAutoBudgets,
}: AssistantViewProps) {
  const [smartInput, setSmartInput] = useState('');
  const [addedBanner, setAddedBanner] = useState<string | null>(null);
  const [appliedBanner, setAppliedBanner] = useState(false);

  // Period metrics (100% consistent with Dashboard: Solde = Entrées - Dépenses - Épargne)
  const periodStats = useMemo(() => {
    const income = transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const saved = Math.max(
      0,
      transactions
        .filter((t) => t.type === 'savings')
        .reduce((s, t) => s + t.amount, 0)
    );
    const availableBalance = income - expense - saved;

    const now = new Date();
    const dayOfMonth = Math.max(1, now.getDate());
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - dayOfMonth + 1);

    const avgDailyExpense = expense / dayOfMonth;
    const projectedMonthExpense = Math.round(avgDailyExpense * daysInMonth);

    const safeDailyAllowance = Math.max(0, Math.round(availableBalance / remainingDays));

    // Top expense category
    const byCat = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amount));
    const topCatEntry = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0];
    const topCategory = topCatEntry
      ? { meta: getCategoryMeta(topCatEntry[0]), amount: topCatEntry[1] }
      : null;

    // Overspent categories
    const alerts = budgets
      .map((b) => {
        const spent = byCat.get(b.categoryId) ?? 0;
        const pct = b.monthlyLimit > 0 ? Math.round((spent / b.monthlyLimit) * 100) : 0;
        return { meta: getCategoryMeta(b.categoryId), spent, limit: b.monthlyLimit, pct };
      })
      .filter((a) => a.limit > 0 && a.pct >= 80)
      .sort((a, b) => b.pct - a.pct);

    // Average monthly actual savings across months that have savings
    const monthSavings = new Map<string, number>();
    allTransactions
      .filter((t) => t.type === 'savings')
      .forEach((t) => {
        const mk = t.date.slice(0, 7);
        monthSavings.set(mk, (monthSavings.get(mk) ?? 0) + t.amount);
      });
    const avgMonthlySaved =
      monthSavings.size > 0
        ? Array.from(monthSavings.values()).reduce((s, v) => s + v, 0) / monthSavings.size
        : 0;

    return {
      income,
      expense,
      saved,
      availableBalance,
      remainingDays,
      avgDailyExpense: Math.round(avgDailyExpense),
      projectedMonthExpense,
      safeDailyAllowance,
      topCategory,
      alerts,
      projected6Months: Math.round(Math.max(0, avgMonthlySaved) * 6),
      projected12Months: Math.round(Math.max(0, avgMonthlySaved) * 12),
    };
  }, [transactions, allTransactions, budgets]);

  // Auto-distributor state (starts cleanly from actual income, 0 when empty)
  const [customSimIncome, setCustomSimIncome] = useState<string | null>(null);
  const simIncome = customSimIncome ?? (periodStats.income > 0 ? String(periodStats.income) : '');
  const [needsPct, setNeedsPct] = useState(50);
  const [wantsPct, setWantsPct] = useState(30);
  const savingsPct = Math.max(0, 100 - needsPct - wantsPct);

  const numericSimIncome = Math.max(0, parseFloat(simIncome.replace(',', '.')) || 0);
  const needsAmount = Math.round((numericSimIncome * needsPct) / 100);
  const wantsAmount = Math.round((numericSimIncome * wantsPct) / 100);
  const saveAmount = Math.round((numericSimIncome * savingsPct) / 100);

  // Goal simulator state (clean empty default instead of fake 250000)
  const [goalTarget, setGoalTarget] = useState('');
  const [goalMonths, setGoalMonths] = useState('6');
  const numericGoalTarget = Math.max(0, parseFloat(goalTarget.replace(',', '.')) || 0);
  const numericGoalMonths = Math.max(1, parseInt(goalMonths, 10) || 1);
  const perMonth = numericGoalTarget > 0 ? Math.ceil(numericGoalTarget / numericGoalMonths) : 0;
  const perWeek = numericGoalTarget > 0 ? Math.ceil(perMonth / 4.33) : 0;
  const perDay = numericGoalTarget > 0 ? Math.ceil(perMonth / 30) : 0;

  const parsedPreview = useMemo(() => parseSmartInput(smartInput), [smartInput]);
  const symbol = CURRENCIES[currency]?.symbol ?? 'FCFA';

  const handleSmartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedPreview) return;
    onAddTransaction({
      type: parsedPreview.type,
      title: parsedPreview.title,
      amount: parsedPreview.amount,
      category: parsedPreview.category,
      date: new Date().toISOString().slice(0, 10),
    });
    setAddedBanner(
      `Ajouté : ${parsedPreview.title} (${formatMoney(parsedPreview.amount, currency)})`
    );
    setSmartInput('');
    setTimeout(() => setAddedBanner(null), 3500);
  };

  const handleApplyBudgets = () => {
    if (numericSimIncome <= 0) return;
    // Automatically distribute needs (50%) and wants (30%) across main categories
    const autoBudgets: CategoryBudget[] = [
      { categoryId: 'logement', monthlyLimit: Math.round(needsAmount * 0.4) },
      { categoryId: 'alimentation', monthlyLimit: Math.round(needsAmount * 0.35) },
      { categoryId: 'transport', monthlyLimit: Math.round(needsAmount * 0.15) },
      { categoryId: 'abonnements', monthlyLimit: Math.round(needsAmount * 0.1) },
      { categoryId: 'loisirs', monthlyLimit: Math.round(wantsAmount * 0.5) },
      { categoryId: 'shopping', monthlyLimit: Math.round(wantsAmount * 0.5) },
    ];
    onApplyAutoBudgets(autoBudgets);
    setAppliedBanner(true);
    setTimeout(() => setAppliedBanner(false), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 text-xs font-bold mb-2">
          <Sparkles className="w-3.5 h-3.5" />
          Calculs 100% automatiques
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Assistant Intelligent
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Écrivez simplement ce que vous avez reçu ou dépensé : l’outil calcule vos totaux, votre budget par jour et vos prévisions d’épargne tout seul.
        </p>
      </div>

      {/* 1. Saisie magique en langage naturel */}
      <div className="rounded-2xl bg-gradient-to-br from-teal-600 via-emerald-600 to-sky-700 p-6 text-white shadow-lg shadow-teal-600/20 space-y-4">
        <div className="flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-amber-200" />
          <h2 className="text-base font-bold">Saisie rapide intelligente</h2>
        </div>
        <p className="text-xs text-teal-50">
          Tapez une phrase simple comme :{' '}
          <button
            type="button"
            onClick={() => setSmartInput('Courses marché 8500')}
            className="underline font-semibold text-white hover:text-amber-100 cursor-pointer"
          >
            « Courses marché 8500 »
          </button>
          ,{' '}
          <button
            type="button"
            onClick={() => setSmartInput('Reçu salaire 150k')}
            className="underline font-semibold text-white hover:text-amber-100 cursor-pointer"
          >
            « Reçu salaire 150k »
          </button>{' '}
          ou{' '}
          <button
            type="button"
            onClick={() => setSmartInput('Mis de côté 20000 épargne')}
            className="underline font-semibold text-white hover:text-amber-100 cursor-pointer"
          >
            « Mis de côté 20000 épargne »
          </button>
          .
        </p>

        <form onSubmit={handleSmartSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={smartInput}
            onChange={(e) => setSmartInput(e.target.value)}
            placeholder="Ex : Transport taxi 2500, Reçu 50k client, Épargne 15000..."
            className="flex-1 rounded-xl bg-white/15 border border-white/25 px-4 py-3 text-sm text-white placeholder:text-teal-100/80 focus:outline-none focus:bg-white/20 focus:border-white"
          />
          <button
            type="submit"
            disabled={!parsedPreview}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-teal-800 font-bold text-sm hover:bg-teal-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Ajouter auto
          </button>
        </form>

        {/* Live detection preview */}
        {parsedPreview && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-xs">
            <span className="font-semibold text-indigo-100">Détecté automatiquement :</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 font-bold">
              {parsedPreview.type === 'income' ? (
                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-300" />
              ) : parsedPreview.type === 'savings' ? (
                <PiggyBank className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-300" />
              )}
              {parsedPreview.type === 'income'
                ? 'Entrée'
                : parsedPreview.type === 'savings'
                ? 'Épargne'
                : 'Dépense'}
            </span>
            <span className="font-extrabold tabular-nums">
              {formatMoney(parsedPreview.amount, currency)}
            </span>
            <span className="text-indigo-100">
              • {parsedPreview.title} ({getCategoryMeta(parsedPreview.category).label})
            </span>
          </div>
        )}

        {addedBanner && (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-200">
            <CheckCircle2 className="w-4 h-4" />
            {addedBanner}
          </div>
        )}
      </div>

      {/* 2. Automatic Daily Budget & Forecasts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Budget conseillé / jour
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
            {formatMoney(periodStats.safeDailyAllowance, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Votre solde disponible réparti sur les {periodStats.remainingDays} jours restants du mois.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Rythme actuel de dépense
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {formatMoney(periodStats.avgDailyExpense, currency)}{' '}
            <span className="text-xs font-semibold text-slate-400">/ jour</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Projection fin de mois :{' '}
            <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              {formatMoney(periodStats.projectedMonthExpense, currency)}
            </span>{' '}
            de dépenses.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Épargne projetée (à ce rythme)
          </span>
          <div className="text-2xl font-extrabold tabular-nums text-teal-600 dark:text-teal-400 mt-1.5">
            {formatMoney(periodStats.projected12Months, currency)}{' '}
            <span className="text-xs font-semibold text-slate-400">/ an</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Soit environ{' '}
            <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              {formatMoney(periodStats.projected6Months, currency)}
            </span>{' '}
            d’ici 6 mois.
          </p>
        </div>
      </div>

      {/* 3. Auto Budget Distributor + Goal Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Auto 50/30/20 Distributor */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Répartiteur automatique de budget
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Entrez votre revenu : l’outil calcule tout seul combien dépenser et épargner.
                </p>
              </div>
            </div>
            {periodStats.income > 0 && customSimIncome !== null && (
              <button
                type="button"
                onClick={() => setCustomSimIncome(null)}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Utiliser mes entrées ({formatMoney(periodStats.income, currency)})
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Mon revenu mensuel ({symbol})
            </label>
            <input
              type="number"
              min="0"
              step="1000"
              placeholder="Entrez un revenu (ex : 100000)"
              value={simIncome}
              onChange={(e) => setCustomSimIncome(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-4 py-2.5 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 border border-slate-200/60 dark:border-slate-700/60">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>Besoins</span>
                <span>{needsPct}%</span>
              </div>
              <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
                {formatMoney(needsAmount, currency)}
              </div>
              <input
                type="range"
                min={30}
                max={75}
                step={5}
                value={needsPct}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setNeedsPct(next);
                  if (next + wantsPct > 95) setWantsPct(Math.max(5, 95 - next));
                }}
                className="w-full mt-2 accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 border border-slate-200/60 dark:border-slate-700/60">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>Envies / Loisirs</span>
                <span>{wantsPct}%</span>
              </div>
              <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
                {formatMoney(wantsAmount, currency)}
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={wantsPct}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (needsPct + next <= 95) setWantsPct(next);
                }}
                className="w-full mt-2 accent-amber-500 cursor-pointer"
              />
            </div>

            <div className="rounded-xl bg-teal-50 dark:bg-teal-500/15 p-3.5 border border-teal-200/70 dark:border-teal-500/30">
              <div className="flex items-center justify-between text-xs font-semibold text-teal-800 dark:text-teal-300">
                <span>Épargne auto</span>
                <span>{savingsPct}%</span>
              </div>
              <div className="text-lg font-extrabold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
                {formatMoney(saveAmount, currency)}
              </div>
              <p className="text-[11px] text-teal-600/80 dark:text-teal-300/80 mt-2">
                Mis de côté chaque mois
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleApplyBudgets}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Appliquer ces plafonds à mes Budgets
            </button>

            {appliedBanner && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Budgets mis à jour automatiquement !
              </span>
            )}
          </div>
        </div>

        {/* Goal Simulator */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Simulateur d’objectif
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Combien mettre de côté pour atteindre un montant précis ?
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Objectif ({symbol})
              </label>
              <input
                type="number"
                min="0"
                step="5000"
                placeholder="Ex : 100000"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                En combien de mois ?
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={goalMonths}
                onChange={(e) => setGoalMonths(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2.5 border border-slate-200/60 dark:border-slate-700/60">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">À épargner / mois</span>
              <span className="font-extrabold tabular-nums text-indigo-600 dark:text-indigo-400">
                {formatMoney(perMonth, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Soit par semaine</span>
              <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                {formatMoney(perWeek, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Soit par jour</span>
              <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                {formatMoney(perDay, currency)}
              </span>
            </div>
          </div>

          {/* Automatic Insights */}
          <div className="pt-2 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              Analyse automatique de votre mois
            </div>
            {periodStats.topCategory ? (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Votre premier poste de dépense est{' '}
                <span className="font-bold text-slate-900 dark:text-white">
                  {periodStats.topCategory.meta.label}
                </span>{' '}
                ({formatMoney(periodStats.topCategory.amount, currency)}).
                {periodStats.alerts.length > 0 && (
                  <>
                    {' '}
                    Attention :{' '}
                    <span className="font-bold text-rose-600 dark:text-rose-400">
                      {periodStats.alerts[0].meta.label} ({periodStats.alerts[0].pct}%)
                    </span>{' '}
                    approche ou dépasse son plafond.
                  </>
                )}
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                Ajoutez quelques opérations pour obtenir une analyse personnalisée.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
