import React, { useState, useRef, useCallback, useEffect } from 'react';
import Layout from './components/Layout';
import Sidebar from './components/Sidebar';
import AsciiViewer from './components/AsciiViewer';
import HelpModal from './components/HelpModal';
import BottomPanel from './components/BottomPanel';
import ExportDropdown from './components/ExportDropdown';
import MediaSource from './components/MediaSource';
import ShortcutsDropdown from './components/ShortcutsDropdown';
import PublishModal from './components/PublishModal';
import GlobalGalleryPage from './components/GlobalGalleryPage';
import { Analytics } from '@vercel/analytics/react';

import {
  useRenderSettings,
  useMediaManager,
  usePlayback,
  useViewport,
  useAsciiRenderer,
  useKeyboardShortcuts,
  useVideoPreview,
} from './hooks';

function App() {
  // ── Refs ─────────────────────────────────────────────────────────────
  const mediaSourceRef = useRef(null);

  // ── Page & Modal state ──────────────────────────────────────────────
  const [activePage, setActivePage]         = useState(() =>
    window.location.pathname === '/gallery' ? 'gallery' : 'studio'
  );
  const [isHelpOpen, setIsHelpOpen]         = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isPublishOpen, setIsPublishOpen]   = useState(false);

  const navigateTo = useCallback((page) => {
    setActivePage(page);
    const targetPath = page === 'gallery' ? '/gallery' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ page }, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActivePage(window.location.pathname === '/gallery' ? 'gallery' : 'studio');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // ── Hook composition ────────────────────────────────────────────────
  const settings = useRenderSettings();
  const media    = useMediaManager(mediaSourceRef);
  const viewport = useViewport();

  // Playback needs a renderFrame reference — created by useAsciiRenderer.
  // We use a two-phase init: create playback first (renderFrame = null),
  // then supply the real renderFrame after useAsciiRenderer initialises.
  const playback = usePlayback(mediaSourceRef, null);
  const renderer = useAsciiRenderer(mediaSourceRef, settings, playback);

  // Patch playback's seek to use the real renderFrame
  const handleSeek = useCallback((time) => {
    const video = mediaSourceRef.current?.videoElement;
    if (video) {
      video.currentTime = time;
      playback.setCurrentTime(time);
      if (!playback.isPlaying) renderer.renderFrame();
    }
  }, [playback.isPlaying, renderer.renderFrame, mediaSourceRef]);

  // ── Media-ready callback ────────────────────────────────────────────
  const handleMediaReady = useCallback((type, url) => {
    media.setMediaType(type);
    media.setMediaUrl(url);
    media.setFetchError('');
    media.setIsFetchingUrl(false);

    if (type === 'image') {
      setTimeout(renderer.renderFrame, 50);
      playback.setIsPlaying(false);
      playback.setIsPanelVisible(false);
    } else if (type === 'video' || type === 'webcam') {
      const video = mediaSourceRef.current?.videoElement;
      if (video) {
        playback.setDuration(video.duration || 0);
        playback.setIsPlaying(type === 'webcam');
        playback.setIsPanelVisible(type === 'video');
      }
    }
  }, [renderer.renderFrame, media, playback, mediaSourceRef]);

  // ── Video first-frame preview ───────────────────────────────────────
  useVideoPreview({
    mediaUrl: media.mediaUrl,
    mediaType: media.mediaType,
    previewCanvasRef: renderer.previewCanvasRef,
    settings,
    setAsciiOutput: (v) => {/* renderer owns asciiOutput internally */},
  });

  // ── Keyboard shortcuts ──────────────────────────────────────────────
  useKeyboardShortcuts({
    viewport,
    settings,
    playback: { ...playback, handleSeek },
    modals: { setIsShortcutsOpen },
    mediaSourceRef,
  });

  // ── Webcam stop wrapper (also resets playback) ──────────────────────
  const stopWebcam = useCallback(() => {
    media.stopWebcam();
    playback.setIsPlaying(false);
  }, [media, playback]);

  // ── Prop bundles ────────────────────────────────────────────────────
  const sidebarProps = {
    mediaUrl: media.mediaUrl,
    mediaType: media.mediaType,
    videoRef: { current: null },
    handleFileUpload: media.handleFileUpload,
    asciiMode: settings.asciiMode,         setAsciiMode: settings.setAsciiMode,
    customChars: settings.customChars,     setCustomChars: settings.setCustomChars,
    resolution: settings.resolution,       setResolution: settings.setResolution,
    invertBrightness: settings.invertBrightness, setInvertBrightness: settings.setInvertBrightness,
    coloredAscii: settings.coloredAscii,   setColoredAscii: settings.setColoredAscii,
    edgeDetection: settings.edgeDetection, setEdgeDetection: settings.setEdgeDetection,
    edgeThreshold: settings.edgeThreshold, setEdgeThreshold: settings.setEdgeThreshold,
    dithering: settings.dithering,         setDithering: settings.setDithering,
    ditherStrength: settings.ditherStrength, setDitherStrength: settings.setDitherStrength,
    brightness: settings.brightness,       setBrightness: settings.setBrightness,
    contrast: settings.contrast,           setContrast: settings.setContrast,
    aspectRatioCorrection: settings.aspectRatioCorrection, setAspectRatioCorrection: settings.setAspectRatioCorrection,
    asciiColor: settings.asciiColor,       setAsciiColor: settings.setAsciiColor,
    asciiOpacity: settings.asciiOpacity,   setAsciiOpacity: settings.setAsciiOpacity,
    fontFamily: settings.fontFamily,       setFontFamily: settings.setFontFamily,
    totalChars: renderer.totalChars,       handleTotalCharsChange: renderer.handleTotalCharsChange,
    recentColors: settings.recentColors,   setRecentColors: settings.setRecentColors,
    isWebcam: media.mediaType === 'webcam',
    startWebcam: media.startWebcam,
    stopWebcam,
    mediaUrlInput: media.mediaUrlInput,    setMediaUrlInput: media.setMediaUrlInput,
    fetchMediaUrl: media.fetchMediaUrl,
    isFetchingUrl: media.isFetchingUrl,
    fetchError: media.fetchError,
    onOpenPublish: () => setIsPublishOpen(true),
    onOpenGallery: () => navigateTo('gallery'),
    canPublish: Boolean(renderer.asciiOutput),
  };

  const viewerProps = {
    asciiOutput: renderer.asciiOutput,
    coloredAscii: settings.coloredAscii,
    mediaType: media.mediaType,
    previewCanvasRef: renderer.previewCanvasRef,
    zoom: viewport.zoom,           setZoom: viewport.setZoom,
    pan: viewport.pan,             setPan: viewport.setPan,
    isDragging: viewport.isDragging,
    activeTool: viewport.activeTool, setActiveTool: viewport.setActiveTool,
    handleWheel: viewport.handleWheel,
    handleMouseDown: viewport.handleMouseDown,
    handleMouseMove: viewport.handleMouseMove,
    handleMouseUp: viewport.handleMouseUp,
    asciiColor: settings.asciiColor,
    asciiOpacity: settings.asciiOpacity,
    fontFamily: settings.fontFamily,
  };

  const bottomPanelProps = {
    isPlaying: playback.isPlaying,
    togglePlay: playback.togglePlay,
    currentTime: playback.currentTime,
    duration: playback.duration,
    handleSeek,
    playbackSpeed: playback.playbackSpeed,
    handleSpeedChange: playback.handleSpeedChange,
    isVisible: playback.isPanelVisible,
    onClose: () => playback.setIsPanelVisible(false),
    onOpen:  () => playback.setIsPanelVisible(true),
    height: playback.panelHeight,
    setHeight: playback.setPanelHeight,
    trimRegion: playback.trimRegion,
    onSaveTrim: playback.handleSaveTrim,
  };

  // ── Apply settings from a Global Gallery post ───────────────────────
  const handleApplyGallerySettings = useCallback((s) => {
    if (!s || typeof s !== 'object') return;
    if (s.asciiMode !== undefined) settings.setAsciiMode(s.asciiMode);
    if (s.customChars !== undefined) settings.setCustomChars(s.customChars);
    if (s.resolution !== undefined) settings.setResolution(s.resolution);
    if (s.dithering !== undefined) settings.setDithering(s.dithering);
    if (s.ditherStrength !== undefined) settings.setDitherStrength(s.ditherStrength);
    if (s.brightness !== undefined) settings.setBrightness(s.brightness);
    if (s.contrast !== undefined) settings.setContrast(s.contrast);
    if (s.invertBrightness !== undefined) settings.setInvertBrightness(s.invertBrightness);
    if (s.edgeDetection !== undefined) settings.setEdgeDetection(s.edgeDetection);
    if (s.edgeThreshold !== undefined) settings.setEdgeThreshold(s.edgeThreshold);
    if (s.coloredAscii !== undefined) settings.setColoredAscii(s.coloredAscii);
    if (s.aspectRatioCorrection !== undefined) settings.setAspectRatioCorrection(s.aspectRatioCorrection);
    if (s.fontFamily !== undefined) settings.setFontFamily(s.fontFamily);
    if (s.asciiColor !== undefined) settings.setAsciiColor(s.asciiColor);
    if (s.asciiOpacity !== undefined) settings.setAsciiOpacity(s.asciiOpacity);
    navigateTo('studio');
  }, [settings, navigateTo]);

  // ── Render ──────────────────────────────────────────────────────────
  return (
    <>
      <Analytics />
      {activePage === 'gallery' ? (
        <GlobalGalleryPage
          onBackToStudio={() => navigateTo('studio')}
          onApplySettings={handleApplyGallerySettings}
        />
      ) : (
        <Layout
          sidebar={<Sidebar {...sidebarProps} />}
          viewer={<AsciiViewer {...viewerProps} />}
          bottomPanel={media.mediaType === 'video' && <BottomPanel {...bottomPanelProps} />}
          shortcutsDropdown={
            <div className="relative">
              <div
                onClick={() => setIsShortcutsOpen(!isShortcutsOpen)}
                className="px-2.5 py-0.5 rounded-sm cursor-pointer transition-colors text-gray-300 hover:bg-blender-hover hover:text-white"
              >
                Window
              </div>
              <ShortcutsDropdown
                isOpen={isShortcutsOpen}
                setIsOpen={setIsShortcutsOpen}
              />
            </div>
          }
          exportDropdown={
            <ExportDropdown
              asciiOutput={renderer.asciiOutput}
              coloredAscii={settings.coloredAscii}
              mediaSourceRef={mediaSourceRef}
              getActiveAsciiString={settings.getActiveAsciiString}
              renderOpts={settings.renderOpts}
              duration={playback.duration}
              trimRegion={playback.trimRegion}
              zoom={viewport.zoom}
              pan={viewport.pan}
              activeTool={viewport.activeTool}
              asciiColor={settings.asciiColor}
              asciiOpacity={settings.asciiOpacity}
            />
          }
          onHelpClick={() => setIsHelpOpen(true)}
        />
      )}
      <MediaSource
        ref={mediaSourceRef}
        onMediaReady={handleMediaReady}
        onFetchError={media.handleFetchError}
      />
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      <PublishModal
        isOpen={isPublishOpen}
        onClose={() => setIsPublishOpen(false)}
        onPublished={() => navigateTo('gallery')}
        asciiOutput={renderer.asciiOutput}
        coloredAscii={settings.coloredAscii}
        asciiColor={settings.asciiColor}
        asciiOpacity={settings.asciiOpacity}
        renderOpts={settings.renderOpts}
        asciiMode={settings.asciiMode}
        customChars={settings.customChars}
        resolution={settings.resolution}
      />
    </>
  );
}

export default App;
