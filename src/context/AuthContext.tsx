import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  createAccountWithEmail,
  logOut,
  reloadAndRefreshUser,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import type { StudentProfile } from '../shared/constants.ts';

function getFirebaseAuthCode(err: unknown): string {
  return typeof (err as { code?: unknown })?.code === 'string'
    ? String((err as { code: string }).code)
    : '';
}

function mapCommonAuthError(code: string): string | null {
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Please check your connection and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'This sign-in method is not enabled yet in Firebase Console → Authentication → Sign-in method.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for sign-in yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.';
  }
  return null;
}

interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

interface AuthContextValue {
  user: User | null;
  emailVerified: boolean;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<AuthActionResult>;
  createAccount: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  sendResetEmail: (email: string) => Promise<AuthActionResult>;
  resendVerification: () => Promise<AuthActionResult>;
  refreshEmailVerification: () => Promise<AuthActionResult & { verified?: boolean }>;
  signOut: () => Promise<void>;
  clearError: () => void;
  // Kept for compatibility with unused legacy pages under src/pages/
  student: StudentProfile | null;
  aiConfigured: boolean;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  setStudent: React.Dispatch<React.SetStateAction<StudentProfile | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [legacyStudent, setLegacyStudent] = useState<StudentProfile | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      if (!firebaseUser) setLegacyStudent(null);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const signIn = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithGoogle();
      setUser(cred.user);
      setEmailVerified(Boolean(cred.user.emailVerified));
    } catch (err: unknown) {
      const code = getFirebaseAuthCode(err);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      console.error('Sign-in error:', err);
      const message =
        mapCommonAuthError(code) ||
        (err instanceof Error
          ? err.message
          : 'Sign-in failed. Please allow popups and try again.');
      setAuthError(message);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInEmail = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const signedInUser = await signInWithEmail(email, password);
      setUser(signedInUser);
      setEmailVerified(Boolean(signedInUser.emailVerified));
      return { ok: true };
    } catch (err: unknown) {
      const code = getFirebaseAuthCode(err);
      const common = mapCommonAuthError(code);
      if (common) return { ok: false, error: common };
      // Non-enumerating message: never reveal whether the email exists or password was wrong
      return {
        ok: false,
        error: 'Invalid email or password. Please check your details and try again.',
      };
    } finally {
      setSigningIn(false);
    }
  }, []);

  const createAccount = useCallback(
    async (name: string, email: string, password: string): Promise<AuthActionResult> => {
      setAuthError(null);
      setSigningIn(true);
      try {
        const createdUser = await createAccountWithEmail(name, email, password);
        setUser(createdUser);
        setEmailVerified(Boolean(createdUser.emailVerified));
        return {
          ok: true,
          message: 'Account created. Please check your inbox to verify your email.',
        };
      } catch (err: unknown) {
        const code = getFirebaseAuthCode(err);
        const common = mapCommonAuthError(code);
        if (common) return { ok: false, error: common };
        if (code === 'auth/weak-password') {
          return { ok: false, error: 'Please choose a stronger password (at least 8 characters).' };
        }
        // Non-enumerating message: never reveal whether an email is already registered
        return {
          ok: false,
          error:
            'Unable to create an account with these details. If you already have an account, try signing in or resetting your password.',
        };
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const sendResetEmail = useCallback(async (email: string): Promise<AuthActionResult> => {
    setAuthError(null);
    try {
      await sendPasswordReset(email);
      return {
        ok: true,
        message:
          'If an account exists for that email, a password reset link has been sent. Please check your inbox and spam folder.',
      };
    } catch (err: unknown) {
      const code = getFirebaseAuthCode(err);
      const common = mapCommonAuthError(code);
      if (common) return { ok: false, error: common };
      // Treat user-not-found identically to success to avoid account enumeration
      if (code === 'auth/user-not-found') {
        return {
          ok: true,
          message:
            'If an account exists for that email, a password reset link has been sent. Please check your inbox and spam folder.',
        };
      }
      if (code === 'auth/invalid-email') {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      return {
        ok: false,
        error: 'Unable to send a reset email right now. Please try again shortly.',
      };
    }
  }, []);

  const resendVerification = useCallback(async (): Promise<AuthActionResult> => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, error: 'Please sign in again to resend the verification email.' };
    }
    try {
      await resendVerificationEmail(current);
      return {
        ok: true,
        message: 'Verification email sent. Please check your inbox and spam folder.',
      };
    } catch (err: unknown) {
      const code = getFirebaseAuthCode(err);
      const common = mapCommonAuthError(code);
      if (common) return { ok: false, error: common };
      return {
        ok: false,
        error: 'Unable to resend the verification email right now. Please wait a moment and try again.',
      };
    }
  }, []);

  const refreshEmailVerification = useCallback(async (): Promise<
    AuthActionResult & { verified?: boolean }
  > => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, error: 'Please sign in again to continue.' };
    }
    try {
      const refreshed = await reloadAndRefreshUser(current);
      const isVerified = Boolean(refreshed?.emailVerified);
      setUser(refreshed);
      setEmailVerified(isVerified);
      if (isVerified) {
        return { ok: true, verified: true, message: 'Email verified! Loading your workspace...' };
      }
      return {
        ok: true,
        verified: false,
        message:
          'We do not see your email verified yet. Please click the link in your email (check spam too) and try again.',
      };
    } catch (err: unknown) {
      const code = getFirebaseAuthCode(err);
      const common = mapCommonAuthError(code);
      if (common) return { ok: false, error: common };
      return {
        ok: false,
        error: 'Unable to refresh your verification status right now. Please try again.',
      };
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await logOut();
    setUser(null);
    setEmailVerified(false);
    setLegacyStudent(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    // Active VidyaGuide workspace loads profile directly from Firestore.
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        emailVerified,
        authReady,
        signingIn,
        authError,
        signIn,
        signInEmail,
        createAccount,
        sendResetEmail,
        resendVerification,
        refreshEmailVerification,
        signOut,
        clearError: () => setAuthError(null),
        student: legacyStudent,
        aiConfigured: true,
        loading: !authReady,
        refreshProfile,
        setStudent: setLegacyStudent,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
