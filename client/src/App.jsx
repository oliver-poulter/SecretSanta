import { useEffect, useState } from 'react';
import { Gift, Heart, ShieldCheck, LogOut, KeyRound, Sparkles, X, Megaphone } from 'lucide-react';
import { apiRequest, getStoredToken, setStoredToken } from './api';
import SnowfallCanvas from './components/SnowfallCanvas';
import AuthView from './pages/AuthView';
import MatchView from './pages/MatchView';
import WishlistView from './pages/WishlistView';
import NoticeboardView from './pages/NoticeboardView';
import AdminView from './pages/AdminView';

function getUrlParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    code: (params.get('code') || '').trim().toUpperCase(),
    resetToken: (params.get('reset') || '').trim(),
  };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('match');
  const [activeParticipantId, setActiveParticipantId] = useState(null);
  const [adminThemePreview, setAdminThemePreview] = useState(null);
  const [{ code: initialCode, resetToken }] = useState(getUrlParams);

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  const syncUser = async (preferredParticipantId = null) => {
    const res = await apiRequest('/api/auth/me');
    setUser(res.user);
    const parts = res.user.participations || [];
    if (preferredParticipantId && parts.some((p) => p.id === preferredParticipantId)) {
      setActiveParticipantId(preferredParticipantId);
    } else if (parts.length > 0 && !parts.some((p) => p.id === activeParticipantId)) {
      setActiveParticipantId(parts[0].id);
    } else if (parts.length === 0) {
      setActiveParticipantId(null);
      if (res.user.isAdmin) setActiveTab('admin');
    }
    return res.user;
  };

  useEffect(() => {
    const init = async () => {
      try {
        const status = await apiRequest('/api/status', { auth: false });
        setNeedsSetup(Boolean(status.needsSetup));

        if (!resetToken && getStoredToken()) {
          try {
            await syncUser();
          } catch {
            setStoredToken(null);
            setUser(null);
          }
        }
      } catch {
        // handled gracefully
      } finally {
        setBooting(false);
      }
    };
    init();
  }, [resetToken]);

  const handleAuthSuccess = (token, nextUser, claimedParticipantId) => {
    setStoredToken(token);
    setUser(nextUser);
    setNeedsSetup(false);

    if (window.location.search.includes('code=') || window.location.search.includes('reset=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const parts = nextUser.participations || [];
    if (claimedParticipantId) {
      setActiveParticipantId(claimedParticipantId);
      setActiveTab('match');
    } else if (parts.length > 0) {
      setActiveParticipantId(parts[0].id);
      setActiveTab('match');
    } else if (nextUser.isAdmin) {
      setActiveTab('admin');
    }
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    setActiveParticipantId(null);
  };

  const handleJoinCode = async (e) => {
    e.preventDefault();
    setJoinError('');
    setJoining(true);
    try {
      const res = await apiRequest('/api/groups/join-code', {
        method: 'POST',
        body: { code: joinCode.trim().toUpperCase() },
      });
      setUser(res.user);
      setActiveParticipantId(res.claimedParticipantId);
      setActiveTab('match');
      setJoinCode('');
      setShowJoinModal(false);
    } catch (err) {
      setJoinError(err.message);
    } finally {
      setJoining(false);
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#0B1F1A] flex items-center justify-center text-[#EBD197] font-serif-display text-2xl">
        Noel Atelier…
      </div>
    );
  }

  if (!user) {
    return (
      <div data-theme="pine">
        <SnowfallCanvas />
        <AuthView
          needsSetup={needsSetup}
          initialCode={initialCode}
          resetToken={resetToken}
          onAuthSuccess={handleAuthSuccess}
        />
      </div>
    );
  }

  const participations = user.participations || [];
  const activeParticipation =
    participations.find((p) => p.id === activeParticipantId) || participations[0] || null;
  const activeTheme =
    activeTab === 'admin'
      ? adminThemePreview || activeParticipation?.theme || 'pine'
      : activeParticipation?.theme || 'pine';

  return (
    <div data-theme={activeTheme} className="theme-shell relative min-h-screen text-[#FBF8F1] pb-16">
      <img
        src="/images/hero-winter-botanical.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-30 mix-blend-luminosity"
      />
      <SnowfallCanvas />

      <header className="sticky top-0 z-30 border-b border-[#C8A25A]/20 bg-black/35 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full btn-gold flex items-center justify-center shadow-md">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="font-serif-display text-xl font-bold leading-none gold-shimmer-text">
                Noel Atelier
              </div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-[#A8BCB1]">
                Secret Santa
              </div>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1 rounded-2xl bg-black/35 p-1 border border-[#C8A25A]/20">
            {activeParticipation && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('match')}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    activeTab === 'match' ? 'btn-gold shadow' : 'text-[#C8D6CE] hover:text-[#FBF8F1]'
                  }`}
                >
                  <Gift className="h-3.5 w-3.5" />
                  <span>My Match</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('wishlist')}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    activeTab === 'wishlist'
                      ? 'btn-gold shadow'
                      : 'text-[#C8D6CE] hover:text-[#FBF8F1]'
                  }`}
                >
                  <Heart className="h-3.5 w-3.5" />
                  <span>My Wishlist</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('noticeboard')}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    activeTab === 'noticeboard'
                      ? 'btn-gold shadow'
                      : 'text-[#C8D6CE] hover:text-[#FBF8F1]'
                  }`}
                >
                  <Megaphone className="h-3.5 w-3.5" />
                  <span>Noticeboard</span>
                </button>
              </>
            )}

            {user.isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'admin' ? 'btn-gold shadow' : 'text-[#C8D6CE] hover:text-[#FBF8F1]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin Studio</span>
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {participations.length > 1 && activeTab !== 'admin' && (
              <select
                value={activeParticipation?.id || ''}
                onChange={(e) => setActiveParticipantId(Number(e.target.value))}
                className="rounded-xl bg-black/40 border border-[#C8A25A]/30 px-3 py-1.5 text-xs text-[#FBF8F1]"
              >
                {participations.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.groupName}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowJoinModal(true)}
              className="rounded-xl border border-[#C8A25A]/30 bg-black/30 px-3 py-1.5 text-xs text-[#EBD197] hover:bg-black/50 inline-flex items-center gap-1.5 cursor-pointer"
              title="Claim an invite code for another group"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Join Code</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-[#C8A25A]/20 bg-black/30 p-2 text-[#C8D6CE] hover:text-[#FBF8F1] hover:border-[#C8A25A]/45 cursor-pointer"
              title={`Sign out (${user.email})`}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 pt-8">
        {activeTab === 'admin' && user.isAdmin && (
          <AdminView
            onGroupChanged={() => syncUser(activeParticipantId)}
            onThemePreview={(theme) => setAdminThemePreview(theme)}
          />
        )}

        {activeTab === 'match' && activeParticipation && (
          <MatchView
            participantId={activeParticipation.id}
            onGoWishlist={() => setActiveTab('wishlist')}
          />
        )}

        {activeTab === 'wishlist' && activeParticipation && (
          <WishlistView
            participantId={activeParticipation.id}
            groupName={activeParticipation.groupName}
          />
        )}

        {activeTab === 'noticeboard' && activeParticipation && (
          <NoticeboardView participantId={activeParticipation.id} isAdmin={user.isAdmin} />
        )}

        {!activeParticipation && activeTab !== 'admin' && (
          <div className="pine-glass-card rounded-3xl p-10 text-center max-w-lg mx-auto space-y-4">
            <KeyRound className="h-9 w-9 text-[#EBD197] mx-auto" />
            <h2 className="font-serif-display text-3xl font-semibold">Join a Secret Santa Group</h2>
            <p className="text-sm text-[#C8D6CE]">
              Enter a unique invitation code to link yourself to a Secret Santa exchange, or manage
              groups in Admin Studio.
            </p>
            <button
              type="button"
              onClick={() => setShowJoinModal(true)}
              className="btn-gold rounded-xl px-6 py-3 text-sm cursor-pointer"
            >
              Enter Invitation Code
            </button>
          </div>
        )}
      </main>

      {showJoinModal && (
        <div className="fixed inset-0 z-50 bg-[#040D0A]/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="pine-glass-card rounded-3xl p-6 sm:p-7 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
                Claim an Invitation Code
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowJoinModal(false);
                  setJoinError('');
                }}
                className="text-[#C8D6CE] hover:text-[#FBF8F1] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#C8D6CE]/85">
              Joining another group (or participating in a group you host)? Paste your unique code
              below to add it to your account.
            </p>
            <form onSubmit={handleJoinCode} className="space-y-3.5">
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="NOEL-XXXX-XXXX"
                className="w-full rounded-xl bg-[#071511]/80 border border-[#C8A25A]/30 px-4 py-3 text-sm font-mono tracking-wider text-[#FBF8F1] focus:outline-none focus:border-[#EBD197]"
              />
              {joinError && (
                <div className="rounded-xl border border-[#B83247]/60 bg-[#621522]/60 px-3.5 py-2.5 text-xs text-[#FFE1E6]">
                  {joinError}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="rounded-xl border border-[#C8A25A]/25 px-4 py-2 text-xs text-[#D8E2DC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={joining}
                  className="btn-gold rounded-xl px-5 py-2 text-xs cursor-pointer"
                >
                  {joining ? 'Joining…' : 'Join Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
