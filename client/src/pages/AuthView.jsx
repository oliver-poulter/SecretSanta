import { useEffect, useState } from 'react';
import {
  Sparkles,
  KeyRound,
  Mail,
  Lock,
  User,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../api';

export default function AuthView({ needsSetup, initialCode, resetToken, onAuthSuccess }) {
  const [mode, setMode] = useState(
    needsSetup ? 'setup' : resetToken ? 'reset' : initialCode ? 'claim' : 'claim'
  );
  const [code, setCode] = useState(initialCode || '');
  const [inviteInfo, setInviteInfo] = useState(null);
  const [inviteChecking, setInviteChecking] = useState(false);

  const [resetInfo, setResetInfo] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (needsSetup) setMode('setup');
  }, [needsSetup]);

  useEffect(() => {
    if (!resetToken) return;
    setMode('reset');
    apiRequest(`/api/auth/reset/${encodeURIComponent(resetToken)}`, { auth: false })
      .then((info) => setResetInfo(info))
      .catch((err) => setError(err.message));
  }, [resetToken]);

  useEffect(() => {
    if (mode !== 'claim') return;
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length < 6) {
      setInviteInfo(null);
      return;
    }
    const timer = setTimeout(async () => {
      setInviteChecking(true);
      try {
        const info = await apiRequest(`/api/invite/${encodeURIComponent(trimmed)}`, {
          auth: false,
        });
        setInviteInfo(info);
        setError('');
      } catch {
        setInviteInfo(null);
      } finally {
        setInviteChecking(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [code, mode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let data;
      if (mode === 'setup') {
        data = await apiRequest('/api/auth/setup-admin', {
          method: 'POST',
          auth: false,
          body: { name, email, password },
        });
      } else if (mode === 'reset') {
        data = await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          auth: false,
          body: { token: resetToken, password },
        });
      } else if (mode === 'claim') {
        data = await apiRequest('/api/auth/claim', {
          method: 'POST',
          auth: false,
          body: { code: code.trim().toUpperCase(), email, password },
        });
      } else {
        data = await apiRequest('/api/auth/login', {
          method: 'POST',
          auth: false,
          body: { email, password },
        });
      }
      onAuthSuccess(data.token, data.user, data.claimedParticipantId);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden flex items-center justify-center px-4 py-12">
      <img
        src="/images/hero-winter-botanical.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-95"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#071511]/40 via-transparent to-[#071511]/80" />

      <div className="relative z-10 w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 text-center lg:text-left space-y-6 px-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A25A]/40 bg-[#0D261F]/70 px-4 py-1.5 text-xs uppercase tracking-[0.22em] text-[#EBD197]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Private Holiday Gift Exchange</span>
          </div>

          <h1 className="font-serif-display text-5xl sm:text-6xl lg:text-7xl font-semibold leading-[1.03] tracking-tight">
            <span className="gold-shimmer-text">Noel Atelier</span>
            <span className="block text-[#FBF8F1] text-3xl sm:text-4xl font-medium italic mt-2">
              Secret Santa, Elevated.
            </span>
          </h1>

          <p className="text-[#D8E2DC]/85 text-base sm:text-lg leading-relaxed max-w-lg mx-auto lg:mx-0">
            Gather family, friends, or colleagues around a curated holiday exchange. Claim your
            personal invitation code, break the wax seal to discover your recipient, and craft a
            thoughtful wishlist with links, photos, and notes.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2 max-w-md mx-auto lg:mx-0">
            {[
              { label: 'Private Codes', desc: 'Unique invite per guest' },
              { label: 'Curated Lists', desc: 'Links, photos & sizes' },
              { label: 'Zero Spoilers', desc: 'Anonymous Santa Q&A' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#C8A25A]/20 bg-[#0B1F1A]/65 p-3 backdrop-blur-sm text-left"
              >
                <div className="text-xs font-semibold text-[#EBD197]">{item.label}</div>
                <div className="text-[11px] text-[#C6D5CD]/80 mt-0.5">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="pine-glass-card rounded-3xl p-7 sm:p-9 max-w-md mx-auto">
            {mode === 'setup' ? (
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#EBD197] mb-2">
                  <ShieldCheck className="h-4 w-4" />
                  <span>First-Time Setup</span>
                </div>
                <h2 className="font-serif-display text-3xl font-semibold text-[#FBF8F1]">
                  Create Your Host Account
                </h2>
                <p className="text-sm text-[#C8D6CE]/80 mt-1.5">
                  Set up the administrator account to create Secret Santa groups, add guests, and
                  generate unique login codes.
                </p>
              </div>
            ) : mode === 'reset' ? (
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#EBD197] mb-2">
                  <KeyRound className="h-4 w-4" />
                  <span>Host Password Reset</span>
                </div>
                <h2 className="font-serif-display text-3xl font-semibold text-[#FBF8F1]">
                  Choose a New Password
                </h2>
                <p className="text-sm text-[#C8D6CE]/80 mt-1.5">
                  {resetInfo
                    ? `Resetting password for ${resetInfo.name} (${resetInfo.email}).`
                    : 'Validating your one-time reset link…'}
                </p>
              </div>
            ) : (
              <div className="mb-6">
                <div className="grid grid-cols-2 rounded-2xl bg-[#071511]/70 p-1 border border-[#C8A25A]/20 mb-6">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('claim');
                      setError('');
                    }}
                    className={`rounded-xl py-2.5 text-sm font-medium transition-all ${
                      mode === 'claim'
                        ? 'bg-gradient-to-r from-[#DFBE76] to-[#BE9449] text-[#0B1F1A] shadow-md'
                        : 'text-[#C8D6CE] hover:text-[#FBF8F1]'
                    }`}
                  >
                    Claim Invite Code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`rounded-xl py-2.5 text-sm font-medium transition-all ${
                      mode === 'login'
                        ? 'bg-gradient-to-r from-[#DFBE76] to-[#BE9449] text-[#0B1F1A] shadow-md'
                        : 'text-[#C8D6CE] hover:text-[#FBF8F1]'
                    }`}
                  >
                    Sign In
                  </button>
                </div>

                <h2 className="font-serif-display text-3xl font-semibold text-[#FBF8F1]">
                  {mode === 'claim' ? 'Activate Your Invitation' : 'Welcome Back'}
                </h2>
                <p className="text-sm text-[#C8D6CE]/80 mt-1">
                  {mode === 'claim'
                    ? 'Enter the unique code from your host, then choose your email & password.'
                    : 'Sign in with your email and password to view your match and wishlist.'}
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'setup' && (
                <div>
                  <label className="block text-xs uppercase tracking-[0.16em] text-[#EBD197] mb-1.5">
                    Your Name
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#C8A25A]/75 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Clara Bennett"
                      className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 pl-10 pr-4 py-3 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                    />
                  </div>
                </div>
              )}

              {mode === 'claim' && (
                <div>
                  <label className="block text-xs uppercase tracking-[0.16em] text-[#EBD197] mb-1.5">
                    Unique Invitation Code
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-[#C8A25A]/75 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="NOEL-XXXX-XXXX"
                      className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/30 pl-10 pr-4 py-3 text-sm font-mono tracking-wider text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                    />
                  </div>

                  {inviteChecking && (
                    <p className="text-xs text-[#C8D6CE]/70 mt-2">Checking invitation…</p>
                  )}

                  {inviteInfo && !inviteInfo.alreadyClaimed && (
                    <div className="mt-3 rounded-xl border border-[#C8A25A]/35 bg-[#163B2F]/70 p-3.5 flex items-start gap-3">
                      <CheckCircle2 className="h-5 w-5 text-[#EBD197] shrink-0 mt-0.5" />
                      <div className="text-xs leading-relaxed">
                        <div className="font-semibold text-[#FBF8F1]">
                          Welcome, {inviteInfo.displayName}!
                        </div>
                        <div className="text-[#D2DFD7]/85">
                          Invited to{' '}
                          <span className="text-[#EBD197] font-medium">{inviteInfo.groupName}</span>
                          {inviteInfo.budget ? ` · Budget: ${inviteInfo.budget}` : ''}
                        </div>
                      </div>
                    </div>
                  )}

                  {inviteInfo?.alreadyClaimed && (
                    <div className="mt-3 rounded-xl border border-[#A72A3E]/50 bg-[#5C131F]/45 p-3 text-xs text-[#FFD9DF]">
                      This code has already been claimed. Switch to <strong>Sign In</strong> to
                      access your account.
                    </div>
                  )}
                </div>
              )}

              {mode !== 'reset' && (
                <div>
                  <label className="block text-xs uppercase tracking-[0.16em] text-[#EBD197] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[#C8A25A]/75 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 pl-10 pr-4 py-3 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-[#EBD197] mb-1.5">
                  {mode === 'login'
                    ? 'Password'
                    : mode === 'reset'
                      ? 'New Password'
                      : 'Create Password'}
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#C8A25A]/75 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Enter your password' : 'At least 6 characters'}
                    className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 pl-10 pr-4 py-3 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-[#B83247]/60 bg-[#621522]/60 px-4 py-3 text-xs text-[#FFE1E6]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  loading ||
                  (mode === 'claim' && inviteInfo?.alreadyClaimed) ||
                  (mode === 'reset' && !resetInfo)
                }
                className="btn-gold w-full rounded-xl py-3.5 px-5 text-sm flex items-center justify-center gap-2 mt-2 cursor-pointer"
              >
                <span>
                  {loading
                    ? 'Please wait…'
                    : mode === 'setup'
                      ? 'Create Host Account'
                      : mode === 'reset'
                        ? 'Save New Password & Sign In'
                        : mode === 'claim'
                          ? 'Claim Account & Enter'
                          : 'Sign In'}
                </span>
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
