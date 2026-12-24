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
    <div className="min-h-screen relative text-[#262544] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#11172a] overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop subtle />

      {/* Top Floating Pill Header */}
      <div className="sticky top-0 z-30 px-4 sm:px-6 pt-3 sm:pt-4">
        <header className="frost-pill max-w-4xl mx-auto w-full px-3 sm:px-4 py-2 rounded-full flex items-center justify-between gap-2">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold text-[#262544] dark:text-white hover:bg-white/80 dark:hover:bg-white/10 transition flex-shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </button>

          <span className="text-xs font-bold tracking-wider uppercase text-[#5e6284] dark:text-slate-300">
            My Account
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 flex-shrink-0 ${
              isDark
                ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40 shadow-[0_0_14px_rgba(251,191,36,0.35)] hover:bg-amber-400/30'
                : 'text-[#4a4c73] hover:bg-white/80'
            }`}
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>
      </div>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        {/* Status Alerts */}
        {submitSuccess && (
          <div className="p-4 frost-card border-emerald-300/60 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 rounded-2xl text-xs font-semibold animate-fade-in">
            {submitSuccess}
          </div>
        )}

        {submitError && (
          <div className="p-4 frost-card border-red-300/60 dark:border-red-500/40 text-red-600 dark:text-red-300 rounded-2xl text-xs font-semibold animate-fade-in">
            {submitError}
          </div>
        )}

        {/* Profile Details / Edit Card */}
        <div className="frost-card p-6 sm:p-8 rounded-[30px] relative animate-fade-in">
          {!isEditing ? (
            <button
              onClick={handleStartEdit}
              className="hidden md:flex absolute top-6 right-6 items-center gap-1.5 px-4 py-2 bg-[#f3f5fc] dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-[#dce2f2] dark:border-white/15 text-[#262544] dark:text-white rounded-full text-xs font-semibold transition shadow-sm"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Profile
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="hidden md:flex absolute top-6 right-6 items-center gap-1.5 px-4 py-2 bg-[#f3f5fc] dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-[#dce2f2] dark:border-white/15 text-[#5e6284] dark:text-slate-200 rounded-full text-xs font-semibold transition"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          )}

          {!isEditing ? (
            <div className="flex flex-col md:flex-row items-center md:items-start gap-7">
              <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-white dark:border-amber-300/30 shadow-xl relative shrink-0 bg-[#eceffd] dark:bg-[#070c1a]">
                <img
                  src={user?.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'}
                  alt={user?.fullName}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 space-y-4 text-center md:text-left w-full">
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-bold tracking-tight text-[#232240] dark:text-white">{user?.fullName}</h2>
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#eceffd] dark:bg-amber-400/15 border border-white dark:border-amber-300/30 text-[#3d3969] dark:text-amber-200 text-[10px] font-bold uppercase tracking-wider">
                    <ShieldCheck className="w-3 h-3" />
                    {user?.role === 'admin' ? 'Administrator' : 'Standard Account'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-4 border-t border-[#262544]/10 dark:border-white/10">
                  <div className="flex items-center justify-center md:justify-start gap-2.5 text-[#4a4c73] dark:text-slate-200">
                    <Mail className="w-4 h-4 text-[#5b5691] dark:text-amber-300 shrink-0" />
                    <span>{user?.email}</span>
                  </div>
                  <div className="flex items-center justify-center md:justify-start gap-2.5 text-[#4a4c73] dark:text-slate-200">
                    <Calendar className="w-4 h-4 text-[#5b5691] dark:text-amber-300 shrink-0" />
                    <span>Joined {joinDateStr}</span>
                  </div>
                </div>

                <div className="pt-2 flex md:hidden w-full">
                  <button
                    onClick={handleStartEdit}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#3d3969] dark:bg-amber-400 text-white dark:text-[#11172a] rounded-full text-xs font-bold transition shadow-md"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Profile
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-6">
              <h3 className="text-sm font-bold tracking-wider text-[#232240] dark:text-white uppercase flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#3d3969] dark:text-amber-300" />
                Edit Profile Details
              </h3>

              <div className="flex flex-col md:flex-row items-center md:items-start gap-8">
                <div className="relative group w-24 h-24 bg-[#eceffd] dark:bg-[#070c1a] rounded-full overflow-hidden border-2 border-white dark:border-amber-300/30 shadow-xl shrink-0">
                  <img
                    src={previewUrl || 'https://ui-avatars.com/api/?name=User&background=3d3969&color=fff&size=200'}
                    alt="Preview"
                    className="w-full h-full object-cover transition group-hover:scale-105 duration-200"
                  />
                  <label className="absolute inset-0 bg-[#080d1a]/75 flex flex-col items-center justify-center gap-1 cursor-pointer opacity-0 group-hover:opacity-100 transition duration-200">
                    <Camera className="w-5 h-5 text-white" />
                    <span className="text-[8px] uppercase font-bold text-slate-200 tracking-wider">Change</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex-1 w-full space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 uppercase tracking-wider block pl-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full pl-11 pr-4 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 focus:border-[#3d3969] dark:focus:border-amber-400/60 focus:ring-2 focus:ring-[#3d3969]/20 dark:focus:ring-amber-400/25 rounded-full text-xs outline-none transition text-[#262544] dark:text-white"
                        placeholder="Enter full name"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 uppercase tracking-wider block pl-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-11 pr-4 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 focus:border-[#3d3969] dark:focus:border-amber-400/60 focus:ring-2 focus:ring-[#3d3969]/20 dark:focus:ring-amber-400/25 rounded-full text-xs outline-none transition text-[#262544] dark:text-white"
                        placeholder="Enter email address"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 uppercase tracking-wider block pl-1">
                      Current Password (Required for email/password change)
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full pl-11 pr-4 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 focus:border-[#3d3969] dark:focus:border-amber-400/60 focus:ring-2 focus:ring-[#3d3969]/20 dark:focus:ring-amber-400/25 rounded-full text-xs outline-none transition text-[#262544] dark:text-white"
                        placeholder="Enter current password if changing email/password"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#5e6284] dark:text-slate-300 uppercase tracking-wider block pl-1">
                      New Password (Optional)
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-11 pr-4 py-2.5 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 focus:border-[#3d3969] dark:focus:border-amber-400/60 focus:ring-2 focus:ring-[#3d3969]/20 dark:focus:ring-amber-400/25 rounded-full text-xs outline-none transition text-[#262544] dark:text-white"
                        placeholder="Leave blank to keep current password"
                        minLength="6"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-5 py-2.5 bg-[#f3f5fc] dark:bg-white/10 border border-[#dce2f2] dark:border-white/15 hover:bg-white dark:hover:bg-white/15 text-[#5e6284] dark:text-slate-200 text-xs font-semibold rounded-full transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex items-center gap-1.5 px-6 py-2.5 bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#11172a] text-xs font-semibold rounded-full shadow-lg transition disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Statistics block */}
        <div className="frost-card p-6 sm:p-8 rounded-[30px] space-y-6">
          <h3 className="text-sm font-bold tracking-wider text-[#232240] dark:text-white uppercase flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-[#3d3969] dark:text-amber-300" />
            Meeting Statistics
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                count: totalMeetings,
                label: 'Total Calls Logged',
                desc: 'All conference events',
                color: 'border-white dark:border-amber-300/20 text-[#3d3969] dark:text-amber-300 bg-[#f3f5fc] dark:bg-amber-400/10',
              },
              {
                count: hostedMeetings,
                label: 'Meetings Hosted',
                desc: 'Rooms created by you',
                color: 'border-white dark:border-emerald-400/25 text-emerald-700 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-500/10',
              },
              {
                count: joinedMeetings,
                label: 'Meetings Joined',
                desc: 'Rooms joined by code',
                color: 'border-white dark:border-indigo-300/25 text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-500/10',
              },
            ].map((stat, idx) => (
              <div key={idx} className={`p-5 rounded-[24px] border ${stat.color} text-center space-y-1 shadow-sm`}>
                <span className="text-2xl font-extrabold tracking-tight block">{loading ? '–' : stat.count}</span>
                <h4 className="text-xs font-bold text-[#232240] dark:text-white">{stat.label}</h4>
                <p className="text-[10px] text-[#646787] dark:text-slate-400">{stat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Profile;
