import { useEffect, useState } from 'react';
import {
  Plus,
  ExternalLink,
  Trash2,
  Pencil,
  Check,
  X,
  Heart,
  Ban,
  Ruler,
  MessageSquare,
  Send,
  Sparkles,
  Gift,
  Wand2,
  ImagePlus,
  BellRing,
} from 'lucide-react';
import { apiRequest } from '../api';

const EMPTY_FORM = {
  title: '',
  description: '',
  url: '',
  imageUrl: '',
  price: '',
  priority: 'medium',
};

const PRIORITY_BADGE = {
  high: { label: 'Dream Gift', cls: 'bg-[#7A1E2C]/12 text-[#7A1E2C] border-[#7A1E2C]/25' },
  medium: { label: 'Would Love', cls: 'bg-[#C8A25A]/18 text-[#7C5A1D] border-[#C8A25A]/35' },
  low: { label: 'Nice Idea', cls: 'bg-[#173D32]/10 text-[#173D32] border-[#173D32]/20' },
};

export default function WishlistView({ participantId, groupName }) {
  const [items, setItems] = useState([]);
  const [prefs, setPrefs] = useState({ likes: '', dislikes: '', sizingNotes: '' });
  const [nudge, setNudge] = useState({ count: 0, lastNudgedAt: null });
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [previewingUrl, setPreviewingUrl] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [error, setError] = useState('');

  const loadWishlist = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/api/my/participations/${participantId}/wishlist`);
      setItems(res.items || []);
      setPrefs(res.preferences || { likes: '', dislikes: '', sizingNotes: '' });
      setNudge(res.nudge || { count: 0, lastNudgedAt: null });
      setMessages(res.messagesFromSanta || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (participantId) loadWishlist();
  }, [participantId]);

  const handleAutoFillFromUrl = async () => {
    if (!form.url.trim()) return;
    setPreviewingUrl(true);
    setError('');
    try {
      const preview = await apiRequest('/api/utils/link-preview', {
        method: 'POST',
        body: { url: form.url.trim() },
      });
      setForm((prev) => ({
        ...prev,
        url: preview.url || prev.url,
        title: prev.title || preview.title || '',
        description: prev.description || preview.description || '',
        price: prev.price || preview.price || '',
        imageUrl: prev.imageUrl || preview.imageUrl || '',
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setPreviewingUrl(false);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2.4 * 1024 * 1024) {
      setError('Please choose an image smaller than 2.4 MB.');
      return;
    }
    setUploadingImg(true);
    setError('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiRequest('/api/uploads/wishlist-image', {
          method: 'POST',
          body: { dataUrl: reader.result },
        });
        setForm((prev) => ({ ...prev, imageUrl: res.imageUrl }));
      } catch (err) {
        setError(err.message);
      } finally {
        setUploadingImg(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      if (editingId) {
        const res = await apiRequest(
          `/api/my/participations/${participantId}/wishlist/${editingId}`,
          { method: 'PATCH', body: form }
        );
        setItems((prev) => prev.map((it) => (it.id === editingId ? res.item : it)));
        setEditingId(null);
      } else {
        const res = await apiRequest(`/api/my/participations/${participantId}/wishlist`, {
          method: 'POST',
          body: form,
        });
        setItems((prev) => [res.item, ...prev]);
      }
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description || '',
      url: item.url || '',
      imageUrl: item.image_url || '',
      price: item.price || '',
      priority: item.priority || 'medium',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (itemId) => {
    try {
      await apiRequest(`/api/my/participations/${participantId}/wishlist/${itemId}`, {
        method: 'DELETE',
      });
      setItems((prev) => prev.filter((it) => it.id !== itemId));
      if (editingId === itemId) {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await apiRequest(`/api/my/participations/${participantId}/preferences`, {
        method: 'PATCH',
        body: prefs,
      });
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await apiRequest(
        `/api/my/participations/${participantId}/messages/to-santa`,
        {
          method: 'POST',
          body: { message: replyText.trim() },
        }
      );
      setMessages((prev) => [...prev, res.message]);
      setReplyText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingReply(false);
    }
  };

  if (loading) {
    return (
      <div className="pine-glass-card rounded-3xl p-12 text-center text-[#D8E2DC]">
        Loading your wishlist…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Anonymous Santa Nudge Banner */}
      {nudge.count > 0 && (
        <div className="rounded-2xl border border-[#EBD197]/45 bg-[#1B4537]/85 px-5 py-3.5 text-xs text-[#F7E9C2] flex items-center gap-3 shadow-lg">
          <BellRing className="h-4.5 w-4.5 text-[#EBD197] shrink-0" />
          <span>
            <strong>Psst! Your Secret Santa is peeking at your list</strong> — they sent you a
            friendly anonymous nudge to add a few gift ideas or sizing hints!
          </span>
        </div>
      )}

      {/* Luxury Stationery Header Banner */}
      <div className="parchment-card rounded-3xl overflow-hidden relative">
        <img
          src="/images/wishlist-banner-art.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div className="relative z-10 px-7 py-8 sm:px-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.22em] text-[#8A6728] font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              {groupName || 'Secret Santa'}
            </div>
            <h2 className="font-serif-display text-4xl font-bold text-[#102A23] mt-1">
              My Holiday Wishlist
            </h2>
            <p className="text-sm text-[#354A41] mt-1 max-w-xl">
              Add gift ideas with descriptions, web links (with smart auto-fill!), or local photos.
              Only your Secret Santa will see this list when shopping for you.
            </p>
          </div>
          <div className="rounded-2xl bg-[#102A23] text-[#EBD197] px-5 py-3 text-center shrink-0 self-start sm:self-center">
            <div className="font-serif-display text-3xl font-bold leading-none">{items.length}</div>
            <div className="text-[10px] uppercase tracking-[0.18em] mt-1 text-[#D4DFD9]">
              Saved Wishes
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#B83247]/60 bg-[#621522]/60 px-5 py-3 text-xs text-[#FFE1E6]">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <form onSubmit={handleSaveItem} className="pine-glass-card rounded-3xl p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
                {editingId ? 'Edit Wishlist Item' : 'Add a Wish'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(EMPTY_FORM);
                  }}
                  className="text-xs text-[#C8D6CE] hover:text-[#FBF8F1] inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Cancel edit
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-12 gap-3.5">
              {/* Web Link + Smart Auto-Fill */}
              <div className="sm:col-span-12">
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                  Web Link (Paste a store URL &amp; click Auto-Fill)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.url}
                    onChange={(e) => setForm({ ...form, url: e.target.value })}
                    placeholder="https://store.example.com/item"
                    className="flex-1 rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                  />
                  <button
                    type="button"
                    disabled={previewingUrl || !form.url.trim()}
                    onClick={handleAutoFillFromUrl}
                    className="rounded-xl border border-[#C8A25A]/45 bg-[#C8A25A]/15 px-3.5 py-2.5 text-xs font-semibold text-[#EBD197] hover:bg-[#C8A25A]/25 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {previewingUrl ? 'Fetching…' : 'Auto-Fill'}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-8">
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                  Item Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Merino Wool Scarf, Pour-Over Coffee Kettle…"
                  className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                  Approx. Price
                </label>
                <input
                  type="text"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="e.g. £35 or $45"
                  className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                  Priority
                </label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="w-full rounded-xl bg-[#071511]/90 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] focus:outline-none focus:border-[#EBD197]"
                >
                  <option value="high">Dream Gift</option>
                  <option value="medium">Would Love</option>
                  <option value="low">Nice Idea</option>
                </select>
              </div>

              {/* Photo Upload or Image URL */}
              <div className="sm:col-span-8">
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                  Gift Photo (Upload or Auto-Filled Thumbnail)
                </label>
                <div className="flex items-center gap-2">
                  <label className="rounded-xl border border-[#C8A25A]/35 bg-[#071511]/70 px-3.5 py-2.5 text-xs font-medium text-[#EBD197] hover:bg-[#163B2F] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                    <ImagePlus className="h-4 w-4" />
                    <span>{uploadingImg ? 'Uploading…' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {form.imageUrl && (
                    <div className="flex items-center gap-2 rounded-xl bg-[#071511]/60 border border-[#C8A25A]/25 px-2.5 py-1">
                      <img
                        src={form.imageUrl}
                        alt="Preview"
                        className="h-8 w-8 rounded-lg object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, imageUrl: '' })}
                        className="text-xs text-[#C8D6CE] hover:text-[#FFD9DF] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="sm:col-span-12">
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
                  Description, Color, Size or Notes
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Share preferred colors, sizes, scent notes, or why you'd love it…"
                  className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-gold rounded-xl px-5 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {submitting ? 'Saving…' : editingId ? 'Update Item' : 'Add to Wishlist'}
              </button>
            </div>
          </form>

          {/* Saved Wishlist Cards */}
          <div className="parchment-card rounded-3xl p-6 sm:p-8 space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#102A23]">
              Your Curated List
            </h3>

            {items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#C8A25A]/50 bg-white/50 p-10 text-center">
                <Gift className="h-9 w-9 text-[#B58C40] mx-auto mb-2 opacity-80" />
                <p className="text-sm font-medium text-[#173229]">Your wishlist is empty</p>
                <p className="text-xs text-[#5B6E64] mt-1">
                  Add 3–5 ideas across different price points to make shopping effortless for your
                  Secret Santa.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => {
                  const badge = PRIORITY_BADGE[item.priority] || PRIORITY_BADGE.medium;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-white/85 border border-[#C8A25A]/30 p-5 shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="flex gap-4 items-start">
                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className="h-20 w-20 rounded-xl object-cover border border-[#C8A25A]/30 shrink-0 bg-[#F4EFE4]"
                          />
                        )}
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-base font-semibold text-[#102A23]">{item.title}</h4>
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
                            <p className="text-sm text-[#394C43] leading-relaxed">
                              {item.description}
                            </p>
                          )}
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A1E2C] hover:underline pt-0.5 break-all"
                            >
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                              <span>{item.url}</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          className="rounded-xl border border-[#C8A25A]/35 bg-[#FBF8F1] p-2 text-[#173D32] hover:bg-[#F2EAD9] transition-colors cursor-pointer"
                          title="Edit item"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-xl border border-[#7A1E2C]/25 bg-[#FBF8F1] p-2 text-[#7A1E2C] hover:bg-[#7A1E2C]/10 transition-colors cursor-pointer"
                          title="Delete item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Hints + Anonymous Inbox */}
        <div className="lg:col-span-4 space-y-6">
          <form onSubmit={handleSavePrefs} className="pine-glass-card rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-[#EBD197]">
                  Gift Profile
                </div>
                <h3 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
                  Hints for Your Santa
                </h3>
              </div>
              {prefsSaved && (
                <span className="text-xs text-[#EBD197] inline-flex items-center gap-1">
                  <Check className="h-3.5 w-3.5" /> Saved
                </span>
              )}
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs text-[#EBD197] mb-1">
                <Heart className="h-3.5 w-3.5" /> Likes, Hobbies &amp; Favorites
              </label>
              <textarea
                rows={2}
                value={prefs.likes}
                onChange={(e) => setPrefs({ ...prefs, likes: e.target.value })}
                placeholder="e.g. Specialty coffee, dark chocolate, cozy candles…"
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 p-3 text-xs text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs text-[#EBD197] mb-1">
                <Ban className="h-3.5 w-3.5" /> Dislikes &amp; Allergies
              </label>
              <textarea
                rows={2}
                value={prefs.dislikes}
                onChange={(e) => setPrefs({ ...prefs, dislikes: e.target.value })}
                placeholder="e.g. Nut allergy, no scented lotions, no mugs…"
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 p-3 text-xs text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs text-[#EBD197] mb-1">
                <Ruler className="h-3.5 w-3.5" /> Clothing / Ring / Shoe Sizes
              </label>
              <textarea
                rows={2}
                value={prefs.sizingNotes}
                onChange={(e) => setPrefs({ ...prefs, sizingNotes: e.target.value })}
                placeholder="e.g. Sweater: M, Socks/Shoes: UK 8 / US 9"
                className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 p-3 text-xs text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
              />
            </div>

            <button
              type="submit"
              disabled={savingPrefs}
              className="w-full rounded-xl border border-[#C8A25A]/45 bg-[#C8A25A]/15 py-2.5 text-xs font-semibold text-[#EBD197] hover:bg-[#C8A25A]/25 transition-colors cursor-pointer"
            >
              {savingPrefs ? 'Saving…' : 'Save Hints for Santa'}
            </button>
          </form>

          <div className="pine-glass-card rounded-3xl p-6 space-y-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-[#EBD197]">
                <MessageSquare className="h-3 w-3" />
                Anonymous Inbox
              </div>
              <h3 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
                Messages From Your Santa
              </h3>
              <p className="text-xs text-[#B9CBC1]/80 mt-0.5">
                If your Secret Santa asks you an anonymous question, it appears here.
              </p>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <div className="rounded-xl bg-[#071511]/45 border border-[#C8A25A]/15 p-3.5 text-xs text-[#9EB4A8] text-center">
                  No questions from your Secret Santa yet.
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.sender_role === 'recipient'
                        ? 'bg-[#C8A25A]/20 border border-[#C8A25A]/35 text-[#FBF8F1] ml-4'
                        : 'bg-[#071511]/70 border border-[#2C5E4D]/50 text-[#D8E5DE] mr-4'
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-[#EBD197] mb-0.5 font-semibold">
                      {m.sender_role === 'recipient' ? 'You' : 'Your Secret Santa'}
                    </div>
                    {m.message}
                  </div>
                ))
              )}
            </div>

            {messages.length > 0 && (
              <form onSubmit={handleSendReply} className="flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Reply to your Santa…"
                  className="flex-1 rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-xs text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="btn-gold rounded-xl px-3.5 py-2.5 flex items-center justify-center cursor-pointer"
                  aria-label="Send reply to Santa"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
