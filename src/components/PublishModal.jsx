import { useState, useMemo } from 'react';
import { X, Globe, Upload, Check, Loader2, AlertCircle } from 'lucide-react';
import { renderAsciiToDataUrl, stripHtmlToPlainAscii } from '../utils/ascii-snapshot';

export default function PublishModal({
  isOpen,
  onClose,
  onPublished,
  asciiOutput,
  coloredAscii,
  asciiColor,
  asciiOpacity,
  renderOpts,
  asciiMode,
  customChars,
  resolution,
}) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState(() => localStorage.getItem('ascii_author') || '');
  const [status, setStatus] = useState('idle'); // 'idle' | 'uploading' | 'saving' | 'done' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  const previewDataUrl = useMemo(() => {
    if (!isOpen || !asciiOutput) return null;
    return renderAsciiToDataUrl({
      asciiOutput,
      coloredAscii,
      asciiColor,
      asciiOpacity,
      fontFamily: renderOpts?.fontFamily || 'monospace',
    });
  }, [isOpen, asciiOutput, coloredAscii, asciiColor, asciiOpacity, renderOpts?.fontFamily]);

  if (!isOpen) return null;

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Please enter a title for your artwork.');
      setStatus('error');
      return;
    }
    if (!previewDataUrl) {
      setErrorMsg('No ASCII output to publish yet. Load an image or video first.');
      setStatus('error');
      return;
    }

    const cleanAuthor = author.trim() || 'Anonymous';
    if (author.trim()) localStorage.setItem('ascii_author', author.trim());

    setErrorMsg('');
    setStatus('uploading');

    try {
      // 1. Upload rendered PNG to Cloudinary
      const formData = new FormData();
      formData.append('base64', previewDataUrl);
      const uploadRes = await fetch('/api/uploadMedia', { method: 'POST', body: formData });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok || !uploadJson.url) {
        throw new Error(uploadJson.error || 'Cloudinary upload failed');
      }

      // 2. Save metadata + ASCII text to Supabase Postgres
      setStatus('saving');
      const plainAscii = stripHtmlToPlainAscii(asciiOutput, coloredAscii);
      const settingsPayload = {
        asciiMode,
        customChars,
        resolution,
        dithering: renderOpts?.dithering || 'none',
        ditherStrength: renderOpts?.ditherStrength ?? 1.0,
        brightness: renderOpts?.brightness ?? 1.0,
        contrast: renderOpts?.contrast ?? 1.0,
        invertBrightness: renderOpts?.invertBrightness ?? false,
        edgeDetection: renderOpts?.edgeDetection ?? false,
        edgeThreshold: renderOpts?.edgeThreshold ?? 0.3,
        coloredAscii: Boolean(coloredAscii),
        aspectRatioCorrection: renderOpts?.aspectRatioCorrection ?? false,
        fontFamily: renderOpts?.fontFamily || 'monospace',
        asciiColor,
        asciiOpacity,
      };

      const saveRes = await fetch('/api/gallery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          author: cleanAuthor,
          preview_url: uploadJson.url,
          media_type: 'image',
          ascii_text: plainAscii,
          is_colored: Boolean(coloredAscii),
          settings: settingsPayload,
        }),
      });
      const saveJson = await saveRes.json();
      if (!saveRes.ok || !saveJson.post) {
        throw new Error(saveJson.error || 'Failed to publish to gallery');
      }

      setStatus('done');
      setTitle('');
    } catch (err) {
      console.error('[Publish] Error:', err);
      setErrorMsg(err.message || 'Publish failed');
      setStatus('error');
    }
  };

  const resetAndClose = () => {
    setStatus('idle');
    setErrorMsg('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-md bg-[#232323] border border-[#111] rounded shadow-2xl overflow-hidden text-[11px] text-gray-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 bg-[#1b1b1b] border-b border-[#111]">
          <div className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-blender-accent" />
            <span className="font-bold text-gray-200 uppercase tracking-wider text-[10px]">
              Publish to Global Gallery
            </span>
          </div>
          <button
            onClick={resetAndClose}
            className="p-0.5 text-gray-500 hover:text-white rounded hover:bg-[#2b2b2b] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        {status === 'done' ? (
          <div className="p-5 flex flex-col items-center text-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-500/15 border border-green-500/40 flex items-center justify-center">
              <Check className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-white">Published to Global Gallery!</div>
              <div className="text-[10px] text-gray-400 mt-1">
                Anyone can now view, like, download, or load your ASCII settings.
              </div>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <button
                onClick={resetAndClose}
                className="px-3 py-1.5 bg-[#1d1d1d] hover:bg-[#2a2a2a] border border-[#111] rounded text-gray-300 text-[10px] font-medium"
              >
                Close
              </button>
              <button
                onClick={() => {
                  resetAndClose();
                  onPublished?.();
                }}
                className="px-3 py-1.5 bg-blender-active hover:brightness-110 text-white rounded text-[10px] font-bold flex items-center gap-1.5"
              >
                <Globe className="w-3 h-3" />
                Open Global Gallery
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePublish} className="p-3 space-y-3">
            {/* Preview */}
            <div className="bg-[#141414] border border-[#111] rounded overflow-hidden flex items-center justify-center h-40">
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt="ASCII Preview"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-gray-600 text-[10px]">
                  Load an image or video first to publish
                </span>
              )}
            </div>

            {/* Title */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">
                Title <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Cyberpunk Portrait (Atkinson Dither)"
                className="w-full h-7 px-2 bg-[#1a1a1a] border border-[#111] focus:border-blender-active rounded text-[11px] text-white outline-none"
                required
              />
            </div>

            {/* Author */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">
                Creator Name <span className="text-gray-600">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={40}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Anonymous"
                className="w-full h-7 px-2 bg-[#1a1a1a] border border-[#111] focus:border-blender-active rounded text-[11px] text-white outline-none"
              />
            </div>

            {status === 'error' && errorMsg && (
              <div className="flex items-center gap-1.5 text-[10px] text-red-400 bg-red-950/30 border border-red-900/50 rounded px-2 py-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#1a1a1a]">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-3 py-1.5 bg-[#1d1d1d] hover:bg-[#2a2a2a] border border-[#111] rounded text-gray-300 text-[10px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!previewDataUrl || status === 'uploading' || status === 'saving'}
                className="px-3 py-1.5 bg-blender-active hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded text-[10px] font-bold flex items-center gap-1.5"
              >
                {status === 'uploading' || status === 'saving' ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    {status === 'uploading' ? 'Uploading Preview…' : 'Publishing…'}
                  </>
                ) : (
                  <>
                    <Upload className="w-3 h-3" />
                    Publish
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
