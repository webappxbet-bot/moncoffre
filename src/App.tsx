import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Moon,
  PiggyBank,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Wallet,
} from 'lucide-react';
import { AssistantView } from './components/AssistantView';
import { BudgetsView } from './components/BudgetsView';
import { DashboardView } from './components/DashboardView';
import { SavingsView } from './components/SavingsView';
import { SharedGoalView } from './components/SharedGoalView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { CURRENCIES } from './data/defaults';
import { useFinanceStore } from './hooks/useFinanceStore';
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
    state,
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
  } = useFinanceStore();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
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
    newGoalNameIfMissing?: string
  ) => {
    if (editId) {
      updateTransaction(editId, tx);
    } else {
      addTransaction(tx, newGoalNameIfMissing);
    }
  };

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'savings', label: 'Épargne', icon: PiggyBank },
    { id: 'transactions', label: 'Opérations', icon: ArrowLeftRight },
    { id: 'budgets', label: 'Budgets', icon: SlidersHorizontal },
    { id: 'assistant', label: 'Assistant', icon: Sparkles },
  ];

  return (
    <div className="min-h-screen bg-[#f4f7f6] dark:bg-[#071112] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-teal-900/10 dark:border-teal-500/15 bg-white dark:bg-[#0d191b] px-4 py-5 justify-between">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 via-emerald-600 to-sky-600 flex items-center justify-center text-white shadow-md shadow-teal-600/25">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white block leading-none">
                MonCoffre
              </span>
              <span className="text-[11px] font-medium text-teal-700/70 dark:text-teal-300/70">
                Finances & Épargne
              </span>
            </div>
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={() => openQuickAdd('expense')}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-sm font-semibold shadow-md shadow-teal-600/20 transition-all cursor-pointer"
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
                      ? 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-teal-950/50 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Settings */}
        <div className="pt-4 border-t border-slate-100 dark:border-teal-900/40 space-y-2">
          <div className="flex items-center justify-between px-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Données locales</span>
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" title="Sauvegarde automatique active" />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={resetDemoData}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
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
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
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
        <header className="sticky top-0 z-30 bg-[#f4f7f6]/90 dark:bg-[#071112]/90 backdrop-blur-md border-b border-teal-900/10 dark:border-teal-500/15 px-4 sm:px-6 lg:px-8 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {/* Mobile Brand */}
            <div className="flex lg:hidden items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-600 to-sky-600 flex items-center justify-center text-white">
                <Wallet className="w-4 h-4" />
              </div>
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                MonCoffre
              </span>
            </div>

            {/* Period Selector */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-[#0d191b] border border-teal-900/10 dark:border-teal-500/15 rounded-xl p-1 shadow-2xs">
              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((m) =>
                    m === 'all' ? getCurrentMonthKey() : shiftMonth(m, -1)
                  )
                }
                className="p-1.5 rounded-lg text-slate-500 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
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
                className="p-1.5 rounded-lg text-slate-500 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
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
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-500 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60'
                }`}
              >
                Tout
              </button>
            </div>

            {/* Right Controls: Currency + Theme + Mobile Add */}
            <div className="flex items-center gap-2">
              <select
                value={state.currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                aria-label="Devise"
                className="rounded-xl border border-teal-900/10 dark:border-teal-500/15 bg-white dark:bg-[#0d191b] px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/30 cursor-pointer"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={toggleDarkMode}
                className="p-2 rounded-xl border border-teal-900/10 dark:border-teal-500/15 bg-white dark:bg-[#0d191b] text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                aria-label="Changer de thème"
                title={state.darkMode ? 'Mode clair' : 'Mode sombre'}
              >
                {state.darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>

              {(state.transactions.length > 0 || state.goals.length > 0 || state.budgets.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Tout remettre à 0 (effacer toutes les opérations, épargnes et budgets) ?')) {
                      clearAllData();
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-xs font-semibold transition-colors cursor-pointer"
                  title="Tout effacer et remettre à 0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Tout effacer</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openQuickAdd('expense')}
                className="lg:hidden inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </div>
          </div>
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
                budgets={state.budgets}
                currency={state.currency}
                onAddTransaction={addTransaction}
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
                budgets={state.budgets}
                currency={state.currency}
                onSetBudgetLimit={setBudgetLimit}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0d191b]/95 backdrop-blur-md border-t border-teal-900/10 dark:border-teal-500/15 px-1.5 py-1.5 grid grid-cols-5 gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-500/15'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Add / Edit Transaction Modal */}
      <TransactionModal
        isOpen={modalOpen}
        initialType={modalInitialType}
        editingTransaction={editingTx}
        currency={state.currency}
        goals={state.goals}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTx}
        onDelete={deleteTransaction}
      />
    </div>
  );
}

export default App;
