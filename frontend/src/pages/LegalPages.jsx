import React from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import { Video, ArrowLeft, Shield, FileText, Sun, Moon } from 'lucide-react';

const LegalShell = ({ icon: Icon, title, updated, children }) => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen relative text-[#2B1C50] dark:text-[#F4F3FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      <header className="relative z-20 max-w-4xl mx-auto w-full flex items-center justify-between gap-3">
        <Link
          to="/"
          className="frost-pill h-11 px-4 rounded-full flex items-center gap-2.5 text-[#2B1C50] dark:text-white"
        >
          <span className="w-7 h-7 rounded-full bg-[#625DF5] text-white flex items-center justify-center">
            <Video className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-extrabold tracking-tight">PULSE</span>
        </Link>

        <div className="frost-pill h-11 p-1.5 rounded-full flex items-center gap-1">
          <Link to="/" className="pulse-btn-ghost h-8 px-3.5 text-xs">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
          <button type="button" onClick={toggleTheme} className="pulse-btn-icon w-8 h-8" aria-label="Toggle theme">
            {isDark ? <Sun className="w-4 h-4 text-[#A5A1FF]" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto w-full py-10 flex-1">
        <article className="loom-card p-7 sm:p-11 bg-white dark:bg-[#1F143B] space-y-7">
          <div className="space-y-2 border-b border-[#E4E1F4] dark:border-white/10 pb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] text-xs font-bold text-[#625DF5] dark:text-[#C5C2FF]">
              <Icon className="w-3.5 h-3.5" />
              <span>Legal &amp; Safety</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
              {title}
            </h1>
            <p className="text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4]">
              Last updated: {updated}
            </p>
          </div>

          <div className="space-y-6 text-sm leading-relaxed text-[#433B5E] dark:text-[#D5D0EA]">
            {children}
          </div>
        </article>
      </main>

      <footer className="relative z-10 max-w-4xl mx-auto w-full pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5A5472] dark:text-[#9A93B8]">
        <span>&copy; {new Date().getFullYear()} PULSE. Built by Deepak Kumar.</span>
        <div className="flex items-center gap-4">
          <Link to="/privacy" className="hover:underline font-medium">Privacy Policy</Link>
          <Link to="/terms" className="hover:underline font-medium">Terms of Service</Link>
        </div>
      </footer>
    </div>
  );
};

export const PrivacyPolicy = () => (
  <LegalShell icon={Shield} title="Privacy Policy" updated="December 30, 2026">
    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">1. What We Collect</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li><strong>Account details:</strong> Full name, email address, hashed password (never stored in plain text), optional profile photo, or Google Sign-In profile identifiers.</li>
        <li><strong>Meeting activity:</strong> Meeting codes, host/participant lists, chat messages, polls, uploaded files, and any AI summaries or voice transcripts you choose to generate.</li>
        <li><strong>Technical data:</strong> Basic IP and request timing used solely for rate limiting, abuse prevention, and bot protection.</li>
      </ul>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">2. How We Use Your Data</h2>
      <p>
        We use your data only to run video meetings, deliver waiting-room approvals, share files inside approved rooms, persist meeting summaries you ask for, and keep the platform protected against spam and unauthorized access. We do <strong>not</strong> sell your personal data or run ad-tracking pixels.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">3. Services &amp; Third-Party Processors</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li><strong>Hosting &amp; Database:</strong> Vercel (frontend), Render (backend), MongoDB Atlas (database).</li>
        <li><strong>Files &amp; Calls:</strong> Cloudinary (private authenticated meeting file storage with short-lived signed download links) and WebRTC TURN relay providers (ExpressTURN / Cloudflare) for media routing.</li>
        <li><strong>Sign-In &amp; Bot Protection:</strong> Google Identity Services (optional Google Sign-In) and Cloudflare Turnstile (when enabled).</li>
        <li><strong>AI Features:</strong> When you use <em>Ask AI</em>, <em>Voice AI Recap</em>, or meeting summary features, the meeting text/audio snippet you submit is processed by our configured AI providers (Google Gemini and/or Groq) strictly to generate your response.</li>
      </ul>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">4. Children &amp; Under-18 Users (DPDP &amp; COPPA)</h2>
      <p>
        If you are under 18 years old (including users in India under the Digital Personal Data Protection Act, 2023), you may use PULSE only with the permission and supervision of a parent or legal guardian. Children under 13 (or the minimum age required in your country) should not create an account without verifiable parental consent.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">5. Retention &amp; Deletion</h2>
      <p>
        Saved meeting summaries stay available until you delete them manually from your Summary modal. You can permanently delete your entire account — including your profile, hosted meetings, chat messages, notifications, and uploaded files — anytime from{' '}
        <Link to="/profile" className="text-[#625DF5] dark:text-[#A5A1FF] font-semibold hover:underline">
          Profile → Delete Account
        </Link>.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">6. Security &amp; Contact</h2>
      <p>
        We protect accounts with salted bcrypt password hashing, expiring revocable session tokens, host waiting-room approvals, file type checks, and daily AI usage limits. For privacy questions, data removal requests, or security reports, please contact the PULSE operator through the official repository or support contact email displayed on the deployment.
      </p>
    </section>
  </LegalShell>
);

export const TermsOfService = () => (
  <LegalShell icon={FileText} title="Terms of Service" updated="December 30, 2026">
    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">1. Acceptable Use</h2>
      <p>
        By creating an account or joining a meeting on PULSE, you agree not to abuse, disrupt, impersonate others, upload malicious or illegal files, bypass waiting-room controls, or attempt unauthorized access to other users&apos; meetings or data.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">2. Recording, Transcription &amp; Consent</h2>
      <p>
        Before recording a meeting or submitting call audio for AI transcription/summary, you must inform everyone in the call and obtain any consent required by local law.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">3. Under-18 Users</h2>
      <p>
        Users under 18 must have permission from a parent or legal guardian before creating an account or participating in video calls.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">4. AI Outputs &amp; Reliability</h2>
      <p>
        AI-generated summaries and answers can occasionally be incomplete or inaccurate. Please double-check important decisions, numbers, or commitments directly with participants.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-lg font-bold text-[#2B1C50] dark:text-white">5. Service Availability &amp; Termination</h2>
      <p>
        PULSE is provided &ldquo;as is&rdquo; without uninterrupted availability guarantees. We may suspend accounts that violate these terms, and you may delete your account anytime from your Profile page.
      </p>
    </section>
  </LegalShell>
);
