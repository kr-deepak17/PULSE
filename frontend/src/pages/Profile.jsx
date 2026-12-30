import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import { 
  ArrowLeft, Mail, Calendar, Settings, ShieldCheck, 
  BarChart2, Edit3, Camera, Save, X, User, Lock, Sun, Moon, Trash2, AlertTriangle
} from 'lucide-react';

const Profile = () => {
  const { user, setUser, updateSessionToken, clearSessionLocal } = useAuth();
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

  // Account deletion states
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteEmailConfirm, setDeleteEmailConfirm] = useState('');
  const [deleteAck, setDeleteAck] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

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
        if (res.data.token) {
          updateSessionToken(res.data.token);
        }
        setUser(res.data.user);
        setSubmitSuccess('Profile updated successfully!');
        setIsEditing(false);
        setCurrentPassword('');
        setPassword('');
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

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    if (!deleteAck) {
      setDeleteError('Please tick the confirmation box first.');
      return;
    }
    setDeleting(true);
    try {
      const res = await axios.delete('/api/auth/profile', {
        data: {
          confirmDelete: true,
          currentPassword: deletePassword,
          confirmEmail: deleteEmailConfirm,
        },
        timeout: 25000,
      });
      if (res.data?.success) {
        clearSessionLocal();
        navigate('/', { replace: true });
      } else {
        setDeleteError(res.data?.message || 'Could not delete account.');
      }
    } catch (err) {
      setDeleteError(err?.response?.data?.message || 'Could not delete account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen relative text-[#2B1C50] dark:text-[#F4F3FF] flex flex-col selection:bg-[#625DF5] selection:text-white overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Clean Loom Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E4E1F4] dark:border-white/10 bg-white/85 dark:bg-[#150D29]/85 backdrop-blur-xl transition-colors duration-700">
        <div className="max-w-5xl mx-auto w-full px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="pulse-btn-ghost px-3.5 py-2 text-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Workspace</span>
          </button>

          <span className="text-xs font-bold tracking-wider uppercase text-[#5A5472] dark:text-[#B8B2D4]">
            Account Settings
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full border border-[#E4E1F4] dark:border-white/15 bg-white dark:bg-[#1F143B] text-[#625DF5] dark:text-[#A5A1FF] hover:border-[#625DF5] transition flex items-center justify-center"
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Loom Profile Layout */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-5 sm:px-8 py-10 space-y-8 animate-fade-slide">
        {submitSuccess && (
          <div className="p-4 rounded-2xl border border-[#C6E8D5] dark:border-emerald-500/40 bg-[#E6F4EC] dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
            ✓ {submitSuccess}
          </div>
        )}
        {submitError && (
          <div className="p-4 rounded-2xl border border-[#F5D0C8] dark:border-rose-500/40 bg-[#FBE8E4] dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-bold">
            {submitError}
          </div>
        )}

        {/* Profile Identity Card */}
        <section className="loom-card p-7 sm:p-10">
          {!isEditing ? (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-4 border-[#EFF0FF] dark:border-[#625DF5]/35 bg-[#1F143B] shrink-0 shadow-md">
                  <img
                    src={user?.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'}
                    alt={user?.fullName}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] text-xs font-bold text-[#625DF5] dark:text-[#C5C2FF]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {user?.role === 'admin' ? 'Administrator' : 'Verified Member'}
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-[#2B1C50] dark:text-white">
                    {user?.fullName}
                  </h1>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4] pt-1">
                    <span className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#625DF5] dark:text-[#A5A1FF]" />
                      {user?.email}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#625DF5] dark:text-[#A5A1FF]" />
                      Joined {joinDateStr}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleStartEdit}
                className="pulse-btn-primary self-start md:self-center px-6 py-3 text-xs shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Profile
              </button>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-8">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF]">
                    Configuration
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5 text-[#2B1C50] dark:text-white">
                    <Settings className="w-5 h-5 text-[#625DF5] dark:text-[#A5A1FF]" />
                    Update Account Details
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="pulse-btn-ghost px-4 py-2 text-xs"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>

              <div className="flex flex-col md:flex-row items-start gap-8">
                <div className="relative group w-28 h-28 rounded-full overflow-hidden border-4 border-[#EFF0FF] dark:border-[#625DF5]/40 bg-[#1F143B] shrink-0">
                  <img
                    src={previewUrl || 'https://ui-avatars.com/api/?name=User&background=625DF5&color=fff&size=200'}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                  <label className="absolute inset-0 bg-[#150D29]/75 flex flex-col items-center justify-center gap-1 cursor-pointer opacity-0 group-hover:opacity-100 transition">
                    <Camera className="w-5 h-5 text-white" />
                    <span className="text-[10px] uppercase font-bold text-[#C5C2FF] tracking-wider">Change</span>
                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>

                <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] block pl-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="loom-input px-4 py-2.5 text-sm font-medium"
                      placeholder="Enter full name"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] block pl-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="loom-input px-4 py-2.5 text-sm font-medium"
                      placeholder="Enter email address"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] block pl-1">
                      Current Password (for email/pass change)
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="loom-input px-4 py-2.5 text-sm"
                      placeholder="••••••••"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] block pl-1">
                      New Password (optional)
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="loom-input px-4 py-2.5 text-sm"
                      placeholder="Leave blank to keep"
                      minLength="6"
                    />
                  </div>

                  <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="pulse-btn-ghost px-6 py-3 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="pulse-btn-primary px-7 py-3 text-xs"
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

        {/* Deep Loom Plum Stats Strip */}
        <section className="space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF] flex items-center gap-2">
            <BarChart2 className="w-4 h-4" />
            Meeting Stats
          </div>

          <div className="rounded-[28px] bg-[#2B1C50] text-white px-8 py-9 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/15 shadow-[0_24px_60px_rgba(43,28,80,0.2)]">
            {[
              { count: totalMeetings, label: 'Total Calls Logged', desc: 'All conference events', color: 'text-white' },
              { count: hostedMeetings, label: 'Meetings Hosted', desc: 'Meeting rooms created by you', color: 'text-[#A5A1FF]' },
              { count: joinedMeetings, label: 'Meetings Joined', desc: 'Meeting rooms joined by code', color: 'text-[#6EE7B7]' },
            ].map((stat) => (
              <div key={stat.label} className="py-5 sm:py-0 sm:px-8 first:sm:pl-0 last:sm:pr-0 space-y-1">
                <div className={`text-5xl font-extrabold tracking-tight tabular-nums ${stat.color}`}>
                  {loading ? '—' : String(stat.count).padStart(2, '0')}
                </div>
                <div className="text-sm font-bold pt-1 text-[#D7D4FB]">{stat.label}</div>
                <div className="text-xs text-white/65">{stat.desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Danger Zone: Permanent Account Deletion */}
        <section className="loom-card p-7 sm:p-8 border border-[#F5D0C8] dark:border-rose-500/30 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                Danger Zone
              </div>
              <h2 className="text-lg font-extrabold text-[#2B1C50] dark:text-white">
                Delete Account &amp; Data
              </h2>
              <p className="text-xs text-[#5A5472] dark:text-[#B8B2D4] max-w-xl">
                Permanently removes your profile, hosted meetings, saved AI summaries, chat messages, notifications, and uploaded files. This cannot be undone.
              </p>
            </div>
            {!showDeleteBox && (
              <button
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setShowDeleteBox(true);
                }}
                className="self-start sm:self-center px-5 py-2.5 rounded-full border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-300 text-xs font-bold transition flex items-center gap-1.5 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete My Account
              </button>
            )}
          </div>

          {showDeleteBox && (
            <form onSubmit={handleDeleteAccount} className="pt-4 border-t border-[#F5D0C8] dark:border-rose-500/20 space-y-4">
              {deleteError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {deleteError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] block">
                    Current Password (email/password accounts)
                  </label>
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter current password"
                    className="loom-input px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#2B1C50] dark:text-[#D7D4FB] block">
                    Confirm Email (Google-linked accounts)
                  </label>
                  <input
                    type="email"
                    value={deleteEmailConfirm}
                    onChange={(e) => setDeleteEmailConfirm(e.target.value)}
                    placeholder={user?.email || 'you@example.com'}
                    className="loom-input px-4 py-2.5 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#433B5E] dark:text-[#D5D0EA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteAck}
                  onChange={(e) => setDeleteAck(e.target.checked)}
                  className="mt-0.5 accent-rose-600"
                />
                <span>I understand that my account and all associated data will be permanently deleted and cannot be recovered.</span>
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={deleting}
                  className="px-6 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deleting ? 'Deleting…' : 'Permanently Delete Account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteBox(false);
                    setDeletePassword('');
                    setDeleteEmailConfirm('');
                    setDeleteAck(false);
                    setDeleteError('');
                  }}
                  className="pulse-btn-ghost px-5 py-2.5 text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      </main>
    </div>
  );
};

export default Profile;
