import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  DownloadCloud,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import type { AuthActionResult } from '../hooks/useAuth';
import type { CloudSyncStatus, User } from '../lib/supabase';

export type AuthModalTab = 'login' | 'signup' | 'forgot';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: AuthModalTab;
  user: User | null;
  displayName: string;
  initials: string;
  cloudStatus: CloudSyncStatus;
  hasGuestDataToImport: boolean;
  onImportGuestData: () => void;
  onClose: () => void;
  onSignUp: (fullName: string, email: string, password: string) => Promise<AuthActionResult>;
  onSignIn: (email: string, password: string) => Promise<AuthActionResult>;
  onSignOut: () => Promise<void>;
  onResetPassword: (email: string) => Promise<AuthActionResult>;
  onResendConfirmation: (email: string) => Promise<AuthActionResult>;
}

export function AuthModal({
  isOpen,
  initialTab = 'signup',
  user,
  displayName,
  initials,
  cloudStatus,
  hasGuestDataToImport,
  onImportGuestData,
  onClose,
  onSignUp,
  onSignIn,
  onSignOut,
  onResetPassword,
  onResendConfirmation,
}: AuthModalProps) {
  const [tab, setTab] = useState<AuthModalTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState<string | null>(null);
  const [importedNotice, setImportedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setErrorMsg(null);
    setSuccessMsg(null);
    setImportedNotice(false);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchTab = (next: AuthModalTab) => {
    setTab(next);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (tab === 'signup') {
        const res = await onSignUp(fullName, email, password);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Impossible de créer le compte.');
        } else if (res.needsEmailConfirmation) {
          setPendingConfirmEmail(email.trim().toLowerCase());
          setSuccessMsg(res.message ?? 'Vérifiez votre boîte mail pour confirmer votre compte.');
          setTab('login');
        } else {
          setSuccessMsg(res.message ?? 'Compte créé !');
          setTimeout(() => onClose(), 900);
        }
      } else if (tab === 'login') {
        const res = await onSignIn(email, password);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Connexion refusée.');
        } else {
          setPendingConfirmEmail(null);
          onClose();
        }
      } else {
        const res = await onResetPassword(email);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Impossible d’envoyer le lien.');
        } else {
          setSuccessMsg(res.message ?? 'Lien envoyé par email.');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!pendingConfirmEmail) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await onResendConfirmation(pendingConfirmEmail);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Impossible de renvoyer l’email.');
    } else {
      setSuccessMsg(res.message ?? 'Email de confirmation renvoyé.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#f8f8f7] dark:bg-[#1a1c20] border border-zinc-300 dark:border-zinc-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner */}
        <div className="bg-dark-gold px-6 py-5 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#d1d0d0]">
              Espace Personnel MonCoffre
            </span>
            <h2 className="text-lg font-extrabold">
              {user
                ? 'Mon Compte'
                : tab === 'signup'
                ? 'Créer un compte'
                : tab === 'login'
                ? 'Se connecter'
                : 'Mot de passe oublié'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-black/20 hover:bg-black/30 text-white transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* If User Is Already Logged In -> Profile Card */}
        {user ? (
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-dark-gold text-white font-extrabold text-base flex items-center justify-center shadow-md">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-zinc-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-3.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                <Cloud className="w-4 h-4 text-emerald-600" />
                {cloudStatus === 'synced'
                  ? 'Coffre synchronisé dans le Cloud'
                  : cloudStatus === 'tables_missing'
                  ? 'Stockage isolé par compte (table SQL à activer)'
                  : 'Compte actif'}
              </span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  cloudStatus === 'synced' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </div>

            {hasGuestDataToImport && !importedNotice && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Des opérations saisies avant votre connexion sont présentes sur cet appareil.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onImportGuestData();
                    setImportedNotice(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-dark-gold text-white text-xs font-extrabold cursor-pointer"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  Importer dans mon compte
                </button>
              </div>
            )}

            {importedNotice && (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Opérations importées dans votre compte !
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Se déconnecter
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        ) : (
          /* Logged Out -> Sign Up / Login / Forgot Password Form */
          <div className="p-6 space-y-5">
            {tab !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-200/80 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    tab === 'signup'
                      ? 'bg-dark-gold text-white shadow-xs'
                      : 'text-[#5c4e4e] dark:text-[#988686] hover:text-black dark:hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Créer un compte
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    tab === 'login'
                      ? 'bg-dark-gold text-white shadow-xs'
                      : 'text-[#5c4e4e] dark:text-[#988686] hover:text-black dark:hover:text-white'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Se connecter
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="space-y-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
                {pendingConfirmEmail && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleResend}
                    className="inline-flex items-center gap-1 text-[11px] underline font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Renvoyer l’email de confirmation
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === 'signup' && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Votre nom ou prénom
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Ex : Alex"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 pl-10 pr-4 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/40"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Adresse email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    placeholder="vous@exemple.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 pl-10 pr-4 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/40"
                  />
                </div>
              </div>

              {tab !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Mot de passe
                    </label>
                    {tab === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchTab('forgot')}
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Mot de passe oublié ?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="6 caractères minimum"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 pl-10 pr-10 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16a34a]/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-dark-gold bg-dark-gold-hover text-white text-sm font-extrabold shadow-md shadow-black/25 disabled:opacity-50 transition-all cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {tab === 'signup'
                  ? 'Créer mon compte'
                  : tab === 'login'
                  ? 'Me connecter'
                  : 'Envoyer le lien de réinitialisation'}
              </button>

              {tab === 'forgot' && (
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="w-full text-center text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  ← Retour à la connexion
                </button>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
