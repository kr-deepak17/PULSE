import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import TurnstileWidget, { isTurnstileEnabled } from '../components/TurnstileWidget';
import { Video, User, Mail, Lock, Camera, ShieldAlert, ArrowRight, Sun, Moon, ArrowLeft } from 'lucide-react';

const Register = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileImage, setProfileImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');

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

    if (isTurnstileEnabled && !turnstileToken) {
      setErrorMsg('Please complete the bot verification check.');
      return;
    }

    setLoadingForm(true);

    // Build FormData payload for file uploads fallback
    const formData = new FormData();
    formData.append('fullName', fullName);
    formData.append('email', email);
    formData.append('password', password);
    if (turnstileToken) {
      formData.append('turnstileToken', turnstileToken);
    }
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
    <div className="min-h-screen relative text-[#2B1C50] dark:text-[#F4F3FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 selection:bg-[#625DF5] selection:text-white overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Top Navigation */}
      <header className="relative z-20 max-w-6xl mx-auto w-full flex items-center justify-between gap-3">
        <Link
          to="/"
          className="frost-pill h-11 px-4 rounded-full flex items-center gap-2.5 text-[#2B1C50] dark:text-white hover:bg-white dark:hover:bg-[#2B1C50] transition shrink-0"
        >
          <span className="w-7 h-7 rounded-full bg-[#625DF5] text-white flex items-center justify-center shadow-[0_0_0_3px_rgba(98,93,245,0.18)]">
            <Video className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-extrabold tracking-tight">PULSE</span>
        </Link>

        <div className="frost-pill h-11 p-1.5 rounded-full flex items-center gap-1 shrink-0">
          <Link
            to="/"
            className="pulse-btn-ghost h-8 px-3.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Home</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="pulse-btn-icon w-8 h-8"
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4 text-[#A5A1FF]" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Iconic Loom Split-Screen Registration Card */}
      <main className="relative z-10 max-w-5xl mx-auto w-full flex-1 flex items-center justify-center py-6">
        <div className="w-full loom-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left White Form Panel */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-5 bg-white dark:bg-[#1F143B]">
            <div className="space-y-1">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
                Create account
              </h2>
              <p className="text-[#5A5472] dark:text-[#B8B2D4] text-sm">
                Start hosting unlimited PULSE rooms for free.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 bg-[#FBE8E4] dark:bg-rose-950/50 border border-[#F5D0C8] dark:border-rose-800/60 rounded-2xl flex items-center gap-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div id="googleSignUpBtn" className="w-full flex justify-center" />

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#E4E1F4] dark:border-white/12 w-full" />
              <span className="bg-white dark:bg-[#1F143B] px-3 text-[11px] text-[#8E87AB] dark:text-[#9A93B8] font-semibold uppercase tracking-wider absolute">
                Or with email
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Avatar selector */}
              <div className="flex items-center gap-4 pb-1">
                <div className="relative shrink-0">
                  <div className="w-16 h-16 bg-[#EFF0FF] dark:bg-[#150D29] rounded-full border-2 border-[#D7D4FB] dark:border-white/15 overflow-hidden flex items-center justify-center">
                    {previewUrl ? (
                      <img src={previewUrl} alt="Avatar Preview" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-7 h-7 text-[#625DF5]/60 dark:text-[#A5A1FF]/70" />
                    )}
                  </div>
                  <label className="absolute bottom-0 right-0 p-1.5 bg-[#625DF5] text-white rounded-full cursor-pointer hover:bg-[#514BE0] transition shadow-md">
                    <Camera className="w-3 h-3" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="text-xs text-[#5A5472] dark:text-[#B8B2D4]">
                  <div className="font-semibold text-[#2B1C50] dark:text-white">Profile photo</div>
                  <div>Optional · JPG or PNG</div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] pl-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8E87AB]" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Deepak Kumar"
                    className="loom-input pl-11 pr-4 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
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
                    className="loom-input pl-11 pr-4 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] pl-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8E87AB]" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="loom-input pl-10 pr-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] pl-1">
                    Confirm
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8E87AB]" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="loom-input pl-10 pr-3 py-2.5 text-sm"
                    />
                  </div>
                </div>
              </div>

              <TurnstileWidget
                theme={isDark ? 'dark' : 'light'}
                onVerify={setTurnstileToken}
                onExpire={() => setTurnstileToken('')}
              />

              <p className="text-[11px] leading-relaxed text-[#5A5472] dark:text-[#B8B2D4] text-center px-1">
                By creating an account, you agree to our{' '}
                <Link to="/terms" className="text-[#625DF5] dark:text-[#A5A1FF] font-semibold hover:underline">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="text-[#625DF5] dark:text-[#A5A1FF] font-semibold hover:underline">
                  Privacy Policy
                </Link>
                . Users under 18 need parent or guardian permission.
              </p>

              <button
                type="submit"
                disabled={loadingForm}
                className="pulse-btn-primary w-full py-3.5 text-sm mt-1"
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

            <div className="text-center text-sm text-[#5A5472] dark:text-[#B8B2D4] pt-1">
              Already have an account?{' '}
              <Link to="/login" className="text-[#625DF5] dark:text-[#A5A1FF] font-bold hover:underline">
                Sign in
              </Link>
            </div>
          </div>

          {/* Right Soft Lavender Loom Brand Panel */}
          <div className="hidden lg:flex lg:col-span-6 p-12 bg-[#EFF0FF] dark:bg-[#2B1C50] border-l border-[#E4E1F4] dark:border-white/10 flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-[#1F143B] border border-[#D7D4FB] dark:border-[#625DF5]/35 text-xs font-semibold text-[#625DF5] dark:text-[#C5C2FF]">
                <span className="w-2 h-2 rounded-full bg-[#625DF5]" />
                <span>Start Free</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-[-0.03em] text-[#2B1C50] dark:text-white leading-[1.08]">
                Create your
                <br />
                <span className="text-[#625DF5] dark:text-[#A5A1FF]">PULSE workspace.</span>
              </h1>

              <p className="text-sm text-[#5A5472] dark:text-[#C5BFE2] leading-relaxed max-w-sm">
                Host meetings with waiting room approvals, synced collaborative canvas, persistent polls, Voice AI recaps, and secure file sharing in seconds.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { title: 'HD Video Calls', desc: 'No 60-min limit' },
                { title: 'Collaborative Canvas', desc: 'Real-time shared canvas' },
                { title: 'Polls & AI Recap', desc: 'Real-time alerts & notes' },
                { title: 'Host Controls', desc: 'Private host-controlled access' },
              ].map((feat, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-[#1F143B] p-4 rounded-2xl border border-[#D7D4FB]/80 dark:border-white/10 shadow-sm"
                >
                  <span className="font-bold text-xs text-[#2B1C50] dark:text-white block">{feat.title}</span>
                  <span className="text-xs text-[#5A5472] dark:text-[#B8B2D4] mt-0.5 block">{feat.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs font-medium text-[#5A5472] dark:text-[#9A93B8] space-x-3">
        <span>&copy; {new Date().getFullYear()} PULSE.</span>
        <span>·</span>
        <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
        <span>·</span>
        <Link to="/terms" className="hover:underline">Terms</Link>
      </footer>
    </div>
  );
};

export default Register;
