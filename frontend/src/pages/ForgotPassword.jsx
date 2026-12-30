import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import TurnstileWidget, { isTurnstileEnabled } from '../components/TurnstileWidget';
import { Video, Mail, ArrowLeft, CheckCircle2, ShieldAlert, Sun, Moon, ArrowRight } from 'lucide-react';

const ForgotPassword = () => {
  const { isDark, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setMessage('');

    if (!email.trim()) {
      setErrorMsg('Please enter your email address.');
      return;
    }
    if (isTurnstileEnabled && !turnstileToken) {
      setErrorMsg('Please complete the bot verification check.');
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(
        '/api/auth/forgot-password',
        { email: email.trim(), turnstileToken },
        { timeout: 20000 }
      );
      setMessage(res.data?.message || 'If an account exists for that email, a password reset link has been sent.');
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Could not process request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative text-[#2B1C50] dark:text-[#F4F3FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      <header className="relative z-20 max-w-5xl mx-auto w-full flex items-center justify-between gap-3">
        <Link
          to="/"
          className="frost-pill h-11 px-4 rounded-full flex items-center gap-2.5 text-[#2B1C50] dark:text-white hover:bg-white dark:hover:bg-[#2B1C50] transition"
        >
          <span className="w-7 h-7 rounded-full bg-[#625DF5] text-white flex items-center justify-center">
            <Video className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-extrabold tracking-tight">PULSE</span>
        </Link>

        <div className="frost-pill h-11 p-1.5 rounded-full flex items-center gap-1">
          <Link to="/login" className="pulse-btn-ghost h-8 px-3.5 text-xs">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </Link>
          <button type="button" onClick={toggleTheme} className="pulse-btn-icon w-8 h-8" aria-label="Toggle theme">
            {isDark ? <Sun className="w-4 h-4 text-[#A5A1FF]" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-md mx-auto w-full flex-1 flex items-center justify-center py-8">
        <div className="w-full loom-card p-8 sm:p-10 space-y-6 bg-white dark:bg-[#1F143B]">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
              Reset password
            </h1>
            <p className="text-sm text-[#5A5472] dark:text-[#B8B2D4]">
              Enter your account email. If an account exists, we&apos;ll send a 15-minute single-use reset link.
            </p>
          </div>

          {message && (
            <div className="p-3.5 rounded-2xl bg-[#E6F4EC] dark:bg-emerald-950/50 border border-[#C6E8D5] dark:border-emerald-800/60 flex items-start gap-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{message}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-[#FBE8E4] dark:bg-rose-950/50 border border-[#F5D0C8] dark:border-rose-800/60 flex items-center gap-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] pl-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8E87AB]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="loom-input pl-11 pr-4 py-3 text-sm"
                />
              </div>
            </div>

            <TurnstileWidget
              theme={isDark ? 'dark' : 'light'}
              onVerify={setTurnstileToken}
              onExpire={() => setTurnstileToken('')}
            />

            <button type="submit" disabled={loading} className="pulse-btn-primary w-full py-3.5 text-sm">
              {loading ? (
                <span className="w-4 h-4 border-2 border-t-transparent border-current rounded-full animate-spin" />
              ) : (
                <>
                  Send Reset Link
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <p className="text-center text-xs text-[#5A5472] dark:text-[#B8B2D4]">
            Signed up with Google?{' '}
            <Link to="/login" className="text-[#625DF5] dark:text-[#A5A1FF] font-bold hover:underline">
              Use Google Sign-In instead
            </Link>
          </p>
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-[#5A5472] dark:text-[#9A93B8] space-x-3">
        <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
        <span>·</span>
        <Link to="/terms" className="hover:underline">Terms</Link>
      </footer>
    </div>
  );
};

export default ForgotPassword;
