import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { Camera, Image as ImageIcon, MailCheck, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { auth, mapAuthError } from '../../lib/firebase';
import { setProfileMediaDriveMetadata, saveUserOnboarding } from '../../lib/firestoreApi';
import { clearLocalMedia, readFileAsDataUrl, readLocalMedia } from '../../lib/localMedia';
import { uploadPhoto, validatePhotoFile } from '../../lib/photoUpload';
import { SUPPORTED_TIMEZONES } from '../../lib/timezone';
import { isValidEmail, validatePassword } from '../../lib/validation';
import type { Language } from '../../types/models';
import { BrandMark, Button, Field, Input, Select } from '../../components/ui/Primitives';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { BackButton } from '../../components/ui/BackButton';
import { FloatingAiButton } from '../../components/ai/AiAssistant';
import { ImageCropModal } from '../../components/settings/ImageCropModal';

function AuthCardShell({
  title,
  subtitle,
  backFallback = '/',
  children,
}: {
  title: string;
  subtitle: string;
  backFallback?: string;
  children: React.ReactNode;
}) {
  const { t } = usePreferences();
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F4F7FA] px-4 py-12 text-[#102A43] dark:bg-[#050D1A] dark:text-white">
      <div className="mb-6 flex w-full max-w-md items-center justify-between gap-3">
        <BackButton fallbackTo={backFallback} />
        <Link to="/" className="text-[#102A43] dark:text-white">
          <BrandMark label={t.brand} />
        </Link>
        <span className="w-[72px]" aria-hidden="true" />
      </div>
      <div className="surface-card w-full max-w-md border border-[#DCE6EF] bg-white p-7 dark:border-[#1B3350] dark:bg-[#0C1B2E] sm:p-8">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-[#5B7186] dark:text-[#9FB3C8]">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      <FloatingAiButton mode="public" />
    </div>
  );
}

function GoogleButton({
  onClick,
  loading,
  label,
}: {
  onClick: () => void;
  loading: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="flex min-h-[44px] w-full items-center justify-center gap-3 rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#102A43] transition-colors hover:bg-neutral-50 disabled:opacity-50 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-white dark:hover:bg-[#262626]"
    >
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export function LoginPage() {
  const { t, language } = usePreferences();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const isBn = language === 'bn';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidEmail(email)) {
      setError(
        isBn
          ? 'অনুগ্রহ করে একটি সঠিক ইমেইল লিখুন।'
          : 'Please enter a valid email address.',
      );
      return;
    }
    if (!password) {
      setError(isBn ? 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।' : 'Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!cred.user.emailVerified) {
        navigate('/verify-email', { replace: true });
        return;
      }
      navigate('/app', { replace: true });
    } catch (err) {
      setError(mapAuthError(err, language));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      pushToast(isBn ? 'গুগল দিয়ে সাইন ইন সম্পন্ন।' : 'Signed in with Google.', 'success');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(mapAuthError(err, language));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell title={t.auth.signInTitle} subtitle={t.auth.signInSubtitle}>
      <GoogleButton onClick={() => void handleGoogle()} loading={loading} label={t.auth.continueGoogle} />

      <div className="my-5 flex items-center gap-3 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200 dark:bg-[#262626]" />
        <span>{t.auth.orEmail}</span>
        <span className="h-px flex-1 bg-neutral-200 dark:bg-[#262626]" />
      </div>

      <form onSubmit={(e) => void handleEmailSignIn(e)} className="space-y-4">
        <Field label={t.auth.email} htmlFor="login-email">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            required
          />
        </Field>
        <Field label={t.auth.password} htmlFor="login-password">
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-semibold hover:underline">
            {t.auth.forgotLink}
          </Link>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" variant="lime" size="lg" className="w-full" disabled={loading}>
          {loading ? t.common.loading : t.nav.signIn}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-neutral-600 dark:text-neutral-400">
        {t.auth.noAccount}{' '}
        <Link to="/register" className="font-bold text-[#1565C0] hover:underline dark:text-[#29B6F6]">
          {t.nav.getStarted}
        </Link>
      </p>
    </AuthCardShell>
  );
}

export function RegisterPage() {
  const { t, language } = usePreferences();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const isBn = language === 'bn';

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!displayName.trim()) {
      setError(isBn ? 'আপনার নাম লিখুন।' : 'Display name is required.');
      return;
    }
    if (!isValidEmail(email)) {
      setError(isBn ? 'অনুগ্রহ করে একটি সঠিক ইমেইল লিখুন।' : 'Please enter a valid email address.');
      return;
    }
    const passError = validatePassword(password);
    if (passError) {
      setError(passError);
      return;
    }

    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: displayName.trim() });
      await sendEmailVerification(cred.user);
      pushToast(t.auth.verifySent, 'success');
      navigate('/verify-email', { replace: true });
    } catch (err) {
      setError(mapAuthError(err, language));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      pushToast(isBn ? 'গুগল অ্যাকাউন্ট যাচাই সম্পন্ন।' : 'Google account authenticated.', 'success');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(mapAuthError(err, language));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell
      title={t.auth.registerTitle}
      subtitle={t.auth.registerSubtitle}
      backFallback="/login"
    >
      <GoogleButton onClick={() => void handleGoogle()} loading={loading} label={t.auth.continueGoogle} />

      <div className="my-5 flex items-center gap-3 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200 dark:bg-[#262626]" />
        <span>{t.auth.orEmail}</span>
        <span className="h-px flex-1 bg-neutral-200 dark:bg-[#262626]" />
      </div>

      <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
        <Field label={t.auth.displayName} htmlFor="reg-name">
          <Input
            id="reg-name"
            type="text"
            autoComplete="name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={100}
            required
          />
        </Field>
        <Field label={t.auth.email} htmlFor="reg-email">
          <Input
            id="reg-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field
          label={t.auth.password}
          htmlFor="reg-password"
          hint={
            isBn
              ? 'অন্তত ৮ অক্ষরের, অক্ষর ও সংখ্যা মিশিয়ে।'
              : 'Minimum 8 characters with letters and numbers.'
          }
        >
          <PasswordInput
            id="reg-password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>

        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" variant="lime" size="lg" className="w-full" disabled={loading}>
          {loading ? t.common.loading : t.landing.ctaPrimary}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-neutral-600 dark:text-neutral-400">
        {t.auth.haveAccount}{' '}
        <Link to="/login" className="font-bold text-[#1565C0] hover:underline dark:text-[#29B6F6]">
          {t.nav.signIn}
        </Link>
      </p>
    </AuthCardShell>
  );
}

export function ForgotPasswordPage() {
  const { t, language } = usePreferences();
  const isBn = language === 'bn';
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidEmail(email)) {
      setError(isBn ? 'অনুগ্রহ করে একটি সঠিক ইমেইল লিখুন।' : 'Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSent(true);
    } catch (err) {
      setError(mapAuthError(err, language));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell
      title={t.auth.forgotTitle}
      subtitle={t.auth.forgotSubtitle}
      backFallback="/login"
    >
      {sent ? (
        <div className="space-y-4">
          <p className="rounded-2xl bg-[#0F7A46]/10 px-4 py-3 text-sm font-semibold text-[#0F7A46] dark:bg-[#32D583]/20 dark:text-[#32D583]">
            {t.auth.resetSent}
          </p>
          <Link to="/login" className="block">
            <Button variant="lime" className="w-full">
              {t.nav.signIn}
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Field label={t.auth.email} htmlFor="reset-email">
            <Input
              id="reset-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          {error && (
            <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="lime" size="lg" className="w-full" disabled={loading}>
            {loading ? t.common.loading : t.auth.sendResetBtn}
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}

export function VerifyEmailPage() {
  const { t, language } = usePreferences();
  const { user, refreshAuthState } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (user?.emailVerified) {
      navigate('/app', { replace: true });
    }
  }, [user, navigate]);

  const handleResend = async () => {
    if (!auth.currentUser || cooldown > 0) return;
    setLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setCooldown(45);
      pushToast(t.auth.verifySent, 'success');
    } catch (err) {
      pushToast(mapAuthError(err, language), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const verified = await refreshAuthState();
      if (verified) {
        pushToast(
          language === 'bn' ? 'ইমেইল যাচাই সম্পন্ন। সময়মতো-তে স্বাগতম।' : 'Email verified. Welcome to সময়মতো.',
          'success',
        );
        navigate('/app', { replace: true });
      } else {
        pushToast(
          language === 'bn'
            ? 'ইমেইল এখনো যাচাই হয়নি। আপনার ইনবক্সের লিংকে ক্লিক করুন।'
            : 'Email is not verified yet. Please click the link sent to your inbox.',
          'info',
        );
      }
    } catch (err) {
      pushToast(mapAuthError(err, language), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell title={t.auth.verifyTitle} subtitle={t.auth.verifySubtitle}>
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl bg-neutral-100 p-4 text-sm dark:bg-[#1B1B1B]">
          <MailCheck className="h-5 w-5 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
          <span className="truncate font-mono text-xs">{user?.email || 'No active session'}</span>
        </div>

        <Button
          variant="lime"
          size="lg"
          className="w-full"
          disabled={loading}
          onClick={() => void handleRefresh()}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t.auth.refreshVerifyBtn}
        </Button>

        <Button
          variant="secondary"
          className="w-full"
          disabled={loading || cooldown > 0 || !user}
          onClick={() => void handleResend()}
        >
          {cooldown > 0 ? `${t.auth.resendBtn} (${cooldown}s)` : t.auth.resendBtn}
        </Button>

        <button
          type="button"
          onClick={async () => {
            await signOut(auth);
            navigate('/login', { replace: true });
          }}
          className="block w-full text-center text-xs font-semibold text-neutral-500 hover:text-[#102A43] dark:hover:text-white"
        >
          {t.nav.signOut}
        </button>
      </div>
    </AuthCardShell>
  );
}

export function ProfileSetupPage() {
  const { t, theme, language, timezone, setLanguage, setTimezone } = usePreferences();
  const { user, account, refreshUserData } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(
    account?.displayName || user?.displayName || '',
  );
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [localPhoto, setLocalPhoto] = useState<string | null>(
    () => readLocalMedia(user?.uid, 'profile_photo')?.dataUrl ?? null,
  );
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState('profile-photo.jpg');
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [langChoice, setLangChoice] = useState<Language>(language);
  const [tzChoice, setTzChoice] = useState(timezone);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const isBn = langChoice === 'bn';

  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validationErr = validatePhotoFile(file, isBn);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCropFileName(file.name);
      setCropSrc(dataUrl);
    } catch {
      setError(isBn ? 'ছবিটি পড়া যায়নি।' : 'Could not read image file.');
    }
  };

  const persist = async (skipOptional: boolean) => {
    setError('');
    if (!displayName.trim()) {
      setError(isBn ? 'প্রদর্শিত নাম আবশ্যক।' : 'Display name is required.');
      return;
    }
    setSaving(true);
    try {
      await saveUserOnboarding({
        displayName: displayName.trim(),
        photoUrl: '',
        language: langChoice,
        theme,
        timezone: tzChoice,
        phone: skipOptional ? '' : phone.trim(),
        dateOfBirth: skipOptional ? '' : dateOfBirth.trim(),
      });
      if (skipOptional && user?.uid) {
        clearLocalMedia(user.uid, 'profile_photo');
        setLocalPhoto(null);
      }
      setLanguage(langChoice);
      setTimezone(tzChoice);
      await refreshUserData();
      pushToast(isBn ? 'প্রোফাইল সংরক্ষিত হয়েছে।' : 'Profile saved.', 'success');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'প্রোফাইল সংরক্ষণ করা যায়নি।'
            : 'Could not save profile.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthCardShell title={t.auth.setupTitle} subtitle={t.auth.setupSubtitle}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void persist(false);
        }}
        className="space-y-4"
      >
        <Field label={`${t.auth.displayName} *`} htmlFor="setup-name">
          <Input
            id="setup-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={100}
            required
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t.auth.languageLabel} htmlFor="setup-lang">
            <Select
              id="setup-lang"
              value={langChoice}
              onChange={(e) => setLangChoice(e.target.value as Language)}
            >
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </Select>
          </Field>
          <Field label={t.auth.timezoneLabel} htmlFor="setup-tz">
            <Select
              id="setup-tz"
              value={tzChoice}
              onChange={(e) => setTzChoice(e.target.value)}
            >
              {SUPPORTED_TIMEZONES.map((z) => (
                <option key={z.value} value={z.value}>
                  {z.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label={t.auth.phoneOpt} htmlFor="setup-phone">
          <Input
            id="setup-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={32}
            placeholder="+880 1..."
          />
        </Field>
        <Field label={t.auth.dobOpt} htmlFor="setup-dob">
          <Input
            id="setup-dob"
            type="date"
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
          />
        </Field>

        {/* Profile photo upload + square crop (stored locally until Drive is connected in Settings) */}
        <div className="rounded-2xl border border-[#DCE6EF] bg-[#F4F7FA]/75 p-4 dark:border-[#1B3350] dark:bg-[#050D1A]/60">
          <p className="text-xs font-bold text-[#102A43] dark:text-white">
            {t.auth.photoOpt}
          </p>
          <div className="mt-3 flex items-center gap-3.5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#DCE6EF] bg-[#FFFFFF] dark:border-[#1B3350] dark:bg-[#0C1B2E]">
              {localPhoto ? (
                <img
                  src={localPhoto}
                  alt={isBn ? 'প্রোফাইল ছবির প্রিভিউ' : 'Profile photo preview'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImageIcon className="h-6 w-6 text-[#5B7186] dark:text-[#9FB3C8]" aria-hidden="true" />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoPicked(e)}
                className="sr-only"
                aria-label={isBn ? 'প্রোফাইল ছবি আপলোড করুন' : 'Upload profile photo'}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => photoInputRef.current?.click()}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {localPhoto
                    ? isBn
                      ? 'ছবি বদলান'
                      : 'Change photo'
                    : isBn
                      ? 'ছবি আপলোড করুন'
                      : 'Upload photo'}
                </span>
              </Button>
              {localPhoto && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearLocalMedia(user?.uid, 'profile_photo');
                    setLocalPhoto(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                  <span>{isBn ? 'সরান' : 'Remove'}</span>
                </Button>
              )}
            </div>
          </div>
          <p className="mt-2.5 text-[11px] leading-[1.45] text-[#5B7186] dark:text-[#9FB3C8]">
            {isBn
              ? 'ঐচ্ছিক। ছবিটি স্বয়ংক্রিয়ভাবে ছোট ও অপটিমাইজ করে আপাতত এই ডিভাইসে রাখা হবে।'
              : 'Optional. Your photo is optimized automatically and saved on this device for now.'}
          </p>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" variant="lime" size="lg" className="w-full" disabled={saving}>
          {saving ? t.common.loading : t.auth.saveAndContinue}
        </Button>

        <Button
          variant="ghost"
          className="w-full"
          disabled={saving}
          onClick={() => void persist(true)}
        >
          {t.auth.skipOptional}
        </Button>
      </form>

      <ImageCropModal
        open={Boolean(cropSrc)}
        imageSrc={cropSrc}
        fileName={cropFileName}
        isBn={isBn}
        onCancel={() => setCropSrc(null)}
        onConfirm={(cropped) => {
          setCropSrc(null);
          const placeholder = new File([], cropped.fileName, { type: cropped.mimeType });
          void uploadPhoto(placeholder, 'profile_photo', {
            uid: user?.uid,
            preProcessed: cropped,
          })
            .then(async (result) => {
              setLocalPhoto(result.url);
              if (result.storage === 'remote' && result.key) {
                await setProfileMediaDriveMetadata({
                  profilePhotoObjectKey: result.key,
                  profilePhotoFileName: result.fileName,
                }).catch(() => {});
              }
            })
            .catch(() => {
              setError(
                isBn
                  ? 'এই ডিভাইসে ছবিটি সংরক্ষণ করা যায়নি।'
                  : 'Could not save photo on this device.',
              );
            });
        }}
      />
    </AuthCardShell>
  );
}
