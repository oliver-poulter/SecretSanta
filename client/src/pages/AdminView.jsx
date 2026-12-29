import { useEffect, useState } from 'react';
import {
  Plus,
  Users,
  Copy,
  Check,
  Shuffle,
  Trash2,
  RefreshCw,
  ShieldCheck,
  Link2,
  Ban,
  Calendar,
  Wallet,
  MapPin,
  Sparkles,
  UserPlus,
  Download,
  CopyPlus,
  PartyPopper,
  KeyRound,
  Palette,
  Mail,
  Bell,
  Pencil,
} from 'lucide-react';
import { apiRequest, getStoredToken } from '../api';

const THEME_OPTIONS = [
  { id: 'pine', label: 'Midnight Pine & Gold', swatch: '#123128' },
  { id: 'frost', label: 'Winter Frost & Silver', swatch: '#142942' },
  { id: 'crimson', label: 'Velvet Crimson', swatch: '#3E121E' },
];

export default function AdminView({ onGroupChanged, onThemePreview }) {
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [notifStatus, setNotifStatus] = useState({ smtpConfigured: false, webhookConfigured: false });
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newGroup, setNewGroup] = useState({
    name: '',
    description: '',
    budget: '',
    exchangeDate: '',
    location: '',
    theme: 'pine',
    participantsText: '',
  });
  const [creating, setCreating] = useState(false);

  const [newNamesText, setNewNamesText] = useState('');
  const [addingNames, setAddingNames] = useState(false);

  const [exGiver, setExGiver] = useState('');
  const [exBlocked, setExBlocked] = useState('');
  const [exMutual, setExMutual] = useState(true);

  const [drawing, setDrawing] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [editingGroup, setEditingGroup] = useState(false);
  const [editGroupForm, setEditGroupForm] = useState({
    name: '',
    description: '',
    budget: '',
    exchangeDate: '',
    location: '',
  });
  const [savingGroup, setSavingGroup] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');
  const [error, setError] = useState('');

  const showBanner = (msg) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 4000);
  };

  const loadGroups = async (preferredId = null) => {
    setLoadingList(true);
    try {
      const [res, status] = await Promise.all([
        apiRequest('/api/admin/groups'),
        apiRequest('/api/admin/notification-status'),
      ]);
      setGroups(res.groups || []);
      setNotifStatus(status);
      const targetId =
        preferredId ||
        (res.groups?.some((g) => g.id === selectedGroupId)
          ? selectedGroupId
          : res.groups?.[0]?.id || null);
      setSelectedGroupId(targetId);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  };

  const loadDetail = async (groupId) => {
    if (!groupId) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    try {
      const res = await apiRequest(`/api/admin/groups/${groupId}`);
      setDetail(res);
      setEditingGroup(false);
      onThemePreview?.(res.group.theme || 'pine');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    if (selectedGroupId) loadDetail(selectedGroupId);
  }, [selectedGroupId]);

  const copyText = async (text, key) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      setError('Could not access clipboard.');
    }
  };

  const buildClaimUrl = (code) => `${window.location.origin}/?code=${encodeURIComponent(code)}`;

  const handleDownloadBackup = async () => {
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { Authorization: `Bearer ${getStoredToken()}` },
      });
      if (!res.ok) throw new Error('Backup download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `noel-atelier-backup-${new Date().toISOString().slice(0, 10)}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
      showBanner('SQLite database backup downloaded.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroup.name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const initialParticipants = newGroup.participantsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiRequest('/api/admin/groups', {
        method: 'POST',
        body: {
          name: newGroup.name.trim(),
          description: newGroup.description.trim(),
          budget: newGroup.budget.trim(),
          exchangeDate: newGroup.exchangeDate.trim(),
          location: newGroup.location.trim(),
          theme: newGroup.theme,
          initialParticipants,
        },
      });
      setNewGroup({
        name: '',
        description: '',
        budget: '',
        exchangeDate: '',
        location: '',
        theme: 'pine',
        participantsText: '',
      });
      setShowCreate(false);
      await loadGroups(res.id);
      onGroupChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const openEditGroup = () => {
    if (!detail?.group) return;
    setEditGroupForm({
      name: detail.group.name || '',
      description: detail.group.description || '',
      budget: detail.group.budget || '',
      exchangeDate: detail.group.exchangeDate || '',
      location: detail.group.location || '',
    });
    setEditingGroup(true);
  };

  const handleSaveGroupDetails = async (e) => {
    e.preventDefault();
    if (!editGroupForm.name.trim()) return;
    setSavingGroup(true);
    setError('');
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}`, {
        method: 'PATCH',
        body: editGroupForm,
      });
      setEditingGroup(false);
      await Promise.all([loadDetail(selectedGroupId), loadGroups(selectedGroupId)]);
      onGroupChanged?.();
      showBanner('Group details updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingGroup(false);
    }
  };

  const handleThemeChange = async (nextTheme) => {
    if (!selectedGroupId) return;
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}`, {
        method: 'PATCH',
        body: { theme: nextTheme },
      });
      setDetail((prev) => (prev ? { ...prev, group: { ...prev.group, theme: nextTheme } } : prev));
      onThemePreview?.(nextTheme);
      onGroupChanged?.();
      showBanner(`Theme switched to ${THEME_OPTIONS.find((t) => t.id === nextTheme)?.label}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCloneGroup = async () => {
    if (!detail) return;
    setCloning(true);
    setError('');
    try {
      const res = await apiRequest(`/api/admin/groups/${selectedGroupId}/clone`, {
        method: 'POST',
        body: { preventRepeats: true, keepLinkedAccounts: true },
      });
      await loadGroups(res.id);
      onGroupChanged?.();
      showBanner(
        `Cloned "${res.name}" with ${res.repeatExclusionsAdded} no-repeat exclusions from last year!`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setCloning(false);
    }
  };

  const handleToggleBigReveal = async () => {
    if (!detail) return;
    const enabling = !detail.group.bigRevealAt;
    if (
      enabling &&
      !window.confirm(
        'Unlock Big Reveal mode? Every guest in this group will be able to see who bought for whom!'
      )
    ) {
      return;
    }
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}/big-reveal`, {
        method: 'POST',
        body: { enable: enabling },
      });
      await Promise.all([loadDetail(selectedGroupId), loadGroups(selectedGroupId)]);
      onGroupChanged?.();
      showBanner(
        enabling
          ? 'Big Reveal unlocked! Guests can now see the full Secret Santa chain.'
          : 'Big Reveal hidden again.'
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddParticipants = async (e) => {
    e.preventDefault();
    const names = newNamesText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;

    setAddingNames(true);
    setError('');
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}/participants`, {
        method: 'POST',
        body: { names },
      });
      setNewNamesText('');
      await Promise.all([loadDetail(selectedGroupId), loadGroups(selectedGroupId)]);
      showBanner(`Added ${names.length} participant${names.length > 1 ? 's' : ''} with unique codes.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingNames(false);
    }
  };

  const handleRemoveParticipant = async (participantId) => {
    if (!window.confirm('Remove this participant from the group?')) return;
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}/participants/${participantId}`, {
        method: 'DELETE',
      });
      await Promise.all([loadDetail(selectedGroupId), loadGroups(selectedGroupId)]);
      onGroupChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRegenerateCode = async (participantId) => {
    try {
      await apiRequest(
        `/api/admin/groups/${selectedGroupId}/participants/${participantId}/regenerate-code`,
        { method: 'POST' }
      );
      await loadDetail(selectedGroupId);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResetPasswordLink = async (p) => {
    try {
      const res = await apiRequest(
        `/api/admin/groups/${selectedGroupId}/participants/${p.id}/reset-password-link`,
        { method: 'POST' }
      );
      const resetUrl = `${window.location.origin}/?reset=${encodeURIComponent(res.token)}`;
      await copyText(resetUrl, `reset-${p.id}`);
      showBanner(`One-time 24h password reset link copied for ${p.displayName}!`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleEmailInvite = async (p) => {
    const email = p.userEmail || window.prompt(`Enter email address to send ${p.displayName}'s invite:`);
    if (!email) return;
    try {
      await apiRequest(
        `/api/admin/groups/${selectedGroupId}/participants/${p.id}/send-invite-email`,
        {
          method: 'POST',
          body: { email, baseUrl: window.location.origin },
        }
      );
      showBanner(`Invitation email sent to ${email}!`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddExclusion = async (e) => {
    e.preventDefault();
    if (!exGiver || !exBlocked || exGiver === exBlocked) return;
    setError('');
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}/exclusions`, {
        method: 'POST',
        body: { giverId: Number(exGiver), blockedId: Number(exBlocked), bidirectional: exMutual },
      });
      setExGiver('');
      setExBlocked('');
      await loadDetail(selectedGroupId);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteExclusion = async (exclusionId) => {
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}/exclusions/${exclusionId}`, {
        method: 'DELETE',
      });
      await loadDetail(selectedGroupId);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDrawNames = async () => {
    if (
      detail?.group?.drawnAt &&
      !window.confirm(
        'Names have already been drawn. Re-drawing will assign brand-new matches and reset reveals. Continue?'
      )
    ) {
      return;
    }
    setDrawing(true);
    setError('');
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}/draw`, { method: 'POST' });
      await Promise.all([loadDetail(selectedGroupId), loadGroups(selectedGroupId)]);
      onGroupChanged?.();
      showBanner('Secret Santa names have been drawn! Everyone can now reveal their match.');
    } catch (err) {
      setError(err.message);
    } finally {
      setDrawing(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm(`Delete "${detail.group.name}" and all its participants?`)) return;
    try {
      await apiRequest(`/api/admin/groups/${selectedGroupId}`, { method: 'DELETE' });
      setDetail(null);
      await loadGroups(null);
      onGroupChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCopyAllInvites = () => {
    if (!detail) return;
    const lines = detail.participants.map(
      (p) => `${p.displayName}\nCode: ${p.inviteCode}\nLink: ${buildClaimUrl(p.inviteCode)}`
    );
    const header = `🎄 ${detail.group.name} — Secret Santa Invitations\n${
      detail.group.budget ? `Budget: ${detail.group.budget}\n` : ''
    }${detail.group.exchangeDate ? `Exchange Date: ${detail.group.exchangeDate}\n` : ''}\n`;
    copyText(header + lines.join('\n\n'), 'all-invites');
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="pine-glass-card rounded-3xl p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.22em] text-[#EBD197]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Host Studio
          </div>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#FBF8F1] mt-0.5">
            Secret Santa Groups &amp; Invitations
          </h2>
          <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-[#C8D6CE]/85">
            <span className="inline-flex items-center gap-1">
              <Bell className="h-3 w-3 text-[#EBD197]" />
              SMTP Email: <strong>{notifStatus.smtpConfigured ? 'Active' : 'Off'}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              Webhook: <strong>{notifStatus.webhookConfigured ? 'Active' : 'Off'}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="rounded-xl border border-[#C8A25A]/35 bg-[#071511]/60 px-4 py-3 text-xs font-medium text-[#EBD197] hover:bg-[#173D32] inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            DB Backup
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="btn-gold rounded-xl px-5 py-3 text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Group
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#B83247]/60 bg-[#621522]/60 px-5 py-3 text-xs text-[#FFE1E6]">
          {error}
        </div>
      )}
      {bannerMsg && (
        <div className="rounded-2xl border border-[#C8A25A]/45 bg-[#184436]/80 px-5 py-3 text-xs text-[#F3DFA9] flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0" />
          {bannerMsg}
        </div>
      )}

      {/* Create New Group Panel */}
      {showCreate && (
        <form onSubmit={handleCreateGroup} className="pine-glass-card rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
              Create a New Group
            </h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs text-[#C8D6CE] hover:text-[#FBF8F1] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                Group Name *
              </label>
              <input
                type="text"
                required
                value={newGroup.name}
                onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })}
                placeholder="e.g. Bennett Family Christmas 2026"
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                Gift Budget
              </label>
              <input
                type="text"
                value={newGroup.budget}
                onChange={(e) => setNewGroup({ ...newGroup, budget: e.target.value })}
                placeholder="e.g. £45 or $50"
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                Exchange Date
              </label>
              <input
                type="date"
                value={newGroup.exchangeDate}
                onChange={(e) => setNewGroup({ ...newGroup, exchangeDate: e.target.value })}
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                Holiday Palette
              </label>
              <select
                value={newGroup.theme}
                onChange={(e) => setNewGroup({ ...newGroup, theme: e.target.value })}
                className="w-full rounded-xl bg-[#071511]/90 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1]"
              >
                {THEME_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                Location / Venue
              </label>
              <input
                type="text"
                value={newGroup.location}
                onChange={(e) => setNewGroup({ ...newGroup, location: e.target.value })}
                placeholder="e.g. Mum's House or Office Lounge"
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                Event Note (Optional)
              </label>
              <input
                type="text"
                value={newGroup.description}
                onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })}
                placeholder="e.g. Mulled wine at 6pm, gift opening at 7:30pm!"
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                Initial Participant Names (one per line or comma-separated)
              </label>
              <textarea
                rows={4}
                value={newGroup.participantsText}
                onChange={(e) => setNewGroup({ ...newGroup, participantsText: e.target.value })}
                placeholder={'Alice\nBen\nClara\nDavid'}
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-[#C8A25A]/30 px-4 py-2.5 text-xs text-[#D8E2DC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="btn-gold rounded-xl px-6 py-2.5 text-sm cursor-pointer"
            >
              {creating ? 'Creating…' : 'Create Group & Generate Codes'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs uppercase tracking-[0.2em] text-[#EBD197] px-1">
            Your Groups ({groups.length})
          </div>
          {loadingList ? (
            <div className="pine-glass-card rounded-2xl p-6 text-xs text-[#C8D6CE]">
              Loading groups…
            </div>
          ) : groups.length === 0 ? (
            <div className="pine-glass-card rounded-2xl p-6 text-center space-y-2">
              <Users className="h-7 w-7 text-[#C8A25A] mx-auto opacity-80" />
              <div className="text-sm font-medium text-[#FBF8F1]">No groups yet</div>
              <p className="text-xs text-[#B5C6BD]">
                Click &ldquo;New Group&rdquo; above to get started.
              </p>
            </div>
          ) : (
            groups.map((g) => {
              const active = g.id === selectedGroupId;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`w-full text-left rounded-2xl p-4 transition-all cursor-pointer border ${
                    active
                      ? 'bg-white/12 border-[#EBD197] shadow-lg backdrop-blur-md'
                      : 'bg-black/25 border-[#C8A25A]/20 hover:border-[#C8A25A]/45 backdrop-blur-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-serif-display text-xl font-semibold text-[#FBF8F1]">
                      {g.name}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                        g.bigRevealAt
                          ? 'bg-[#7A1E2C]/60 text-[#FFD9DF]'
                          : g.drawnAt
                            ? 'bg-[#C8A25A]/20 text-[#F3DFA9]'
                            : 'bg-[#071511]/70 text-[#9FB3A8]'
                      }`}
                    >
                      {g.bigRevealAt ? 'Revealed' : g.drawnAt ? 'Drawn' : 'Draft'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#C8D6CE]/85">
                    <span>{g.participantCount} guests</span>
                    <span>
                      {g.claimedCount}/{g.participantCount} claimed
                    </span>
                    {g.budget && <span>{g.budget}</span>}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {loadingDetail && (
            <div className="pine-glass-card rounded-3xl p-10 text-center text-sm text-[#C8D6CE]">
              Loading group details…
            </div>
          )}

          {!loadingDetail && detail && (
            <>
              {/* Group Overview, Theme, Clone, Big Reveal & Draw */}
              <div className="pine-glass-card rounded-3xl p-6 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="font-serif-display text-3xl font-semibold text-[#FBF8F1]">
                      {detail.group.name}
                    </h3>
                    {detail.group.description && (
                      <p className="text-xs text-[#C8D6CE]/80 mt-1">{detail.group.description}</p>
                    )}
                    <div className="flex flex-wrap gap-3 mt-3 text-xs text-[#D8E2DC]">
                      {detail.group.budget && (
                        <span className="inline-flex items-center gap-1 text-[#EBD197]">
                          <Wallet className="h-3.5 w-3.5" /> {detail.group.budget}
                        </span>
                      )}
                      {detail.group.exchangeDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#EBD197]" />{' '}
                          {detail.group.exchangeDate}
                        </span>
                      )}
                      {detail.group.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#EBD197]" /> {detail.group.location}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={drawing || detail.participants.length < 3}
                      onClick={handleDrawNames}
                      className="btn-crimson rounded-xl px-4 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Shuffle className="h-4 w-4" />
                      {drawing
                        ? 'Drawing…'
                        : detail.group.drawnAt
                          ? 'Re-Draw Names'
                          : 'Draw Names'}
                    </button>

                    {detail.group.drawnAt && (
                      <button
                        type="button"
                        onClick={handleToggleBigReveal}
                        className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                          detail.group.bigRevealAt
                            ? 'bg-[#C8A25A]/25 border-[#EBD197] text-[#FBF8F1]'
                            : 'bg-[#071511]/65 border-[#C8A25A]/35 text-[#EBD197] hover:bg-[#173D32]'
                        }`}
                      >
                        <PartyPopper className="h-3.5 w-3.5" />
                        {detail.group.bigRevealAt ? 'Hide Big Reveal' : 'Big Reveal'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={cloning}
                      onClick={handleCloneGroup}
                      className="rounded-xl border border-[#C8A25A]/35 bg-[#071511]/65 px-3.5 py-2.5 text-xs font-medium text-[#EBD197] hover:bg-[#173D32] inline-flex items-center gap-1.5 cursor-pointer"
                      title="Clone group for next year and automatically prevent repeat matches"
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                      {cloning ? 'Cloning…' : 'Clone Next Year'}
                    </button>

                    <button
                      type="button"
                      onClick={openEditGroup}
                      className="rounded-xl border border-[#C8A25A]/35 bg-black/30 p-2.5 text-[#EBD197] hover:bg-white/10 cursor-pointer"
                      title="Edit group details"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleDeleteGroup}
                      className="rounded-xl border border-[#A72A3E]/40 bg-[#5C131F]/40 p-2.5 text-[#FFD9DF] hover:bg-[#7A1E2C]/60 cursor-pointer"
                      title="Delete group"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {editingGroup && (
                  <form
                    onSubmit={handleSaveGroupDetails}
                    className="rounded-2xl bg-black/30 border border-[#C8A25A]/30 p-4 space-y-3"
                  >
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-[#EBD197] mb-1">
                          Group Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={editGroupForm.name}
                          onChange={(e) =>
                            setEditGroupForm({ ...editGroupForm, name: e.target.value })
                          }
                          className="w-full rounded-xl bg-black/40 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-[#EBD197] mb-1">
                          Budget
                        </label>
                        <input
                          type="text"
                          value={editGroupForm.budget}
                          onChange={(e) =>
                            setEditGroupForm({ ...editGroupForm, budget: e.target.value })
                          }
                          className="w-full rounded-xl bg-black/40 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-[#EBD197] mb-1">
                          Exchange Date
                        </label>
                        <input
                          type="date"
                          value={editGroupForm.exchangeDate}
                          onChange={(e) =>
                            setEditGroupForm({ ...editGroupForm, exchangeDate: e.target.value })
                          }
                          className="w-full rounded-xl bg-black/40 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-[#EBD197] mb-1">
                          Location / Venue
                        </label>
                        <input
                          type="text"
                          value={editGroupForm.location}
                          onChange={(e) =>
                            setEditGroupForm({ ...editGroupForm, location: e.target.value })
                          }
                          className="w-full rounded-xl bg-black/40 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] uppercase tracking-wider text-[#EBD197] mb-1">
                          Event Note
                        </label>
                        <input
                          type="text"
                          value={editGroupForm.description}
                          onChange={(e) =>
                            setEditGroupForm({ ...editGroupForm, description: e.target.value })
                          }
                          className="w-full rounded-xl bg-black/40 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1]"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingGroup(false)}
                        className="rounded-xl border border-[#C8A25A]/25 px-3.5 py-1.5 text-xs text-[#D8E2DC] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingGroup}
                        className="btn-gold rounded-xl px-4 py-1.5 text-xs cursor-pointer"
                      >
                        {savingGroup ? 'Saving…' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Holiday Palette Selector */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#071511]/55 border border-[#C8A25A]/20 px-4 py-3 text-xs">
                  <div className="inline-flex items-center gap-2 text-[#D8E2DC]">
                    <Palette className="h-4 w-4 text-[#EBD197]" />
                    <span>Group Holiday Palette:</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {THEME_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleThemeChange(t.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 border cursor-pointer transition-all ${
                          detail.group.theme === t.id
                            ? 'border-[#EBD197] bg-[#C8A25A]/20 text-[#FBF8F1]'
                            : 'border-[#C8A25A]/20 bg-[#071511]/60 text-[#B8CAC0] hover:border-[#C8A25A]/45'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/40"
                          style={{ backgroundColor: t.swatch }}
                        />
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#071511]/45 border border-[#C8A25A]/15 px-4 py-3 text-xs text-[#C8D6CE] flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#EBD197] shrink-0" />
                  <span>
                    <strong className="text-[#FBF8F1]">Spoiler-Free Guarantee:</strong> Pairings
                    stay hidden here even for admins until you unlock Big Reveal after the exchange.
                  </span>
                </div>
              </div>

              {/* Guests & Unique Login Codes */}
              <div className="parchment-card rounded-3xl p-6 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-serif-display text-2xl font-semibold text-[#102A23]">
                      Guests &amp; Unique Login Codes ({detail.participants.length})
                    </h4>
                    <p className="text-xs text-[#4C6156]">
                      Share each person&apos;s unique code or link, or generate a one-time password
                      reset link if someone forgets their login.
                    </p>
                  </div>

                  {detail.participants.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyAllInvites}
                      className="rounded-xl bg-[#102A23] px-3.5 py-2 text-xs font-semibold text-[#EBD197] hover:bg-[#193E34] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'all-invites' ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Copied All!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy All Invites
                        </>
                      )}
                    </button>
                  )}
                </div>

                <form onSubmit={handleAddParticipants} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={newNamesText}
                    onChange={(e) => setNewNamesText(e.target.value)}
                    placeholder="Add names (e.g. Sophie, Oliver, Emma)…"
                    className="flex-1 rounded-xl bg-white border border-[#C8A25A]/40 px-4 py-2.5 text-sm text-[#102A23] placeholder:text-[#7D8F86] focus:outline-none focus:border-[#102A23]"
                  />
                  <button
                    type="submit"
                    disabled={addingNames || !newNamesText.trim()}
                    className="btn-gold rounded-xl px-5 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <UserPlus className="h-4 w-4" />
                    {addingNames ? 'Adding…' : 'Add & Generate Code'}
                  </button>
                </form>

                <div className="space-y-2.5">
                  {detail.participants.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-white/90 border border-[#C8A25A]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#102A23]">{p.displayName}</span>
                          {p.claimed ? (
                            <span className="rounded-full bg-[#173D32]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#173D32]">
                              Active · {p.userEmail}
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#C8A25A]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#7C5A1D]">
                              Awaiting Claim
                            </span>
                          )}
                          {detail.group.drawnAt && p.hasRevealed && (
                            <span className="rounded-full bg-[#7A1E2C]/10 px-2 py-0.5 text-[10px] font-semibold text-[#7A1E2C]">
                              Revealed
                            </span>
                          )}
                          <span className="text-[11px] text-[#5C7065]">
                            {p.wishlistCount} wishlist {p.wishlistCount === 1 ? 'item' : 'items'}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                          <code className="rounded-lg bg-[#F2EAD9] px-2.5 py-1 text-xs font-mono font-semibold text-[#102A23] tracking-wider">
                            {p.inviteCode}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(p.inviteCode, `code-${p.id}`)}
                            className="text-xs text-[#173D32] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedKey === `code-${p.id}` ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" /> Code
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(buildClaimUrl(p.inviteCode), `link-${p.id}`)}
                            className="text-xs text-[#7A1E2C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedKey === `link-${p.id}` ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> Link Copied
                              </>
                            ) : (
                              <>
                                <Link2 className="h-3.5 w-3.5" /> Invite Link
                              </>
                            )}
                          </button>
                          {notifStatus.smtpConfigured && (
                            <button
                              type="button"
                              onClick={() => handleEmailInvite(p)}
                              className="text-xs text-[#5B451B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Mail className="h-3.5 w-3.5" /> Email Invite
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 self-end sm:self-center">
                        {p.claimed ? (
                          <button
                            type="button"
                            onClick={() => handleResetPasswordLink(p)}
                            className="rounded-lg border border-[#C8A25A]/45 px-2.5 py-2 text-[11px] font-medium text-[#173D32] hover:bg-[#F2EAD9] inline-flex items-center gap-1 cursor-pointer"
                            title="Copy one-time password reset link"
                          >
                            {copiedKey === `reset-${p.id}` ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> Reset Link Copied
                              </>
                            ) : (
                              <>
                                <KeyRound className="h-3.5 w-3.5" /> Reset PW
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRegenerateCode(p.id)}
                            className="rounded-lg border border-[#C8A25A]/35 p-2 text-[#4B6055] hover:bg-[#F2EAD9] cursor-pointer"
                            title="Regenerate invite code"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveParticipant(p.id)}
                          className="rounded-lg border border-[#7A1E2C]/25 p-2 text-[#7A1E2C] hover:bg-[#7A1E2C]/10 cursor-pointer"
                          title="Remove guest"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exclusion Rules */}
              <div className="pine-glass-card rounded-3xl p-6 sm:p-7 space-y-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-[#EBD197]">
                    <Ban className="h-3.5 w-3.5" />
                    Optional Rules
                  </div>
                  <h4 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
                    Exclusion Pairs
                  </h4>
                  <p className="text-xs text-[#C8D6CE]/80">
                    Prevent partners, spouses, or last year&apos;s matches from drawing each other.
                  </p>
                </div>

                <form onSubmit={handleAddExclusion} className="grid sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-[#EBD197] mb-1">Person A</label>
                    <select
                      value={exGiver}
                      onChange={(e) => setExGiver(e.target.value)}
                      className="w-full rounded-xl bg-[#071511]/90 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1]"
                    >
                      <option value="">Select guest…</option>
                      {detail.participants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-[#EBD197] mb-1">Cannot Draw</label>
                    <select
                      value={exBlocked}
                      onChange={(e) => setExBlocked(e.target.value)}
                      className="w-full rounded-xl bg-[#071511]/90 border border-[#C8A25A]/25 px-3 py-2 text-xs text-[#FBF8F1]"
                    >
                      <option value="">Select guest…</option>
                      {detail.participants
                        .filter((p) => String(p.id) !== String(exGiver))
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.displayName}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4 flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#D8E2DC] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exMutual}
                        onChange={(e) => setExMutual(e.target.checked)}
                        className="accent-[#C8A25A]"
                      />
                      Mutual
                    </label>
                    <button
                      type="submit"
                      disabled={!exGiver || !exBlocked}
                      className="btn-gold rounded-xl px-4 py-2 text-xs cursor-pointer"
                    >
                      Add Rule
                    </button>
                  </div>
                </form>

                {detail.exclusions.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {detail.exclusions.map((ex) => (
                      <span
                        key={ex.id}
                        className="inline-flex items-center gap-2 rounded-full border border-[#C8A25A]/30 bg-[#071511]/65 px-3.5 py-1.5 text-xs text-[#EBD197]"
                      >
                        <span>
                          {ex.giverName} ↛ {ex.blockedName}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteExclusion(ex.id)}
                          className="text-[#C8D6CE] hover:text-[#FFD9DF] cursor-pointer"
                          aria-label="Remove exclusion"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
