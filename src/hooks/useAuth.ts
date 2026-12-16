import { useEffect, useState } from 'react';
import {
  isSupabaseConfigured,
  resetSupabaseCircuitBreaker,
  supabase,
  translateAuthError,
  type User,
} from '../lib/supabase';

export interface AuthActionResult {
  ok: boolean;
  needsEmailConfirmation?: boolean;
  message?: string;
  error?: string;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      resetSupabaseCircuitBreaker();
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUp = async (
    fullName: string,
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    if (!supabase) {
      return { ok: false, error: 'Supabase n’est pas configuré dans .env.' };
    }

    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          full_name: fullName.trim(),
        },
      },
    });

    if (error) {
      return { ok: false, error: translateAuthError(error.message) };
    }

    // Supabase obfuscates existing emails with empty identities array when email confirmation is on
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        ok: false,
        error: 'Un compte existe déjà avec cette adresse email. Connectez-vous.',
      };
    }

    if (data.user && !data.session) {
      return {
        ok: true,
        needsEmailConfirmation: true,
        message: `Compte créé ! Un email de confirmation a été envoyé à ${cleanEmail}. Cliquez sur le lien reçu dans votre boîte mail (vérifiez aussi les spams), puis connectez-vous.`,
      };
    }

    return {
      ok: true,
      message: 'Bienvenue ! Votre compte est créé et connecté.',
    };
  };

  const signIn = async (email: string, password: string): Promise<AuthActionResult> => {
    if (!supabase) {
      return { ok: false, error: 'Supabase n’est pas configuré dans .env.' };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      return { ok: false, error: translateAuthError(error.message) };
    }

    return { ok: true, message: 'Connexion réussie !' };
  };

  const signOut = async (): Promise<void> => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
  };

  const resetPassword = async (email: string): Promise<AuthActionResult> => {
    if (!supabase) {
      return { ok: false, error: 'Supabase n’est pas configuré.' };
    }
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin,
    });
    if (error) {
      return { ok: false, error: translateAuthError(error.message) };
    }
    return {
      ok: true,
      message: `Un lien de réinitialisation a été envoyé à ${cleanEmail}.`,
    };
  };

  const resendConfirmation = async (email: string): Promise<AuthActionResult> => {
    if (!supabase) {
      return { ok: false, error: 'Supabase n’est pas configuré.' };
    }
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      return { ok: false, error: translateAuthError(error.message) };
    }
    return {
      ok: true,
      message: `Email de confirmation renvoyé à ${cleanEmail}.`,
    };
  };

  const displayName =
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email?.split('@')[0] ||
    'Mon Compte';

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'MC';

  return {
    user,
    displayName,
    initials,
    authLoading,
    signUp,
    signIn,
    signOut,
    resetPassword,
    resendConfirmation,
  };
}
