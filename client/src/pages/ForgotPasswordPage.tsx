import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendPasswordResetEmail } from 'firebase/auth';
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Mail, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { useToast } from '../context/ToastContext';

export function ForgotPasswordPage() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [method, setMethod] = useState<'firebase' | 'otp'>('otp');
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState<'request' | 'firebase-sent' | 'otp' | 'reset' | 'done'>('request');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const sendOtp = async (targetEmail: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail }),
      });
      toast('OTP sent', 'success', res.message);
      setOtpDigits(['', '', '', '', '', '']);
      setCooldown(30);
      setStep('otp');
      window.setTimeout(() => inputRefs.current[0]?.focus(), 50);
    } catch (err: any) {
      toast('Could not send OTP', 'error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (method === 'firebase' && auth) {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        toast('Reset email sent', 'success', `Check ${cleanEmail} for your Firebase password reset link.`);
        setStep('firebase-sent');
      } catch (err: any) {
        toast('Could not send reset email', 'error', err.message);
      } finally {
        setLoading(false);
      }
      return;
    }
    await sendOtp(cleanEmail);
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      inputRefs.current[Math.min(chars.length, 5)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const otp = otpDigits.join('');
    if (!/^\d{6}$/.test(otp)) {
      toast('Invalid code', 'error', 'Please enter the 6-digit OTP code.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ verified: boolean; resetToken: string; message: string }>(
        '/api/auth/verify-otp',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), otp }),
        }
      );
      setResetToken(res.resetToken);
      toast('OTP verified', 'success', res.message);
      setStep('reset');
    } catch (err: any) {
      toast('Verification failed', 'error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast('Password too short', 'error', 'Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast('Mismatch', 'error', 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      toast('Password updated', 'success', res.message);
      setStep('done');
    } catch (err: any) {
      toast('Reset failed', 'error', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-obsidian-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-obsidian-900 p-8 shadow-2xl">
        <Link to="/" className="inline-flex items-center gap-2 mb-6">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-lg">Strata</span>
        </Link>

        <h1 className="font-display font-bold text-2xl">Reset your password</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {step === 'request' &&
            (method === 'firebase'
              ? 'Enter your email address to receive a Firebase password reset email.'
              : 'Enter your email address to receive a 6-digit verification OTP.')}
          {step === 'firebase-sent' && `Check ${email} (Inbox or Spam) for your Firebase reset link.`}
          {step === 'otp' && `Enter the 6-digit OTP sent to ${email}.`}
          {step === 'reset' && 'OTP verified! Choose a new password for your workspace.'}
          {step === 'done' && 'Your password has been successfully updated.'}
        </p>

        {step === 'request' && (
          <form onSubmit={handleRequest} className="mt-6 space-y-4">
            {isFirebaseConfigured && (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.04] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMethod('firebase')}
                  className={`rounded-lg py-2 transition ${method === 'firebase' ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
                >
                  Firebase Email
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('otp')}
                  className={`rounded-lg py-2 transition ${method === 'otp' ? 'bg-white dark:bg-obsidian-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
                >
                  6-Digit SMTP OTP
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow disabled:opacity-50"
            >
              {loading ? 'Sending...' : method === 'firebase' ? 'Send Firebase Reset Email' : 'Send 6-Digit OTP'}{' '}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {step === 'firebase-sent' && (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow"
            >
              Return to Sign In
            </button>
          </div>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
            <div className="grid grid-cols-6 gap-2">
              {otpDigits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => { inputRefs.current[index] = el; }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  aria-label={`OTP digit ${index + 1}`}
                  className="h-12 text-center font-mono text-lg font-bold rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? 'Verifying...' : 'Verify OTP'}
            </button>

            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <button type="button" onClick={() => setStep('request')} className="hover:text-slate-800 dark:hover:text-white">
                Change email
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={() => sendOtp(email.trim())}
                className="inline-flex items-center gap-1.5 font-semibold text-indigo-500 disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">New Password (min 6 characters)</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Confirm Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-glow"
            >
              Return to Sign In
            </button>
          </div>
        )}

        <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </Link>
      </div>
    </div>
  );
}
