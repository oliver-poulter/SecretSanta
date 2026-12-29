import { useEffect, useState } from 'react';
import {
  Gift,
  ExternalLink,
  Sparkles,
  Calendar,
  MapPin,
  Wallet,
  Heart,
  Ban,
  Ruler,
  CheckCircle2,
  Send,
  MessageSquare,
  PackageCheck,
  ShoppingBag,
  ClipboardList,
  BellRing,
  PartyPopper,
} from 'lucide-react';
import { apiRequest } from '../api';

const PRIORITY_STYLES = {
  high: { label: 'Dream Gift', cls: 'bg-[#7A1E2C]/12 text-[#7A1E2C] border-[#7A1E2C]/25' },
  medium: { label: 'Would Love', cls: 'bg-[#C8A25A]/18 text-[#7C5A1D] border-[#C8A25A]/35' },
  low: { label: 'Nice Idea', cls: 'bg-[#173D32]/10 text-[#173D32] border-[#173D32]/20' },
};

function getDaysUntil(dateStr) {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export default function MatchView({ participantId, onGoWishlist }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [revealing, setRevealing] = useState(false);
  const [giftStatus, setGiftStatus] = useState('planning');
  const [giftNotes, setGiftNotes] = useState('');
  const [giftSpent, setGiftSpent] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [nudging, setNudging] = useState(false);
  const [nudgeSuccess, setNudgeSuccess] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [error, setError] = useState('');

  const loadAssignment = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/api/my/participations/${participantId}/assignment`);
      setData(res);
      setGiftStatus(res.participant.giftStatus || 'planning');
      setGiftNotes(res.participant.giftNotes || '');
      setGiftSpent(res.participant.giftSpent || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (participantId) loadAssignment();
  }, [participantId]);

  const handleReveal = async () => {
    setRevealing(true);
    try {
      await apiRequest(`/api/my/participations/${participantId}/reveal`, { method: 'POST' });
      await loadAssignment();
    } catch (err) {
      setError(err.message);
    } finally {
      setRevealing(false);
    }
  };

  const handleSaveTracker = async (
    nextStatus = giftStatus,
    nextNotes = giftNotes,
    nextSpent = giftSpent
  ) => {
    setSavingNotes(true);
    try {
      await apiRequest(`/api/my/participations/${participantId}/gift-tracker`, {
        method: 'PATCH',
        body: { giftStatus: nextStatus, giftNotes: nextNotes, giftSpent: nextSpent },
      });
      setGiftStatus(nextStatus);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleNudge = async () => {
    setNudging(true);
    try {
      await apiRequest(`/api/my/participations/${participantId}/nudge`, { method: 'POST' });
      setNudgeSuccess(true);
      setTimeout(() => setNudgeSuccess(false), 3500);
    } catch (err) {
      setError(err.message);
    } finally {
      setNudging(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    setSendingMsg(true);
    try {
      const res = await apiRequest(
        `/api/my/participations/${participantId}/messages/to-recipient`,
        {
          method: 'POST',
          body: { message: messageText.trim() },
        }
      );
      setData((prev) => ({
        ...prev,
        messages: [...(prev.messages || []), res.message],
      }));
      setMessageText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingMsg(false);
    }
  };

  if (loading) {
    return (
      <div className="pine-glass-card rounded-3xl p-12 text-center text-[#D8E2DC]">
        Preparing your holiday envelope…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="pine-glass-card rounded-3xl p-8 text-center text-[#FFD9DF]">
        {error || 'Unable to load your Secret Santa match.'}
      </div>
    );
  }

  const { group, participant, recipient, wishlist, messages, bigReveal } = data;
  const daysLeft = getDaysUntil(group.exchangeDate);

  return (
    <div className="space-y-6">
      {/* Post-Exchange Big Reveal Celebration Banner */}
      {bigReveal && (
        <div className="parchment-card rounded-3xl p-6 sm:p-8 space-y-4 animate-reveal">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.22em] text-[#7A1E2C] font-semibold">
                <PartyPopper className="h-4 w-4" />
                The Big Reveal Is Unlocked!
              </div>
              <h3 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#102A23] mt-1">
                {bigReveal.mySantaName
                  ? `Your Secret Santa was ${bigReveal.mySantaName}!`
                  : 'All Secret Santa Pairings Revealed!'}
              </h3>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
            {bigReveal.pairs.map((pair, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-white/85 border border-[#C8A25A]/35 px-4 py-2.5 text-xs flex items-center justify-between gap-2"
              >
                <span className="font-semibold text-[#102A23]">{pair.giverName}</span>
                <span className="text-[#8A6728]">→</span>
                <span className="font-semibold text-[#7A1E2C]">{pair.recipientName}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Event Summary Ribbon */}
      <div className="pine-glass-card rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-[0.22em] text-[#EBD197]">
            Secret Santa Exchange
          </div>
          <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#FBF8F1]">
            {group.name}
          </h2>
          {group.description && (
            <p className="text-xs text-[#C8D6CE]/80 mt-0.5">{group.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {group.budget && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A25A]/30 bg-[#071511]/60 px-3.5 py-1.5 text-[#EBD197]">
              <Wallet className="h-3.5 w-3.5" />
              Budget: <strong className="text-[#FBF8F1]">{group.budget}</strong>
            </span>
          )}
          {group.exchangeDate && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A25A]/30 bg-[#071511]/60 px-3.5 py-1.5 text-[#EBD197]">
              <Calendar className="h-3.5 w-3.5" />
              {group.exchangeDate}
              {daysLeft !== null && daysLeft >= 0 && (
                <span className="ml-1 rounded-full bg-[#C8A25A]/20 px-2 py-0.5 text-[10px] font-semibold text-[#F3DFA9]">
                  {daysLeft === 0 ? 'Today!' : `${daysLeft}d left`}
                </span>
              )}
            </span>
          )}
          {group.location && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A25A]/30 bg-[#071511]/60 px-3.5 py-1.5 text-[#D8E2DC]">
              <MapPin className="h-3.5 w-3.5 text-[#EBD197]" />
              {group.location}
            </span>
          )}
        </div>
      </div>

      {/* State 1: Not yet drawn */}
      {!recipient && (
        <div className="pine-glass-card rounded-3xl overflow-hidden grid md:grid-cols-12 items-center">
          <div className="md:col-span-5 h-64 md:h-full bg-[#091A15]">
            <img
              src="/images/gift-reveal-art.svg"
              alt="Wrapped holiday gift with gold wax seal"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-8 sm:p-10 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A25A]/35 bg-[#C8A25A]/10 px-3.5 py-1 text-xs uppercase tracking-[0.2em] text-[#EBD197]">
              <Sparkles className="h-3.5 w-3.5" />
              Awaiting the Draw
            </div>
            <h3 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#FBF8F1]">
              The names are being gathered…
            </h3>
            <p className="text-sm text-[#D0DDD6]/85 leading-relaxed">
              Your group host hasn&apos;t drawn Secret Santa assignments yet. In the meantime, add
              your own wishlist items, web links, and sizing preferences so your Santa is inspired
              the moment names are revealed!
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onGoWishlist}
                className="btn-gold rounded-xl px-6 py-3 text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Gift className="h-4 w-4" />
                Curate My Wishlist Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* State 2: Drawn, waiting for user to break the wax seal */}
      {recipient && !participant.hasRevealed && (
        <div className="pine-glass-card rounded-3xl overflow-hidden max-w-3xl mx-auto text-center">
          <div className="relative h-72 sm:h-80 w-full overflow-hidden bg-[#081712]">
            <img
              src="/images/gift-reveal-art.svg"
              alt="Sealed holiday gift envelope"
              className="h-full w-full object-cover animate-float"
            />
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(to top, var(--theme-bg), transparent)' }}
            />
          </div>
          <div className="px-6 sm:px-10 pb-10 -mt-6 relative z-10 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A25A]/40 bg-[#0B1F1A]/90 px-4 py-1 text-xs uppercase tracking-[0.22em] text-[#EBD197]">
              <Sparkles className="h-3.5 w-3.5" />
              Your Assignment Is Ready
            </div>
            <h3 className="font-serif-display text-4xl sm:text-5xl font-semibold text-[#FBF8F1]">
              Ready to meet your recipient?
            </h3>
            <p className="text-sm text-[#C8D6CE]/85 max-w-md mx-auto">
              Make sure no one is peeking over your shoulder, then break the gold wax seal to reveal
              who you&apos;re buying for this Christmas.
            </p>
            <div className="pt-2">
              <button
                type="button"
                disabled={revealing}
                onClick={handleReveal}
                className="btn-gold rounded-2xl px-8 py-4 text-base inline-flex items-center gap-2.5 cursor-pointer"
              >
                <Gift className="h-5 w-5" />
                {revealing ? 'Breaking the seal…' : 'Break the Wax Seal & Reveal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* State 3: Revealed Recipient + Wishlist + Private Tracker + Anonymous Q&A */}
      {recipient && participant.hasRevealed && (
        <div className="grid lg:grid-cols-12 gap-6 animate-reveal">
          {/* Left Main Column */}
          <div className="lg:col-span-8 space-y-6">
            <div className="parchment-card rounded-3xl overflow-hidden">
              <div className="relative px-7 py-8 sm:px-10 sm:py-9 border-b border-[#C8A25A]/30">
                <img
                  src="/images/wishlist-banner-art.svg"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
                />
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.24em] text-[#8A6728] font-semibold">
                      Your Secret Santa Assignment
                    </div>
                    <h3 className="font-serif-display text-4xl sm:text-5xl font-bold text-[#102A23] mt-1">
                      {recipient.displayName}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      disabled={nudging}
                      onClick={handleNudge}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#8A6728]/35 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#6E4F19] hover:bg-white cursor-pointer"
                      title="Send a friendly anonymous nudge to update their wishlist"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      {nudgeSuccess
                        ? 'Nudge Sent!'
                        : nudging
                          ? 'Nudging…'
                          : 'Nudge Wishlist'}
                    </button>
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#102A23] px-4 py-1.5 text-xs font-medium text-[#EBD197]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Keep it a secret!
                    </div>
                  </div>
                </div>
              </div>

              {(recipient.likes || recipient.dislikes || recipient.sizingNotes) && (
                <div className="px-7 py-5 sm:px-10 bg-[#EFE6D3]/45 border-b border-[#C8A25A]/25 grid sm:grid-cols-3 gap-4 text-xs">
                  {recipient.likes && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#173D32] uppercase tracking-wider text-[10px]">
                        <Heart className="h-3.5 w-3.5 text-[#8F2233]" /> Likes &amp; Interests
                      </div>
                      <p className="text-[#2B3D35] leading-relaxed">{recipient.likes}</p>
                    </div>
                  )}
                  {recipient.dislikes && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#173D32] uppercase tracking-wider text-[10px]">
                        <Ban className="h-3.5 w-3.5 text-[#8F2233]" /> Dislikes / Allergies
                      </div>
                      <p className="text-[#2B3D35] leading-relaxed">{recipient.dislikes}</p>
                    </div>
                  )}
                  {recipient.sizingNotes && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#173D32] uppercase tracking-wider text-[10px]">
                        <Ruler className="h-3.5 w-3.5 text-[#8A6728]" /> Sizing Notes
                      </div>
                      <p className="text-[#2B3D35] leading-relaxed">{recipient.sizingNotes}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="p-7 sm:p-10 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif-display text-2xl font-semibold text-[#102A23]">
                    {recipient.displayName}&apos;s Wishlist
                  </h4>
                  <span className="text-xs font-medium text-[#5D7066]">
                    {wishlist.length} {wishlist.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {wishlist.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#C8A25A]/50 bg-white/55 p-8 text-center space-y-3">
                    <Gift className="h-8 w-8 text-[#B58C40] mx-auto opacity-80" />
                    <p className="text-sm font-medium text-[#1D352C]">
                      {recipient.displayName} hasn&apos;t added any wishlist items yet.
                    </p>
                    <button
                      type="button"
                      disabled={nudging}
                      onClick={handleNudge}
                      className="btn-gold rounded-xl px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <BellRing className="h-4 w-4" />
                      {nudgeSuccess
                        ? 'Anonymous Nudge Delivered!'
                        : 'Send Anonymous Wishlist Nudge'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {wishlist.map((item) => {
                      const badge = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.medium;
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white/85 border border-[#C8A25A]/30 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col sm:flex-row gap-4"
                        >
                          {item.image_url && (
                            <img
                              src={item.image_url}
                              alt={item.title}
                              className="h-24 w-24 rounded-xl object-cover border border-[#C8A25A]/30 shrink-0 bg-[#F4EFE4]"
                            />
                          )}
                          <div className="flex-1 flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h5 className="text-base font-semibold text-[#102A23]">
                                  {item.title}
                                </h5>
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                                {item.price && (
                                  <span className="rounded-full bg-[#F2EAD9] px-2.5 py-0.5 text-[11px] font-semibold text-[#5C451C]">
                                    {item.price}
                                  </span>
                                )}
                              </div>
                              {item.description && (
                                <p className="text-sm text-[#3A4D44] leading-relaxed pt-1">
                                  {item.description}
                                </p>
                              )}
                            </div>

                            {item.url && (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#102A23] px-3.5 py-2 text-xs font-semibold text-[#EBD197] hover:bg-[#193E34] transition-colors shrink-0"
                              >
                                <span>View Link</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Sidebar: Private Gift & Budget Tracker + Anonymous Q&A */}
          <div className="lg:col-span-4 space-y-6">
            <div className="pine-glass-card rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#EBD197]">
                    Private To You
                  </div>
                  <h4 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
                    Gift &amp; Budget Tracker
                  </h4>
                </div>
                {savedToast && (
                  <span className="inline-flex items-center gap-1 text-xs text-[#EBD197]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'planning', label: 'Planning', icon: ClipboardList },
                  { id: 'purchased', label: 'Bought', icon: ShoppingBag },
                  { id: 'wrapped', label: 'Wrapped', icon: PackageCheck },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSaveTracker(id, giftNotes, giftSpent)}
                    className={`rounded-xl py-2.5 px-2 text-xs font-medium flex flex-col items-center gap-1 border transition-all cursor-pointer ${
                      giftStatus === id
                        ? 'bg-[#C8A25A]/22 border-[#EBD197] text-[#FBF8F1]'
                        : 'bg-[#071511]/55 border-[#C8A25A]/20 text-[#B7C9BF] hover:border-[#C8A25A]/45'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#EBD197]" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label className="text-[#C8D6CE]">Amount Spent (Private)</label>
                  {group.budget && (
                    <span className="text-[11px] text-[#EBD197]">Budget: {group.budget}</span>
                  )}
                </div>
                <input
                  type="text"
                  value={giftSpent}
                  onChange={(e) => setGiftSpent(e.target.value)}
                  placeholder="e.g. £42.00"
                  className="w-full rounded-xl bg-[#071511]/70 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-[#C8D6CE]">Private Gift Ideas &amp; Notes</label>
                <textarea
                  rows={3}
                  value={giftNotes}
                  onChange={(e) => setGiftNotes(e.target.value)}
                  placeholder="Jot down gift ideas, delivery tracking, or wrapping notes…"
                  className="w-full rounded-xl bg-[#071511]/70 border border-[#C8A25A]/25 p-3 text-xs text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                />
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={() => handleSaveTracker(giftStatus, giftNotes, giftSpent)}
                  className="w-full rounded-xl border border-[#C8A25A]/40 bg-[#C8A25A]/15 py-2 text-xs font-semibold text-[#EBD197] hover:bg-[#C8A25A]/25 transition-colors cursor-pointer"
                >
                  {savingNotes ? 'Saving…' : 'Save Private Tracker'}
                </button>
              </div>
            </div>

            <div className="pine-glass-card rounded-3xl p-6 space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-[#EBD197]">
                  <MessageSquare className="h-3 w-3" />
                  100% Anonymous
                </div>
                <h4 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
                  Ask {recipient.displayName}
                </h4>
                <p className="text-xs text-[#B9CBC1]/80 mt-0.5">
                  Need a size, color preference, or hint? Your identity stays completely hidden.
                </p>
              </div>

              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {messages.length === 0 ? (
                  <div className="rounded-xl bg-[#071511]/45 border border-[#C8A25A]/15 p-3.5 text-xs text-[#9EB4A8] text-center">
                    No messages yet. Ask an anonymous question below!
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.sender_role === 'santa'
                          ? 'bg-[#C8A25A]/20 border border-[#C8A25A]/35 text-[#FBF8F1] ml-4'
                          : 'bg-[#071511]/70 border border-[#2C5E4D]/50 text-[#D8E5DE] mr-4'
                      }`}
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[#EBD197] mb-0.5 font-semibold">
                        {m.sender_role === 'santa' ? 'You (Secret Santa)' : recipient.displayName}
                      </div>
                      {m.message}
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Ask anonymously…"
                  className="flex-1 rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-xs text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !messageText.trim()}
                  className="btn-gold rounded-xl px-3.5 py-2.5 flex items-center justify-center cursor-pointer"
                  aria-label="Send anonymous question"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
