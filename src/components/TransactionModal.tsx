import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Split,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORIES, CURRENCIES, getCategoryMeta } from '../data/defaults';
import type { ActionResult, IncomeSavingsSplit } from '../hooks/useFinanceStore';
import type {
  CurrencyCode,
  SavingsGoal,
  Transaction,
  TransactionType,
} from '../types/finance';
import { getDefaultDateForMonth } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface TransactionModalProps {
  isOpen: boolean;
  initialType?: TransactionType;
  editingTransaction?: Transaction | null;
  linkedSplitSavings?: Transaction | null;
  selectedMonth: string;
  currency: CurrencyCode;
  goals: SavingsGoal[];
  onClose: () => void;
  onSave: (
    tx: Omit<Transaction, 'id'>,
    editId?: string,
    newGoalNameIfMissing?: string,
    incomeSplit?: IncomeSavingsSplit
  ) => ActionResult;
  onDelete?: (id: string) => void;
}

export function TransactionModal({
  isOpen,
  initialType = 'expense',
  editingTransaction,
  linkedSplitSavings,
  selectedMonth,
  currency,
  goals,
  onClose,
  onSave,
  onDelete,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(initialType);
  const [isWithdrawal, setIsWithdrawal] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(() => getDefaultDateForMonth(selectedMonth));
  const [note, setNote] = useState('');
  const [goalId, setGoalId] = useState('');
  const [newGoalName, setNewGoalName] = useState('');

  // Income split fields (editable both on creation & modification!)
  const [splitSavedStr, setSplitSavedStr] = useState('');
  const [splitSavingsCat, setSplitSavingsCat] = useState('livret');
  const [splitGoalChoice, setSplitGoalChoice] = useState('');
  const [splitNewGoalName, setSplitNewGoalName] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredCategories = useMemo(
    () => CATEGORIES.filter((c) => c.type === type),
    [type]
  );
  const savingsTypeCategories = useMemo(
    () => CATEGORIES.filter((c) => c.type === 'savings'),
    []
  );
  const symbol = CURRENCIES[currency]?.symbol ?? 'FCFA';

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingTransaction) {
      const negativeSavings =
        editingTransaction.type === 'savings' && editingTransaction.amount < 0;
      setType(editingTransaction.type);
      setIsWithdrawal(negativeSavings);
      setTitle(editingTransaction.title);
      setAmount(String(Math.abs(editingTransaction.amount)));
      setCategory(editingTransaction.category);
      setDate(editingTransaction.date);
      setNote(editingTransaction.note ?? '');
      setGoalId(editingTransaction.goalId ?? (goals[0]?.id ?? '__new__'));
      setNewGoalName('');

      // Pre-load linked split savings if editing an income
      if (editingTransaction.type === 'income' && linkedSplitSavings) {
        setSplitSavedStr(String(linkedSplitSavings.amount));
        setSplitSavingsCat(linkedSplitSavings.category || 'livret');
        setSplitGoalChoice(linkedSplitSavings.goalId || goals[0]?.id || '__new__');
        setSplitNewGoalName('');
      } else {
        setSplitSavedStr('');
        setSplitSavingsCat('livret');
        setSplitGoalChoice(goals[0]?.id ?? '__new__');
        setSplitNewGoalName('');
      }
    } else {
      setType(initialType);
      setIsWithdrawal(false);
      setTitle('');
      setAmount('');
      const defaultCat = CATEGORIES.find((c) => c.type === initialType)?.id ?? '';
      setCategory(defaultCat);
      setDate(getDefaultDateForMonth(selectedMonth));
      setNote('');
      setGoalId(goals[0]?.id ?? '__new__');
      setNewGoalName('');
      setSplitSavedStr('');
      setSplitSavingsCat('livret');
      setSplitGoalChoice(goals[0]?.id ?? '__new__');
      setSplitNewGoalName('');
    }
  }, [isOpen, editingTransaction, linkedSplitSavings, initialType, goals, selectedMonth]);

  useEffect(() => {
    if (!filteredCategories.some((c) => c.id === category)) {
      setCategory(filteredCategories[0]?.id ?? '');
    }
  }, [type, category, filteredCategories]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const parsedTotal = Math.max(0, parseFloat(amount.replace(',', '.')) || 0);
  const parsedSplitSaved = Math.min(
    parsedTotal,
    Math.max(0, parseFloat(splitSavedStr.replace(',', '.')) || 0)
  );
  const computedKept = Math.max(0, parsedTotal - parsedSplitSaved);
  const showSplitNewGoal = goals.length === 0 || splitGoalChoice === '__new__';

  const handleKeptChange = (raw: string) => {
    if (parsedTotal <= 0) return;
    const keptVal = Math.min(
      parsedTotal,
      Math.max(0, parseFloat(raw.replace(',', '.')) || 0)
    );
    const nextSaved = Math.max(0, parsedTotal - keptVal);
    setSplitSavedStr(nextSaved > 0 ? String(nextSaved) : '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const numericAmount = parseFloat(amount.replace(',', '.'));
    if (!title.trim() || Number.isNaN(numericAmount) || numericAmount <= 0) return;

    const isNewGoal =
      type === 'savings' && !isWithdrawal && (goals.length === 0 || goalId === '__new__');
    const chosenGoalName =
      newGoalName.trim() || getCategoryMeta(category).label || 'Mon épargne';
    const finalAmount =
      type === 'savings' && isWithdrawal ? -Math.abs(numericAmount) : numericAmount;

    let incomeSplit: IncomeSavingsSplit | undefined;
    if (type === 'income') {
      const isNewSplit = goals.length === 0 || splitGoalChoice === '__new__';
      const chosenSplitName =
        splitNewGoalName.trim() || getCategoryMeta(splitSavingsCat).label;
      incomeSplit = {
        savedAmount: parsedSplitSaved,
        savingsCategory: splitSavingsCat,
        goalId: isNewSplit ? undefined : splitGoalChoice,
        newGoalName: isNewSplit ? chosenSplitName : undefined,
      };
    }

    const res = onSave(
      {
        type,
        title: title.trim(),
        amount: finalAmount,
        category: category || filteredCategories[0]?.id || 'autres_depenses',
        date,
        note: note.trim() || undefined,
        goalId: type === 'savings' && !isNewGoal && goalId ? goalId : undefined,
      },
      editingTransaction?.id,
      isNewGoal ? chosenGoalName : undefined,
      incomeSplit
    );

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Impossible d’enregistrer cette opération.');
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg my-6 rounded-2xl surface-panel border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-400/40 dark:border-zinc-700">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              {editingTransaction ? 'Modifier l’opération' : 'Nouvelle opération'}
            </h2>
            {isWithdrawal && type === 'savings' && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#b8862d]/20 text-[#7c5714] dark:text-[#e2be6b]">
                Retrait d’épargne
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-400/30 dark:hover:text-white dark:hover:bg-zinc-700 transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-500/15 border border-rose-500/35 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Segmented Type Selector */}
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setType('income');
                setIsWithdrawal(false);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                type === 'income'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              Entrée
            </button>
            <button
              type="button"
              onClick={() => {
                setType('expense');
                setIsWithdrawal(false);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                type === 'expense'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              Dépense
            </button>
            <button
              type="button"
              onClick={() => setType('savings')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                type === 'savings'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PiggyBank className="w-4 h-4" />
              Épargne
            </button>
          </div>

          {/* Amount + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                {type === 'income' ? `Montant reçu (${symbol})` : `Montant (${symbol})`}
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  autoFocus
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl surface-input border px-4 py-2.5 pr-14 text-lg font-extrabold tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-500 dark:text-zinc-400">
                  {symbol}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl surface-input border px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
              />
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
              Libellé
            </label>
            <input
              type="text"
              required
              placeholder={
                type === 'income'
                  ? 'Ex : Salaire, Paiement client...'
                  : type === 'savings'
                  ? 'Ex : Épargne voyage, Tontine...'
                  : 'Ex : Courses marché, Loyer...'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl surface-input border px-4 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
            />
          </div>

          {/* Category Pills */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-2">
              {type === 'savings' ? 'Type d’épargne' : 'Catégorie'}
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : 'surface-input text-slate-700 dark:text-slate-300 hover:opacity-90'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Income Split Section: Épargné dessus vs Gardé + Choisir ou créer une épargne */}
          {type === 'income' && (
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-500/30 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  <Split className="w-3.5 h-3.5" />
                  Épargné dessus & Gardé
                </span>
                <div className="flex items-center gap-1">
                  {[0, 10, 20, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() =>
                        setSplitSavedStr(
                          pct === 0 || parsedTotal <= 0
                            ? ''
                            : String(Math.round((parsedTotal * pct) / 100))
                        )
                      }
                      className="px-2 py-0.5 rounded text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Épargné dessus ({symbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={parsedTotal > 0 ? parsedTotal : undefined}
                    placeholder="0"
                    value={splitSavedStr}
                    onChange={(e) => setSplitSavedStr(e.target.value)}
                    className="w-full rounded-xl surface-input border px-3 py-2 text-sm font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Gardé en poche ({symbol})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={parsedTotal > 0 ? parsedTotal : undefined}
                    placeholder="0"
                    value={parsedTotal > 0 ? String(computedKept) : ''}
                    onChange={(e) => handleKeptChange(e.target.value)}
                    className="w-full rounded-xl surface-input border px-3 py-2 text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    Type d’épargne
                  </label>
                  <select
                    value={splitSavingsCat}
                    onChange={(e) => setSplitSavingsCat(e.target.value)}
                    className="w-full rounded-xl surface-input border px-3 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50 cursor-pointer"
                  >
                    {savingsTypeCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    Choisir ou créer l’épargne
                  </label>
                  {goals.length > 0 && (
                    <select
                      value={splitGoalChoice}
                      onChange={(e) => setSplitGoalChoice(e.target.value)}
                      className="w-full rounded-xl surface-input border px-3 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50 cursor-pointer"
                    >
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                      <option value="__new__">+ Créer une nouvelle épargne...</option>
                    </select>
                  )}
                  {showSplitNewGoal && (
                    <input
                      type="text"
                      placeholder="Nom de la nouvelle épargne..."
                      value={splitNewGoalName}
                      onChange={(e) => setSplitNewGoalName(e.target.value)}
                      className={`${
                        goals.length > 0 ? 'mt-2' : ''
                      } w-full rounded-xl surface-input border px-3 py-2 text-xs font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50`}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Direct Savings Goal Link when type === 'savings' */}
          {type === 'savings' && (
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                Dans quelle épargne ?
              </label>
              {goals.length > 0 && (
                <select
                  value={goalId}
                  onChange={(e) => setGoalId(e.target.value)}
                  className="w-full rounded-xl surface-input border px-4 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
                >
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  {!isWithdrawal && (
                    <option value="__new__">+ Créer une nouvelle épargne...</option>
                  )}
                </select>
              )}
              {!isWithdrawal && (goals.length === 0 || goalId === '__new__') && (
                <input
                  type="text"
                  placeholder="Nom de la nouvelle épargne (ex : Voyage, Urgence...)"
                  value={newGoalName}
                  onChange={(e) => setNewGoalName(e.target.value)}
                  className="w-full rounded-xl surface-input border px-4 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
                />
              )}
            </div>
          )}

          {/* Note / Provenance */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
              {type === 'savings'
                ? isWithdrawal
                  ? 'Motif du retrait (optionnel)'
                  : 'D’où ça vient ? (provenance)'
                : type === 'income'
                ? 'Comment c’est entré ? (optionnel)'
                : 'Détail / Note (optionnel)'}
            </label>
            <input
              type="text"
              placeholder={
                type === 'savings'
                  ? isWithdrawal
                    ? 'Ex : Urgence, Achat prévu...'
                    : 'Ex : Salaire, Extra, Espèces...'
                  : type === 'income'
                  ? 'Ex : Mobile Money, Virement, Client...'
                  : 'Ajouter un détail...'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl surface-input border px-4 py-2 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b8862d]/50"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-3 pt-2">
            {editingTransaction && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingTransaction.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-bold text-rose-700 dark:text-rose-400 bg-rose-500/15 hover:bg-rose-500/25 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Supprimer
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-400/30 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-dark-gold bg-dark-gold-hover shadow-sm transition-all cursor-pointer"
              >
                {editingTransaction ? 'Enregistrer' : 'Ajouter'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
