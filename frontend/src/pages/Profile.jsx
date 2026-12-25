import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import { 
  ArrowLeft, Mail, Calendar, Settings, ShieldCheck, 
  BarChart2, Edit3, Camera, Save, X, User, Lock, Sun, Moon 
} from 'lucide-react';

const Profile = () => {
  const { user, setUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);

  // Edit form states
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchMeetings = async () => {
      try {
        const res = await axios.get('/api/meetings');
        if (res.data.success) {
          setMeetings(res.data.meetings);
        }
      } catch (err) {
        console.error('Failed to load meetings list for statistics', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMeetings();
  }, []);

  const totalMeetings = meetings.length;
  const hostedMeetings = meetings.filter(m => m.host?._id === user?._id).length;
  const joinedMeetings = totalMeetings - hostedMeetings;

  const joinDateStr = user?.createdAt 
    ? new Date(user.createdAt).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' }) 
    : 'June 20, 2026';

  const handleStartEdit = () => {
    setFullName(user?.fullName || '');
    setEmail(user?.email || '');
    setPassword('');
    setSelectedFile(null);
    setPreviewUrl(user?.profileImage || '');
    setSubmitError('');
    setSubmitSuccess('');
    setIsEditing(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSubmitError('');
    setSubmitSuccess('');

    const formData = new FormData();
    formData.append('fullName', fullName);
    formData.append('email', email);
    if (password) {
      formData.append('password', password);
    }
    if (currentPassword) {
      formData.append('currentPassword', currentPassword);
    }
    if (selectedFile) {
      formData.append('profileImage', selectedFile);
    }

    try {
      const res = await axios.put('/api/auth/profile', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (res.data.success) {
        setUser(res.data.user);
        setSubmitSuccess('Profile updated successfully!');
        setIsEditing(false);
        // Clear success notification after 3 seconds
        setTimeout(() => setSubmitSuccess(''), 3000);
      }
    } catch (err) {
      console.error(err);
      setSubmitError(err.response?.data?.message || 'Failed to update profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen relative text-[#1a1932] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#0c1324] overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Sharp Architectural Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1a1932]/12 dark:border-white/10 bg-[#e7eaf6]/80 dark:bg-[#070c18]/80 backdrop-blur-xl transition-colors duration-700">
        <div className="max-w-5xl mx-auto w-full px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#3d3969] dark:text-amber-300 hover:opacity-80 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Workspace</span>
          </button>

          <span className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#5e6284] dark:text-slate-400">
            Account / Settings
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            className={`w-9 h-9 rounded-lg border transition-all duration-300 flex items-center justify-center ${
              isDark
                ? 'border-amber-400/40 text-amber-300 hover:bg-amber-400/15'
                : 'border-[#1a1932]/15 text-[#3d3969] hover:bg-white/60'
            }`}
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Open Editorial Profile Layout */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-5 sm:px-8 py-12 space-y-12 animate-fade-slide">
        {submitSuccess && (
          <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold uppercase tracking-wider">
            ✓ {submitSuccess}
          </div>
        )}
        {submitError && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 font-mono text-xs font-bold">
            {submitError}
          </div>
        )}

        {/* Top Identity Section (NO rounded card box!) */}
        <section className="pb-10 border-b border-[#1a1932]/15 dark:border-white/15">
          {!isEditing ? (
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-7">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-[#1a1932]/20 dark:border-amber-400/40 bg-[#0c1324] shrink-0">
                  <img
                    src={user?.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'}
                    alt={user?.fullName}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="font-mono text-[10px] font-bold tracking-[0.22em] uppercase text-[#4f4b86] dark:text-amber-300 flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {user?.role === 'admin' ? 'Administrator' : 'Verified Member'}
                  </div>
                  <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] leading-none">
                    {user?.fullName}
                  </h1>
                  <div className="flex flex-wrap items-center gap-5 font-mono text-xs text-[#5e6284] dark:text-slate-400 pt-1">
                    <span className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#3d3969] dark:text-amber-300" />
                      {user?.email}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#3d3969] dark:text-amber-300" />
                      Joined {joinDateStr}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleStartEdit}
                className="self-start md:self-end px-6 py-3 rounded-xl bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#0c1324] font-mono text-xs font-bold uppercase tracking-wider transition flex items-center gap-2 shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Profile
              </button>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-8">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="font-mono text-[10px] font-bold tracking-[0.22em] uppercase text-[#4f4b86] dark:text-amber-300">
                    Configuration
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
                    <Settings className="w-5 h-5 text-[#3d3969] dark:text-amber-400" />
                    Update Account Details
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-lg border border-[#1a1932]/20 dark:border-white/15 font-mono text-[11px] font-bold uppercase tracking-wider hover:bg-black/5 dark:hover:bg-white/10 transition flex items-center gap-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>

              <div className="flex flex-col md:flex-row items-start gap-10">
                <div className="relative group w-28 h-28 rounded-2xl overflow-hidden border border-[#1a1932]/20 dark:border-amber-400/40 bg-[#0c1324] shrink-0">
                  <img
                    src={previewUrl || 'https://ui-avatars.com/api/?name=User&background=3d3969&color=fff&size=200'}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                  <label className="absolute inset-0 bg-[#050914]/75 flex flex-col items-center justify-center gap-1 cursor-pointer opacity-0 group-hover:opacity-100 transition">
                    <Camera className="w-5 h-5 text-white" />
                    <span className="font-mono text-[9px] uppercase font-bold text-amber-300 tracking-wider">Change</span>
                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>

                <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400 block">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full py-2.5 bg-transparent border-b-2 border-[#1a1932]/25 dark:border-white/25 focus:border-[#3d3969] dark:focus:border-amber-400 text-sm font-semibold outline-none transition"
                      placeholder="Enter full name"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400 block">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full py-2.5 bg-transparent border-b-2 border-[#1a1932]/25 dark:border-white/25 focus:border-[#3d3969] dark:focus:border-amber-400 text-sm font-semibold outline-none transition"
                      placeholder="Enter email address"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400 block">
                      Current Password (for email/pass change)
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full py-2.5 bg-transparent border-b-2 border-[#1a1932]/25 dark:border-white/25 focus:border-[#3d3969] dark:focus:border-amber-400 text-sm font-mono outline-none transition"
                      placeholder="••••••••"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400 block">
                      New Password (optional)
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full py-2.5 bg-transparent border-b-2 border-[#1a1932]/25 dark:border-white/25 focus:border-[#3d3969] dark:focus:border-amber-400 text-sm font-mono outline-none transition"
                      placeholder="Leave blank to keep"
                      minLength="6"
                    />
                  </div>

                  <div className="sm:col-span-2 flex justify-end gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-6 py-3 rounded-xl border border-[#1a1932]/20 dark:border-white/15 font-mono text-xs font-bold uppercase tracking-wider hover:bg-black/5 dark:hover:bg-white/10 transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex items-center gap-2 px-7 py-3 rounded-xl bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#0c1324] font-mono text-xs font-bold uppercase tracking-wider transition disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </section>

        {/* Open 3-Column Telemetry Stats Strip */}
        <section className="space-y-6">
          <div className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#4f4b86] dark:text-amber-300 flex items-center gap-2">
            <BarChart2 className="w-4 h-4" />
            Meeting Stats
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 border-y border-[#1a1932]/15 dark:border-white/15 divide-y sm:divide-y-0 sm:divide-x divide-[#1a1932]/15 dark:divide-white/15">
            {[
              { count: totalMeetings, label: 'Total Calls Logged', desc: 'All conference events', color: 'text-[#3d3969] dark:text-amber-400' },
              { count: hostedMeetings, label: 'Meetings Hosted', desc: 'Meeting rooms created by you', color: 'text-emerald-600 dark:text-emerald-400' },
              { count: joinedMeetings, label: 'Meetings Joined', desc: 'Meeting rooms joined by code', color: 'text-indigo-600 dark:text-sky-400' },
            ].map((stat) => (
              <div key={stat.label} className="py-8 sm:px-8 first:sm:pl-0 last:sm:pr-0 space-y-1.5">
                <div className={`font-mono text-5xl font-bold tracking-tight tabular-nums ${stat.color}`}>
                  {loading ? '—' : String(stat.count).padStart(2, '0')}
                </div>
                <div className="text-sm font-bold pt-1">{stat.label}</div>
                <div className="text-xs text-[#5e6284] dark:text-slate-400">{stat.desc}</div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default Profile;
