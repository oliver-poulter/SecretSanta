import { useEffect, useState } from 'react';
import { Megaphone, Pin, Plus, Trash2, Sparkles } from 'lucide-react';
import { apiRequest } from '../api';

export default function NoticeboardView({ participantId, isAdmin }) {
  const [groupName, setGroupName] = useState('');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');

  const loadBoard = async () => {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/my/participations/${participantId}/noticeboard`);
      setGroupName(res.groupName || '');
      setPosts(res.posts || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (participantId) loadBoard();
  }, [participantId]);

  const handlePost = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setPosting(true);
    setError('');
    try {
      const res = await apiRequest(`/api/my/participations/${participantId}/noticeboard`, {
        method: 'POST',
        body: { title: title.trim(), body: body.trim(), isPinned },
      });
      setPosts((prev) =>
        res.post.isPinned ? [res.post, ...prev] : [...prev.filter((p) => p.isPinned), res.post, ...prev.filter((p) => !p.isPinned)]
      );
      setTitle('');
      setBody('');
      setIsPinned(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (postId) => {
    try {
      await apiRequest(`/api/my/participations/${participantId}/noticeboard/${postId}`, {
        method: 'DELETE',
      });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="parchment-card rounded-3xl overflow-hidden relative">
        <img
          src="/images/wishlist-banner-art.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75"
        />
        <div className="relative z-10 px-7 py-8 sm:px-10">
          <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.22em] text-[#8A6728] font-semibold">
            <Megaphone className="h-3.5 w-3.5" />
            {groupName || 'Holiday Group'}
          </div>
          <h2 className="font-serif-display text-4xl font-bold text-[#102A23] mt-1">
            Group Noticeboard
          </h2>
          <p className="text-sm text-[#354A41] mt-1 max-w-xl">
            Share party arrival times, dress codes, potluck sign-ups, or wrapping themes with
            everyone in the group.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#B83247]/60 bg-[#621522]/60 px-5 py-3 text-xs text-[#FFE1E6]">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={handlePost} className="lg:col-span-5 pine-glass-card rounded-3xl p-6 space-y-4 self-start">
          <h3 className="font-serif-display text-2xl font-semibold text-[#FBF8F1]">
            Post an Update
          </h3>
          <div>
            <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
              Headline *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Drinks & Mince Pies Sign-Up"
              className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-[0.16em] text-[#EBD197] mb-1">
              Details
            </label>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share timings, parking info, food ideas, or holiday cheer…"
              className="w-full rounded-xl bg-[#071511]/75 border border-[#C8A25A]/25 px-3.5 py-2.5 text-sm text-[#FBF8F1] placeholder:text-[#8CA397]/60 focus:outline-none focus:border-[#EBD197]"
            />
          </div>
          {isAdmin && (
            <label className="inline-flex items-center gap-2 text-xs text-[#EBD197] cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="accent-[#C8A25A]"
              />
              Pin this announcement to the top
            </label>
          )}
          <button
            type="submit"
            disabled={posting}
            className="btn-gold w-full rounded-xl py-2.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {posting ? 'Posting…' : 'Post to Noticeboard'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="pine-glass-card rounded-3xl p-8 text-center text-sm text-[#C8D6CE]">
              Loading announcements…
            </div>
          ) : posts.length === 0 ? (
            <div className="pine-glass-card rounded-3xl p-10 text-center space-y-2">
              <Sparkles className="h-8 w-8 text-[#EBD197] mx-auto opacity-80" />
              <div className="font-serif-display text-2xl text-[#FBF8F1]">No notices yet</div>
              <p className="text-xs text-[#B9CBC1]">
                Kick things off with party details, dress code, or a festive greeting!
              </p>
            </div>
          ) : (
            posts.map((post) => (
              <div
                key={post.id}
                className={`rounded-3xl p-6 space-y-2 ${
                  post.isPinned ? 'parchment-card' : 'pine-glass-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {post.isPinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#7A1E2C]/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#7A1E2C]">
                          <Pin className="h-3 w-3" /> Pinned
                        </span>
                      )}
                      <span
                        className={`text-xs font-medium ${
                          post.isPinned ? 'text-[#5A6D63]' : 'text-[#EBD197]'
                        }`}
                      >
                        {post.authorName}
                      </span>
                    </div>
                    <h4
                      className={`font-serif-display text-2xl font-semibold mt-1 ${
                        post.isPinned ? 'text-[#102A23]' : 'text-[#FBF8F1]'
                      }`}
                    >
                      {post.title}
                    </h4>
                  </div>

                  {post.canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(post.id)}
                      className={`rounded-xl p-2 cursor-pointer ${
                        post.isPinned
                          ? 'text-[#7A1E2C] hover:bg-[#7A1E2C]/10'
                          : 'text-[#C8D6CE] hover:text-[#FFD9DF]'
                      }`}
                      title="Delete post"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {post.body && (
                  <p
                    className={`text-sm leading-relaxed whitespace-pre-line ${
                      post.isPinned ? 'text-[#2D4037]' : 'text-[#D6E2DC]'
                    }`}
                  >
                    {post.body}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
