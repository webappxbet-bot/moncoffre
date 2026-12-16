import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  LayoutDashboard,
  Moon,
  PiggyBank,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { AssistantView } from './components/AssistantView';
import { AuthModal, type AuthModalTab } from './components/AuthModal';
import { BudgetsView } from './components/BudgetsView';
import { DashboardView } from './components/DashboardView';
import { SavingsView } from './components/SavingsView';
import { SharedGoalView } from './components/SharedGoalView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { CURRENCIES } from './data/defaults';
import { useAuth } from './hooks/useAuth';
import { useFinanceStore, type IncomeSavingsSplit } from './hooks/useFinanceStore';
import type {
  CurrencyCode,
  NavTab,
  Transaction,
  TransactionType,
} from './types/finance';
import {
  formatMonthLabel,
  getCurrentMonthKey,
  getMonthKey,
} from './utils/format';
import { getSharedGoalIdFromUrl } from './utils/share';

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function App() {
  const {
    user,
    displayName,
    initials,
    signUp,
    signIn,
    signOut,
    resetPassword,
    resendConfirmation,
  } = useAuth();

  const {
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
    deleteGoal,
    contributeToGoal,
    setBudgetLimit,
    applyAutoBudgets,
    setCurrency,
    toggleDarkMode,
    resetDemoData,
    clearAllData,
    exportBackupJSON,
    importBackupJSON,
  } = useFinanceStore(user?.id);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('signup');
  const [codeCopied, setCodeCopied] = useState(false);
  const [showRestoreBox, setShowRestoreBox] = useState(false);
  const [showMobileSync, setShowMobileSync] = useState(false);
  const [restoreInput, setRestoreInput] = useState('');
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const sharedGoalId = useMemo(() => getSharedGoalIdFromUrl(), []);

  // Keyboard shortcut: press "n" (outside inputs) to open New Operation modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!isInput && !modalOpen && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        setEditingTx(null);
        setModalInitialType('expense');
        setModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const periodTransactions = useMemo(() => {
    if (selectedMonth === 'all') return state.transactions;
    return state.transactions.filter((t) => getMonthKey(t.date) === selectedMonth);
  }, [state.transactions, selectedMonth]);

  if (sharedGoalId) {
    return <SharedGoalView goalId={sharedGoalId} />;
  }

  const openQuickAdd = (type: TransactionType = 'expense') => {
    setEditingTx(null);
    setModalInitialType(type);
    setModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setModalOpen(true);
  };

  const handleSaveTx = (
    tx: Omit<Transaction, 'id'>,
    editId?: string,
    newGoalNameIfMissing?: string,
    incomeSplit?: IncomeSavingsSplit
  ) => {
    if (editId) {
      return updateTransaction(editId, tx, newGoalNameIfMissing, incomeSplit);
    }
    return addTransaction(tx, newGoalNameIfMissing, incomeSplit);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(workspaceCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2500);
    } catch {
      window.prompt('Votre code de synchronisation :', workspaceCode);
    }
  };

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await restoreWorkspaceByCode(restoreInput);
    setRestoreMsg(res.ok ? 'Espace restauré !' : res.error ?? 'Erreur');
    if (res.ok) {
      setRestoreInput('');
      setShowRestoreBox(false);
    }
    setTimeout(() => setRestoreMsg(null), 4000);
  };

  const navItems: {
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Tableau de bord', shortLabel: 'Accueil', icon: LayoutDashboard },
    { id: 'savings', label: 'Épargne', shortLabel: 'Épargne', icon: PiggyBank },
    { id: 'transactions', label: 'Opérations', shortLabel: 'Journal', icon: ArrowLeftRight },
    { id: 'budgets', label: 'Budgets', shortLabel: 'Budgets', icon: SlidersHorizontal },
    { id: 'assistant', label: 'Assistant', shortLabel: 'Calculs', icon: Sparkles },
  ];

  const openAuth = (tab: AuthModalTab = 'signup') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  return (
    <div className="min-h-screen surface-canvas text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r surface-sidebar px-4 py-5 justify-between">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-xl bg-dark-gold flex items-center justify-center text-white shadow-md shadow-indigo-500/25">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white block leading-none">
                MonCoffre
              </span>
              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                Finances & Épargne
              </span>
            </div>
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={() => openQuickAdd('expense')}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-dark-gold bg-dark-gold-hover text-white text-sm font-semibold shadow-md shadow-indigo-500/25 transition-all cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Nouvelle opération
            </span>
            <kbd className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/20 text-white">
              N
            </kbd>
          </button>

          {/* Navigation */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Account & Cloud Sync */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
          {user ? (
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-indigo-300/60 dark:border-indigo-500/35 hover:border-indigo-500 text-left transition-colors cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-dark-gold text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuth('signup')}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Créer un compte / Connexion
            </button>
          )}

          {!user && (
            <div className="rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Cloud className="w-3.5 h-3.5 text-indigo-500" />
                  Mode invité
                </span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    cloudStatus === 'synced' ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                />
              </div>
              <div className="flex items-center justify-between gap-1">
                <code className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                  {workspaceCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-1 rounded text-slate-500 hover:text-indigo-600 cursor-pointer"
                  title="Copier mon code invité"
                >
                  {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowRestoreBox((v) => !v)}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showRestoreBox ? 'Fermer' : 'Entrer un code existant'}
              </button>
              {showRestoreBox && (
                <form onSubmit={handleRestoreSubmit} className="flex gap-1 pt-1">
                  <input
                    type="text"
                    required
                    placeholder="MC-XXXX-XXXX"
                    value={restoreInput}
                    onChange={(e) => setRestoreInput(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] uppercase"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded-lg bg-dark-gold text-white text-[11px] font-bold cursor-pointer"
                  >
                    OK
                  </button>
                </form>
              )}
              {restoreMsg && (
                <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {restoreMsg}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={resetDemoData}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Charger les données de démonstration"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Démo
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Effacer toutes vos opérations et objectifs pour repartir de zéro ?')) {
                  clearAllData();
                }
              }}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors cursor-pointer"
              title="Repartir de zéro"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Vider
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-[#f4f6fb]/90 dark:bg-[#090e1a]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {/* Mobile Brand */}
            <div className="flex lg:hidden items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-dark-gold flex items-center justify-center text-white">
                <Wallet className="w-4 h-4" />
              </div>
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                MonCoffre
              </span>
            </div>

            {/* Period Selector */}
            <div className="flex items-center gap-1.5 surface-panel border rounded-xl p-1 shadow-2xs">
              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((m) =>
                    m === 'all' ? getCurrentMonthKey() : shiftMonth(m, -1)
                  )
                }
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                aria-label="Mois précédent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="px-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 min-w-[132px] text-center">
                {formatMonthLabel(selectedMonth)}
              </span>

              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((m) =>
                    m === 'all' ? getCurrentMonthKey() : shiftMonth(m, 1)
                  )
                }
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                aria-label="Mois suivant"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((m) => (m === 'all' ? getCurrentMonthKey() : 'all'))
                }
                className={`ml-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedMonth === 'all'
                    ? 'bg-dark-gold text-white'
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Tout
              </button>
            </div>

            {/* Right Controls: Currency + Theme + Account + Mobile Add */}
            <div className="flex items-center gap-2">
              <select
                value={state.currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                aria-label="Devise"
                className="rounded-xl surface-panel border px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>

              {/* Account Button (Desktop & Mobile) */}
              {user ? (
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-500/40 surface-panel hover:border-indigo-500 transition-colors cursor-pointer"
                  title="Mon Compte"
                >
                  <span className="w-6 h-6 rounded-lg bg-dark-gold text-white text-[11px] font-extrabold flex items-center justify-center">
                    {initials}
                  </span>
                  <span className="hidden sm:inline text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[110px] truncate">
                    {displayName}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuth('signup')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Compte</span>
                </button>
              )}

              {!user && (
                <button
                  type="button"
                  onClick={() => setShowMobileSync((v) => !v)}
                  className="lg:hidden p-2 rounded-xl surface-panel border text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Synchronisation Cloud"
                  title="Code invité"
                >
                  <Cloud className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleDarkMode}
                className="p-2 rounded-xl surface-panel border text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Changer de thème"
                title={state.darkMode ? 'Mode clair' : 'Mode sombre'}
              >
                {state.darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
              </button>

              {(state.transactions.length > 0 || state.goals.length > 0 || state.budgets.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Tout remettre à 0 (effacer toutes les opérations, épargnes et budgets) ?')) {
                      clearAllData();
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-300/70 dark:border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-xs font-semibold transition-colors cursor-pointer"
                  title="Tout effacer et remettre à 0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Tout effacer</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openQuickAdd('expense')}
                className="lg:hidden inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-dark-gold text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Cloud Sync Drawer */}
          {showMobileSync && (
            <div className="lg:hidden max-w-7xl mx-auto mt-3 rounded-2xl surface-panel border p-3.5 shadow-md space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <Cloud className="w-4 h-4 text-indigo-500" />
                  Synchronisation multi-appareils
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {cloudStatus === 'synced'
                    ? 'Cloud actif'
                    : cloudStatus === 'tables_missing'
                    ? 'Local (SQL à activer)'
                    : 'Local'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl surface-input border px-3 py-2">
                <code className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {workspaceCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                >
                  {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {codeCopied ? 'Copié' : 'Copier'}
                </button>
              </div>
              <form onSubmit={handleRestoreSubmit} className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Code MC-XXXX-XXXX"
                  value={restoreInput}
                  onChange={(e) => setRestoreInput(e.target.value)}
                  className="flex-1 min-w-0 rounded-xl surface-input border px-3 py-1.5 text-xs uppercase"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-dark-gold text-white text-xs font-bold cursor-pointer"
                >
                  Restaurer
                </button>
              </form>
              {restoreMsg && (
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {restoreMsg}
                </p>
              )}
            </div>
          )}
        </header>

        {/* Active View */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-7xl mx-auto">
            {activeTab === 'dashboard' && (
              <DashboardView
                transactions={periodTransactions}
                allTransactions={state.transactions}
                goals={state.goals}
                selectedMonth={selectedMonth}
                currency={state.currency}
                darkMode={state.darkMode}
                onAddTransaction={addTransaction}
                onDeleteTransaction={deleteTransaction}
                onDeleteGoal={deleteGoal}
                onNavigate={setActiveTab}
                onEditTransaction={openEditTx}
              />
            )}

            {activeTab === 'assistant' && (
              <AssistantView
                transactions={periodTransactions}
                allTransactions={state.transactions}
                selectedMonth={selectedMonth}
                budgets={state.budgets}
                currency={state.currency}
                onApplyAutoBudgets={applyAutoBudgets}
              />
            )}

            {activeTab === 'transactions' && (
              <TransactionsView
                transactions={periodTransactions}
                currency={state.currency}
                onAdd={openQuickAdd}
                onEdit={openEditTx}
                onDelete={deleteTransaction}
                onExportJSON={exportBackupJSON}
                onImportJSON={importBackupJSON}
              />
            )}

            {activeTab === 'savings' && (
              <SavingsView
                transactions={periodTransactions}
                allTransactions={state.transactions}
                goals={state.goals}
                currency={state.currency}
                onAddGoal={addGoal}
                onDeleteGoal={deleteGoal}
                onContributeGoal={contributeToGoal}
                onDeleteTransaction={deleteTransaction}
              />
            )}

            {activeTab === 'budgets' && (
              <BudgetsView
                transactions={periodTransactions}
                allTransactions={state.transactions}
                selectedMonth={selectedMonth}
                budgets={state.budgets}
                currency={state.currency}
                onSetBudgetLimit={setBudgetLimit}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0d1322]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                active
                  ? 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Add / Edit Transaction Modal */}
      <TransactionModal
        isOpen={modalOpen}
        initialType={modalInitialType}
        editingTransaction={editingTx}
        linkedSplitSavings={
          editingTx && editingTx.type === 'income'
            ? state.transactions.find((t) => t.parentIncomeId === editingTx.id) ?? null
            : null
        }
        selectedMonth={selectedMonth}
        currency={state.currency}
        goals={state.goals}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTx}
        onDelete={deleteTransaction}
      />

      {/* Account Creation / Login / Profile Modal */}
      <AuthModal
        isOpen={authModalOpen}
        initialTab={authModalTab}
        user={user}
        displayName={displayName}
        initials={initials}
        cloudStatus={cloudStatus}
        hasGuestDataToImport={hasGuestDataToImport}
        onImportGuestData={importGuestDataIntoAccount}
        onClose={() => setAuthModalOpen(false)}
        onSignUp={signUp}
        onSignIn={signIn}
        onSignOut={signOut}
        onResetPassword={resetPassword}
        onResendConfirmation={resendConfirmation}
      />
    </div>
  );
}

export default App;
