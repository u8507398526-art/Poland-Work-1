import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertTriangle, Loader2, Lock, LogIn, RefreshCw, X } from 'lucide-react';
import { auth, captureGoogleAccessTokenFromResult, googleProvider } from '../firebase';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface AdminLoginModalProps {
  isOpen: boolean;
  lang: Language;
  currentUser: User | null;
  isAdmin: boolean;
  checkingAdmin?: boolean;
  adminAuthError?: string;
  adminAuthReason?: 'verified' | 'unverified_email' | 'denied' | 'quota' | 'network' | null;
  onClose: () => void;
  onAuthenticated: () => void;
  onRetryAdminCheck?: () => Promise<boolean>;
}

function formatAuthError(err: unknown, lang: Language): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
    return lang === 'pl'
      ? 'Okno logowania Google zostało zamknięte przed zakończeniem. Spróbuj ponownie.'
      : lang === 'ua'
        ? 'Вікно входу Google було закрито до завершення. Спробуйте ще раз.'
        : 'Окно входа Google было закрыто до завершения. Попробуйте ещё раз.';
  }
  if (lower.includes('popup-blocked')) {
    return lang === 'pl'
      ? 'Przeglądarka zablokowała wyskakujące okno Google. Zezwól na wyskakujące okna dla tej strony i spróbuj ponownie.'
      : lang === 'ua'
        ? 'Браузер заблокував спливаюче вікно Google. Дозвольте спливаючі вікна для цього сайту та спробуйте ще раз.'
        : 'Браузер заблокировал всплывающее окно Google. Разрешите всплывающие окна для этого сайта и нажмите ещё раз.';
  }
  if (lower.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return lang === 'pl'
      ? `Domena «${host}» nie jest jeszcze dodana do autoryzowanych domen w Firebase Authentication.`
      : lang === 'ua'
        ? `Домен «${host}» ще не додано до дозволених доменів у Firebase Authentication.`
        : `Домен «${host}» не добавлен в список разрешённых доменов (Authorized domains) в настройках Firebase Authentication.`;
  }
  if (lower.includes('network-request-failed')) {
    return lang === 'pl'
      ? 'Brak połączenia z serwerem logowania. Sprawdź internet i spróbuj ponownie.'
      : lang === 'ua'
        ? 'Немає зʼєднання з сервером входу. Перевірте інтернет і спробуйте ще раз.'
        : 'Нет соединения с сервером входа. Проверьте интернет и попробуйте ещё раз.';
  }
  return raw || 'Authentication failed';
}

export function AdminLoginModal({
  isOpen,
  lang,
  currentUser,
  isAdmin,
  checkingAdmin = false,
  adminAuthError = '',
  adminAuthReason = null,
  onClose,
  onAuthenticated,
  onRetryAdminCheck,
}: AdminLoginModalProps) {
  const dict = translations[lang];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      captureGoogleAccessTokenFromResult(result);
      if (onRetryAdminCheck) {
        const ok = await onRetryAdminCheck();
        if (ok) {
          onAuthenticated();
        }
      } else {
        onAuthenticated();
      }
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setError('');
    setLoading(true);
    try {
      await signOut(auth);
      const result = await signInWithPopup(auth, googleProvider);
      captureGoogleAccessTokenFromResult(result);
      if (onRetryAdminCheck) {
        const ok = await onRetryAdminCheck();
        if (ok) {
          onAuthenticated();
        }
      } else {
        onAuthenticated();
      }
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleRetryClick = async () => {
    if (!onRetryAdminCheck) return;
    setError('');
    setLoading(true);
    try {
      const ok = await onRetryAdminCheck();
      if (ok) {
        onAuthenticated();
      }
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const isVerifying = Boolean(checkingAdmin || (loading && currentUser && !isAdmin));
  const isQuotaError = Boolean(currentUser && !isAdmin && !isVerifying && adminAuthReason === 'quota');
  const isNetworkError = Boolean(currentUser && !isAdmin && !isVerifying && adminAuthReason === 'network');
  const isUnauthorizedSignedIn = Boolean(
    currentUser && !isAdmin && !isVerifying && !isQuotaError && !isNetworkError
  );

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

            {error && !isVerifying && (
              <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-rose-800">
                {error}
              </div>
            )}

            {isVerifying ? (
              <div className="mt-6 flex items-center justify-center gap-2.5 rounded-2xl border border-purple-200 bg-[#F3E8FF]/70 px-4 py-4 text-sm font-bold text-[#4C1D95]">
                <Loader2 className="h-4 w-4 animate-spin text-[#9333EA]" />
                <span>
                  {lang === 'pl'
                    ? 'Sprawdzanie uprawnień administratora...'
                    : lang === 'ua'
                      ? 'Перевіряємо права адміністратора...'
                      : 'Проверяем права администратора...'}
                </span>
              </div>
            ) : isQuotaError ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-950">
                  <div className="flex items-center gap-2 font-bold text-rose-900">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {lang === 'pl'
                        ? 'Wyczerpano dzienny limit bazy Firebase'
                        : lang === 'ua'
                          ? 'Денний ліміт бази Firebase вичерпано'
                          : 'Дневной лимит базы Firebase исчерпан'}
                    </span>
                  </div>
                  {currentUser?.email && (
                    <p className="mt-1.5 font-mono text-[11px] font-bold text-rose-900">
                      {lang === 'pl'
                        ? 'Zalogowano jako:'
                        : lang === 'ua'
                          ? 'Ви увійшли як:'
                          : 'Вы вошли как:'}{' '}
                      {currentUser.email}
                    </p>
                  )}
                  <p className="mt-1.5 leading-relaxed">
                    {lang === 'pl'
                      ? 'Twoje dane i oferty pracy są bezpieczne. Bezpłatny limit Firestore (50 000 odczytów dziennie) odnawia się automatycznie codziennie o 09:00 czasu polskiego. Kliknij przycisk poniżej, aby sprawdzić ponownie.'
                      : lang === 'ua'
                        ? 'Усі ваші вакансії та кандидати збережені — нічого не зникло. Безкоштовний ліміт Firestore (50 000 запитів на добу) оновлюється автоматично щодня о 09:00 за Польщею / 10:00 за Україною. Натисніть кнопку нижче, щоб перевірити доступ.'
                        : 'Все ваши вакансии и кандидаты в сохранности — ничего не пропало. Бесплатный лимит Firestore (50 000 чтений в сутки) обновляется автоматически каждый день в 09:00 по Польше / 10:00 по Украине. Нажмите кнопку ниже, чтобы проверить доступ.'}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  {onRetryAdminCheck && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleRetryClick()}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>
                        {lang === 'pl'
                          ? 'Sprawdź dostęp ponownie'
                          : lang === 'ua'
                            ? 'Перевірити доступ ще раз'
                            : 'Проверить доступ ещё раз'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSwitchAccount}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-purple-200 bg-white/80 px-5 py-2 text-xs font-bold text-[#4C1D95] transition-colors hover:bg-[#F3E8FF] disabled:opacity-60"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>{loading ? dict.admin.signingIn : dict.admin.switchAccount}</span>
                  </button>
                </div>
              </div>
            ) : isNetworkError ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {lang === 'pl'
                        ? 'Błąd połączenia z bazą danych'
                        : lang === 'ua'
                          ? 'Помилка зʼєднання з базою даних'
                          : 'Ошибка соединения с базой данных'}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-relaxed">
                    {adminAuthError ||
                      (lang === 'pl'
                        ? 'Sprawdź połączenie z internetem i spróbuj ponownie.'
                        : lang === 'ua'
                          ? 'Перевірте інтернет-зʼєднання та спробуйте ще раз.'
                          : 'Проверьте интернет-соединение и попробуйте снова.')}
                  </p>
                </div>
                {onRetryAdminCheck && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleRetryClick()}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>
                      {lang === 'pl'
                        ? 'Sprawdź dostęp ponownie'
                        : lang === 'ua'
                          ? 'Перевірити доступ ще раз'
                          : 'Проверить доступ ещё раз'}
                    </span>
                  </button>
                )}
              </div>
            ) : isUnauthorizedSignedIn ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{dict.admin.accessDeniedTitle}</span>
                  </div>
                  {currentUser?.email && (
                    <p className="mt-1.5 font-mono text-[11px] font-bold text-amber-950">
                      {lang === 'pl'
                        ? 'Zalogowano jako:'
                        : lang === 'ua'
                          ? 'Ви увійшли як:'
                          : 'Вы вошли как:'}{' '}
                      {currentUser.email}
                    </p>
                  )}
                  <p className="mt-1.5 leading-relaxed">{dict.admin.accessDeniedDesc}</p>
                </div>

                <div className="flex flex-col gap-2.5">
                  {onRetryAdminCheck && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleRetryClick()}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-purple-300 bg-[#F3E8FF] px-5 py-2.5 text-sm font-bold text-[#4C1D95] transition-colors hover:bg-[#E9D5FF] disabled:opacity-60"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>
                        {lang === 'pl'
                          ? 'Sprawdź dostęp ponownie'
                          : lang === 'ua'
                            ? 'Перевірити доступ ще раз'
                            : 'Проверить доступ ещё раз'}
                      </span>
                    </button>
                  )}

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

