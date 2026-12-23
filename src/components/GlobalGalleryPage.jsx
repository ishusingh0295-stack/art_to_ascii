import { useState, useEffect, useCallback } from 'react';
import {
  Globe, Search, Heart, Download, RefreshCw,
  ArrowLeft, Sliders, FileText, Image as ImageIcon, Loader2, Sparkles,
} from 'lucide-react';

const SORT_TABS = [
  { id: 'latest', label: 'Latest' },
  { id: 'likes', label: 'Most Liked' },
  { id: 'downloads', label: 'Most Downloaded' },
];

export default function GlobalGalleryPage({ onBackToStudio, onApplySettings }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('latest');
  const [query, setQuery] = useState('');
  const [selectedPost, setSelectedPost] = useState(null);
  const [detailAscii, setDetailAscii] = useState(null);
  const [showRawAscii, setShowRawAscii] = useState(false);
  const [likedIds, setLikedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ascii_liked_posts') || '[]');
    } catch {
      return [];
    }
  });

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ sort, limit: '48' });
      if (query.trim()) params.set('q', query.trim());
      const res = await fetch(`/api/gallery?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load gallery');
      setPosts(json.posts || []);
    } catch (err) {
      setError(err.message || 'Could not load gallery');
    } finally {
      setLoading(false);
    }
  }, [sort, query]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ sort, limit: '48' });
    if (query.trim()) params.set('q', query.trim());

    fetch(`/api/gallery?${params.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load gallery');
        return json;
      })
      .then((json) => {
        if (!cancelled) {
          setPosts(json.posts || []);
          setError('');
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Could not load gallery');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sort, query]);

  const openDetail = async (post) => {
    setSelectedPost(post);
    setShowRawAscii(false);
    setDetailAscii(null);
    if (post.has_ascii) {
      try {
        const res = await fetch(`/api/gallery?id=${encodeURIComponent(post.id)}`);
        const json = await res.json();
        if (res.ok && json.post?.ascii_text) {
          setDetailAscii(json.post.ascii_text);
        }
      } catch {
        // Non-fatal
      }
    }
  };

  const handleLike = async (post, e) => {
    e?.stopPropagation();
    if (likedIds.includes(post.id)) return;

    const nextLiked = [...likedIds, post.id];
    setLikedIds(nextLiked);
    localStorage.setItem('ascii_liked_posts', JSON.stringify(nextLiked));

    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, likes: p.likes + 1 } : p)));
    if (selectedPost?.id === post.id) {
      setSelectedPost((prev) => (prev ? { ...prev, likes: prev.likes + 1 } : prev));
    }

    try {
      const res = await fetch('/api/gallery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: post.id, action: 'like' }),
      });
      const json = await res.json();
      if (res.ok && typeof json.likes === 'number') {
        setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, likes: json.likes } : p)));
        if (selectedPost?.id === post.id) {
          setSelectedPost((prev) => (prev ? { ...prev, likes: json.likes } : prev));
        }
      }
    } catch {
      // Ignore network error after optimistic update
    }
  };

  const trackDownload = async (post) => {
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, downloads: p.downloads + 1 } : p)));
    if (selectedPost?.id === post.id) {
      setSelectedPost((prev) => (prev ? { ...prev, downloads: prev.downloads + 1 } : prev));
    }
    try {
      await fetch('/api/gallery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: post.id, action: 'download' }),
      });
    } catch {
      // Non-fatal
    }
  };

  const handleDownloadPng = async (post) => {
    await trackDownload(post);
    try {
      const resp = await fetch(post.preview_url);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), {
        href: url,
        download: `${post.title.replace(/[^a-z0-9_-]+/gi, '_')}.png`,
      });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      window.open(post.preview_url, '_blank');
    }
  };

  const handleDownloadTxt = async (post) => {
    let txt = detailAscii;
    if (!txt) {
      const res = await fetch(`/api/gallery?id=${encodeURIComponent(post.id)}`);
      const json = await res.json();
      txt = json.post?.ascii_text || '';
    }
    if (!txt) return;
    await trackDownload(post);
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: `${post.title.replace(/[^a-z0-9_-]+/gi, '_')}.txt`,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="flex flex-col h-screen w-full bg-blender-bg text-blender-text font-sans text-[11px] overflow-hidden select-none">
      {/* Blender-style Top Bar */}
      <header className="h-6 bg-blender-header border-b border-blender-border px-2 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => (selectedPost ? setSelectedPost(null) : onBackToStudio())}
            className="flex items-center gap-1 px-2 py-0.5 rounded-sm hover:bg-blender-hover text-gray-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>{selectedPost ? 'Gallery' : 'Studio'}</span>
          </button>

          <div className="h-3 w-px bg-blender-border mx-0.5" />

          <div className="flex items-center gap-1.5 px-1">
            <Globe className="w-3 h-3 text-blender-accent" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-200 truncate max-w-[260px]">
              {selectedPost ? selectedPost.title : 'Global Gallery'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {!selectedPost && (
            <button
              onClick={loadPosts}
              title="Refresh gallery"
              className="flex items-center gap-1 px-2 py-0.5 rounded-sm hover:bg-blender-hover text-gray-300 hover:text-white transition-colors text-[10px]"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
          <button
            onClick={onBackToStudio}
            className="flex items-center gap-1 px-2 py-0.5 rounded-sm bg-blender-active hover:brightness-110 text-white text-[10px] font-bold transition-all"
          >
            <Sparkles className="w-3 h-3" />
            <span>Studio</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {selectedPost ? (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Viewport Preview */}
          <div className="flex-1 bg-blender-bg flex flex-col overflow-hidden p-3 relative">
            {detailAscii && (
              <div className="flex items-center gap-1 mb-2 shrink-0">
                <button
                  onClick={() => setShowRawAscii(false)}
                  className={`px-2.5 py-0.5 rounded-[2px] text-[10px] flex items-center gap-1 border border-blender-border ${
                    !showRawAscii ? 'bg-blender-active text-white font-bold' : 'bg-blender-input text-gray-400 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3 h-3" />
                  Preview
                </button>
                <button
                  onClick={() => setShowRawAscii(true)}
                  className={`px-2.5 py-0.5 rounded-[2px] text-[10px] flex items-center gap-1 border border-blender-border ${
                    showRawAscii ? 'bg-blender-active text-white font-bold' : 'bg-blender-input text-gray-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-3 h-3" />
                  Raw ASCII
                </button>
              </div>
            )}

            <div className="flex-1 flex items-center justify-center overflow-auto border border-blender-border rounded-[3px] bg-[#141414] p-3">
              {showRawAscii && detailAscii ? (
                <pre className="text-[8px] leading-[0.65] font-mono text-gray-200 whitespace-pre select-all">
                  {detailAscii}
                </pre>
              ) : (
                <img
                  src={selectedPost.preview_url}
                  alt={selectedPost.title}
                  className="max-h-full max-w-full object-contain rounded-[2px]"
                />
              )}
            </div>
          </div>

          {/* Right Properties-style Info Panel */}
          <aside className="w-full md:w-[280px] bg-blender-panel border-t md:border-t-0 md:border-l border-blender-border flex flex-col shrink-0 overflow-y-auto">
            <div className="h-6 bg-blender-header border-b border-blender-border flex items-center px-2 gap-1.5 shrink-0">
              <Sliders className="w-3 h-3 text-blender-accent" />
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Artwork Info</span>
            </div>

            <div className="p-3 flex flex-col gap-3">
              <div>
                <h2 className="text-[13px] font-bold text-white break-words">{selectedPost.title}</h2>
                <div className="text-[10px] text-gray-400 mt-0.5">
                  by <span className="text-gray-200">{selectedPost.author}</span>
                </div>
                <div className="text-[9px] text-gray-500 mt-0.5">
                  {new Date(selectedPost.created_at).toLocaleString()}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 text-[9px]">
                <span className="px-1.5 py-0.5 rounded-[2px] bg-blender-input border border-blender-border text-gray-300 uppercase">
                  {selectedPost.is_colored ? 'Color' : 'Mono'}
                </span>
                {selectedPost.settings?.dithering && selectedPost.settings.dithering !== 'none' && (
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-blender-input border border-blender-border text-blender-accent uppercase">
                    {selectedPost.settings.dithering}
                  </span>
                )}
                {selectedPost.settings?.asciiMode && (
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-blender-input border border-blender-border text-gray-400 uppercase">
                    {selectedPost.settings.asciiMode}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 py-2 border-y border-blender-border text-[10px]">
                <button
                  onClick={(e) => handleLike(selectedPost, e)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-[3px] border transition-colors ${
                    likedIds.includes(selectedPost.id)
                      ? 'bg-red-500/20 border-red-500/40 text-red-300'
                      : 'bg-blender-input border-blender-border hover:border-red-500/40 text-gray-200'
                  }`}
                >
                  <Heart className={`w-3 h-3 ${likedIds.includes(selectedPost.id) ? 'fill-red-400 text-red-400' : ''}`} />
                  <span>{selectedPost.likes}</span>
                </button>
                <div className="flex items-center gap-1 text-gray-400">
                  <Download className="w-3 h-3" />
                  <span>{selectedPost.downloads} downloads</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <button
                  onClick={() => handleDownloadPng(selectedPost)}
                  className="w-full h-[24px] px-2 bg-blender-active hover:brightness-110 text-white rounded-[3px] text-[10px] font-bold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3 h-3" />
                  Download PNG
                </button>

                {selectedPost.has_ascii && (
                  <button
                    onClick={() => handleDownloadTxt(selectedPost)}
                    className="w-full h-[24px] px-2 bg-blender-input hover:bg-blender-hover border border-blender-border text-gray-200 rounded-[3px] text-[10px] font-medium flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-3 h-3" />
                    Download TXT
                  </button>
                )}

                {selectedPost.settings && onApplySettings && (
                  <button
                    onClick={() => onApplySettings(selectedPost.settings)}
                    className="w-full h-[24px] px-2 bg-blender-input hover:bg-blender-hover border border-blender-border text-blender-accent rounded-[3px] text-[10px] font-medium flex items-center justify-center gap-1.5"
                  >
                    <Sliders className="w-3 h-3" />
                    Apply Settings in Studio
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <>
          {/* Compact Blender-style Toolbar */}
          <div className="bg-[#1e1e1e] border-b border-blender-border px-3 py-1.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-3 h-3 text-gray-500 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search title or creator…"
                  className="w-full h-[22px] pl-6 pr-2 bg-blender-input border border-blender-border focus:border-blender-active rounded-[3px] text-[10px] text-gray-200 outline-none"
                />
              </div>

              <div className="flex items-center gap-1">
                {SORT_TABS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSort(t.id)}
                    className={`px-2 py-0.5 rounded-[2px] text-[10px] border border-blender-border transition-colors ${
                      sort === t.id
                        ? 'bg-blender-active text-white font-bold'
                        : 'bg-blender-input text-gray-400 hover:text-white hover:bg-blender-hover'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Compact Grid */}
          <main
            className="flex-1 overflow-y-auto p-3"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            {loading && posts.length === 0 ? (
              <div className="h-full flex items-center justify-center gap-2 text-gray-400 text-[11px]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading Global Gallery…</span>
              </div>
            ) : error ? (
              <div className="h-full flex items-center justify-center text-red-400 text-[11px]">
                {error}
              </div>
            ) : posts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-500 gap-1.5">
                <Globe className="w-8 h-8 opacity-35" />
                <div className="text-[12px] text-gray-300 font-semibold">No artworks published yet</div>
                <div className="text-[10px] text-gray-500">
                  Convert an image in the Studio and click Publish to be the first!
                </div>
                <button
                  onClick={onBackToStudio}
                  className="mt-1 px-3 py-1 bg-blender-active hover:brightness-110 text-white rounded-[3px] text-[10px] font-bold"
                >
                  Open Studio
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5">
                {posts.map((post) => {
                  const isLiked = likedIds.includes(post.id);
                  return (
                    <div
                      key={post.id}
                      onClick={() => openDetail(post)}
                      className="group bg-blender-panel border border-blender-border hover:border-blender-active rounded-[3px] overflow-hidden cursor-pointer flex flex-col transition-colors shadow"
                    >
                      <div className="relative h-28 bg-[#141414] flex items-center justify-center overflow-hidden border-b border-blender-border">
                        <img
                          src={post.preview_url}
                          alt={post.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        <span className="absolute top-1 right-1 px-1 py-0.2 rounded-[2px] bg-black/80 text-[8px] uppercase text-gray-200">
                          {post.is_colored ? 'Color' : 'Mono'}
                        </span>
                      </div>
                      <div className="p-2 flex flex-col gap-1">
                        <div className="text-[11px] font-bold text-gray-100 truncate" title={post.title}>
                          {post.title}
                        </div>
                        <div className="flex items-center justify-between text-[9px] text-gray-400">
                          <span className="truncate max-w-[85px]">by {post.author}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={(e) => handleLike(post, e)}
                              className="flex items-center gap-0.5 hover:text-red-400 transition-colors"
                              title="Like"
                            >
                              <Heart className={`w-2.5 h-2.5 ${isLiked ? 'fill-red-400 text-red-400' : ''}`} />
                              <span>{post.likes}</span>
                            </button>
                            <span className="flex items-center gap-0.5">
                              <Download className="w-2.5 h-2.5" />
                              {post.downloads}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </>
      )}
    </div>
  );
}
