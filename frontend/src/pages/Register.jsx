import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import { Video, User, Mail, Lock, Camera, ShieldAlert, ArrowRight, Sun, Moon, ArrowLeft } from 'lucide-react';

const Register = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileImage, setProfileImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [loadingForm, setLoadingForm] = useState(false);

  const { register, loginWithGoogle } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleGoogleCallback = async (response) => {
    setErrorMsg('');
    setLoadingForm(true);
    const result = await loginWithGoogle(response.credential);
    setLoadingForm(false);

    if (result && result.success) {
      navigate('/dashboard');
    } else {
      setErrorMsg(result?.message || 'Google Sign-in failed. Please try again.');
    }
  };

  // Wake up Render free-tier backend silently while user views the Register page
  useEffect(() => {
    axios.get('/api/health').catch(() => {});
  }, []);

  useEffect(() => {
    const initializeGoogle = () => {
      const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
      const btnContainer = document.getElementById('googleSignUpBtn');
      if (window.google && clientId && btnContainer) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleGoogleCallback,
        });

        btnContainer.innerHTML = '';
        window.google.accounts.id.renderButton(btnContainer, {
          theme: isDark ? 'filled_black' : 'outline',
          size: 'large',
          width: '100%',
          shape: 'pill',
        });
      }
    };

    initializeGoogle();

    const interval = setInterval(() => {
      if (window.google) {
        initializeGoogle();
        clearInterval(interval);
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isDark]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setProfileImage(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!fullName || !email || !password || !confirmPassword) {
      setErrorMsg('Please fill in all required fields.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoadingForm(true);

    // Build FormData payload for file uploads fallback
    const formData = new FormData();
    formData.append('fullName', fullName);
    formData.append('email', email);
    formData.append('password', password);
    if (profileImage) {
      formData.append('profileImage', profileImage);
    }

    const result = await register(formData);
    setLoadingForm(false);

    if (result && result.success) {
      navigate('/dashboard');
    } else {
      setErrorMsg(result?.message || 'Registration failed. Try again.');
    }
  };

  return (
    <div className="min-h-screen relative text-[#262544] dark:text-slate-100 flex flex-col justify-between p-4 sm:p-6 lg:p-8 selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#11172a] overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Top Floating Pill Navigation */}
      <header className="relative z-20 max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
        <Link
          to="/"
          className="frost-pill px-4 py-2.5 rounded-full flex items-center gap-2.5 text-[#262544] dark:text-white hover:bg-white dark:hover:bg-[#101a33]/80 transition shrink-0"
        >
          <span className="w-7 h-7 rounded-full bg-[#3d3969] dark:bg-gradient-to-br dark:from-amber-300 dark:to-amber-500 text-white dark:text-[#11172a] flex items-center justify-center shadow-sm transition-colors duration-500">
            <Video className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-extrabold tracking-tight">PULSE</span>
        </Link>

        <div className="frost-pill p-1.5 rounded-full flex items-center gap-1 shrink-0">
          <Link
            to="/"
            className="px-3.5 py-2 rounded-full text-xs font-semibold text-[#2e2c52] dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 transition flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Home</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 ${
              isDark
                ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40 shadow-[0_0_14px_rgba(251,191,36,0.35)] hover:bg-amber-400/30'
                : 'text-[#4a4c73] hover:bg-white/80'
            }`}
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Centered Split Composition */}
      <main className="relative z-10 max-w-6xl mx-auto w-full flex-1 flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-10 py-6">
        {/* Left Floating Copy (desktop) */}
        <div className="hidden lg:flex flex-col space-y-6 max-w-md">
          <div className="flex items-center gap-3 text-[11px] font-bold tracking-[0.22em] text-white/90 dark:text-amber-200/90 uppercase drop-shadow-sm transition-colors duration-500">
            <span>Start Free</span>
            <span className="w-12 h-px bg-white/60 dark:bg-amber-300/50" />
          </div>

          <h1 className="text-4xl xl:text-5xl font-bold tracking-tight text-white leading-[1.08] drop-shadow-[0_4px_24px_rgba(32,34,64,0.32)] dark:drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)]">
            Create Your
            <br />
            PULSE Workspace.
          </h1>

          <p className="text-white/90 dark:text-slate-200/90 text-sm leading-relaxed drop-shadow-sm">
            Host meetings with waiting room approvals, synced collaborative canvas, persistent polls, and secure file sharing in seconds.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { title: 'HD Video Calls', desc: 'Crystal-clear HD video' },
              { title: 'Collaborative Canvas', desc: 'Real-time shared canvas' },
              { title: 'Polls & Chat', desc: 'Real-time alerts' },
              { title: 'Host Controls', desc: 'Private host-controlled access' },
            ].map((feat, idx) => (
              <div key={idx} className="frost-card-tinted p-3.5 rounded-2xl text-white">
                <span className="font-bold text-[11px] block">{feat.title}</span>
                <span className="text-[10px] text-white/75 mt-0.5 block">{feat.desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Floating Frosted Form Card */}
        <div className="max-w-md w-full frost-card p-7 sm:p-8 rounded-[32px] space-y-5 animate-fade-in">
          <div className="flex flex-col items-center text-center space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-[#232240] dark:text-white">Create Account</h2>
            <p className="text-[#6f7293] dark:text-slate-300 text-xs">Join PULSE and collaborate in real time</p>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50/90 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-2xl flex items-center gap-2.5 text-xs text-red-600 dark:text-red-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Avatar selector */}
            <div className="flex flex-col items-center space-y-1.5">
              <div className="relative group">
                <div className="w-20 h-20 bg-[#f3f5fc] dark:bg-[#070c1a]/80 rounded-full border-2 border-white dark:border-white/20 overflow-hidden shadow-md flex items-center justify-center">
                  {previewUrl ? (
                    <img src={previewUrl} alt="Avatar Preview" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-8 h-8 text-[#8286a6] dark:text-slate-400" />
                  )}
                </div>
                <label className="absolute bottom-0 right-0 p-1.5 bg-[#3d3969] dark:bg-amber-400 text-white dark:text-[#11172a] rounded-full cursor-pointer hover:scale-110 transition shadow-md">
                  <Camera className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>
              </div>
              <span className="text-[10px] text-[#6f7293] dark:text-slate-400 font-medium">Profile photo (optional)</span>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 tracking-wider uppercase pl-1">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Deepak Kumar"
                  className="w-full pl-11 pr-4 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 text-xs text-[#262544] dark:text-white rounded-full focus:outline-none focus:ring-2 focus:ring-[#3d3969]/25 dark:focus:ring-amber-400/30 focus:border-[#3d3969] dark:focus:border-amber-400/60 transition placeholder-[#8286a6] dark:placeholder-slate-400"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 tracking-wider uppercase pl-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-11 pr-4 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 text-xs text-[#262544] dark:text-white rounded-full focus:outline-none focus:ring-2 focus:ring-[#3d3969]/25 dark:focus:ring-amber-400/30 focus:border-[#3d3969] dark:focus:border-amber-400/60 transition placeholder-[#8286a6] dark:placeholder-slate-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 tracking-wider uppercase pl-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 text-xs text-[#262544] dark:text-white rounded-full focus:outline-none focus:ring-2 focus:ring-[#3d3969]/25 dark:focus:ring-amber-400/30 focus:border-[#3d3969] dark:focus:border-amber-400/60 transition placeholder-[#8286a6] dark:placeholder-slate-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 tracking-wider uppercase pl-1">
                  Confirm
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 text-xs text-[#262544] dark:text-white rounded-full focus:outline-none focus:ring-2 focus:ring-[#3d3969]/25 dark:focus:ring-amber-400/30 focus:border-[#3d3969] dark:focus:border-amber-400/60 transition placeholder-[#8286a6] dark:placeholder-slate-400"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loadingForm}
              className="w-full py-3 bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-xs font-semibold rounded-full transition shadow-lg dark:shadow-[0_10px_28px_rgba(251,191,36,0.28)] disabled:opacity-50 flex items-center justify-center gap-1.5 text-white dark:text-[#11172a]"
            >
              {loadingForm ? (
                <span className="w-4 h-4 border-2 border-t-transparent border-current rounded-full animate-spin" />
              ) : (
                <>
                  Create Account
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#262544]/10 dark:border-white/15 w-full" />
            <span className="bg-white/95 dark:bg-[#111930] border border-[#262544]/10 dark:border-white/15 rounded-full px-3 py-0.5 text-[10px] text-[#6f7293] dark:text-slate-300 font-semibold tracking-wider uppercase absolute">
              Or continue with
            </span>
          </div>

          <div id="googleSignUpBtn" className="w-full flex justify-center" />

          <div className="text-center text-xs text-[#5e6284] dark:text-slate-300 border-t border-[#262544]/10 dark:border-white/10 pt-3.5">
            Already have an account?{' '}
            <Link to="/login" className="text-[#3d3969] dark:text-amber-300 font-bold hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </main>

      <footer className="relative z-10 text-center text-[11px] font-medium text-white/80 dark:text-slate-400">
        &copy; {new Date().getFullYear()} PULSE. All rights reserved.
      </footer>
    </div>
  );
};

export default Register;
