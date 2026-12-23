import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { User } from '../types';

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.64v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.9Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.12A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.27a7.2 7.2 0 0 1 0-4.54V6.61H1.28a12 12 0 0 0 0 10.78l4-3.12Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.12c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  );
}

export function GoogleSignInButton({
  onSuccess,
  mode = 'signin',
}: {
  onSuccess: (user: User) => void;
  mode?: 'signin' | 'signup';
}) {
  const { loginWithGoogle } = useAuth();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  if (!isFirebaseConfigured || !auth) return null;

  const handleGoogleSignIn = async () => {
    if (!auth) return;
    setBusy(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const idToken = await credential.user.getIdToken();
      const user = await loginWithGoogle(idToken);
      toast(`Signed in as ${user.name}`, 'success', 'Loaded your Google workspace.');
      onSuccess(user);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return;
      }
      toast('Google sign-in failed', 'error', err?.message || 'Unable to complete Firebase Google sign-in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4">
      <button
        type="button"
        disabled={busy}
        onClick={handleGoogleSignIn}
        className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-sm font-semibold transition-colors disabled:opacity-50"
      >
        <GoogleLogo />
        <span>{busy ? 'Connecting to Google...' : mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}</span>
      </button>
    </div>
  );
}
