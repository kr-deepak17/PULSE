import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import { Video, Lock, CheckCircle2, ShieldAlert, Sun, Moon, ArrowRight } from 'lucide-react';

const ResetPassword = () => {
  const { isDark, toggleTheme } = useTheme();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = (searchParams.get('token') || '').trim();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!token) {
      setErrorMsg('Reset link is missing or invalid.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post('/api/auth/reset-password', { token, password }, { timeout: 20000 });
      setDoneMsg(res.data?.message || 'Password updated successfully.');
      setTimeout(() => navigate('/login'), 2200);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Reset link is invalid or has expired.');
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
          className="frost-pill h-11 px-4 rounded-full flex items-center gap-2.5 text-[#2B1C50] dark:text-white"
        >
          <span className="w-7 h-7 rounded-full bg-[#625DF5] text-white flex items-center justify-center">
            <Video className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-extrabold tracking-tight">PULSE</span>
        </Link>
        <button type="button" onClick={toggleTheme} className="frost-pill pulse-btn-icon w-10 h-10" aria-label="Toggle theme">
          {isDark ? <Sun className="w-4 h-4 text-[#A5A1FF]" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="relative z-10 max-w-md mx-auto w-full flex-1 flex items-center justify-center py-8">
        <div className="w-full loom-card p-8 sm:p-10 space-y-6 bg-white dark:bg-[#1F143B]">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
              Choose a new password
            </h1>
            <p className="text-sm text-[#5A5472] dark:text-[#B8B2D4]">
              Updating your password will sign out all other active devices.
            </p>
          </div>

          {doneMsg && (
            <div className="p-3.5 rounded-2xl bg-[#E6F4EC] dark:bg-emerald-950/50 border border-[#C6E8D5] dark:border-emerald-800/60 flex items-start gap-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{doneMsg} Redirecting to Sign In…</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-[#FBE8E4] dark:bg-rose-950/50 border border-[#F5D0C8] dark:border-rose-800/60 flex items-center gap-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!doneMsg && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] pl-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8E87AB]" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="loom-input pl-11 pr-4 py-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] pl-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8E87AB]" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="loom-input pl-11 pr-4 py-3 text-sm"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="pulse-btn-primary w-full py-3.5 text-sm">
                {loading ? (
                  <span className="w-4 h-4 border-2 border-t-transparent border-current rounded-full animate-spin" />
                ) : (
                  <>
                    Update Password
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-[#5A5472] dark:text-[#9A93B8]">
        <Link to="/login" className="hover:underline">Back to Sign In</Link>
      </footer>
    </div>
  );
};

export default ResetPassword;
