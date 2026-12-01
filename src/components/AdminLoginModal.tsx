import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertTriangle, Lock, LogIn, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface AdminLoginModalProps {
  isOpen: boolean;
  lang: Language;
  currentUser: User | null;
  isAdmin: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
}

export function AdminLoginModal({
  isOpen,
  lang,
  currentUser,
  isAdmin,
  onClose,
  onAuthenticated,
}: AdminLoginModalProps) {
  const dict = translations[lang];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setError('');
    setLoading(true);
    try {
      await signOut(auth);
      await signInWithPopup(auth, googleProvider);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const isUnauthorizedSignedIn = Boolean(currentUser && !isAdmin);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 w-full max-w-md rounded-3xl p-7"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={dict.vacancy.close}
              className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/80 text-[#5B3E82] hover:bg-[#F3E8FF]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#C084FC] text-white shadow-md shadow-purple-500/25">
              <Lock className="h-5 w-5" />
            </div>

            <h2 className="mt-4 text-xl font-extrabold text-[#2E1065]">
              {dict.admin.loginTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5B3E82]">
              {dict.admin.loginSubtitle}
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                {error}
              </div>
            )}

            {isUnauthorizedSignedIn ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{dict.admin.accessDeniedTitle}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed">{dict.admin.accessDeniedDesc}</p>
                  <p className="mt-1 font-mono text-[11px]">{currentUser?.email}</p>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSwitchAccount}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{loading ? dict.admin.signingIn : dict.admin.switchAccount}</span>
                </button>
              </div>
            ) : (
              <div className="mt-6">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-3 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{loading ? dict.admin.signingIn : dict.admin.googleLoginButton}</span>
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
