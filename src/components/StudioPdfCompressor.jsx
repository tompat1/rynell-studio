import { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import BeforeAfterSlider from './BeforeAfterSlider';
import { useCms } from '../contexts/CmsContext';
import { createZipArchive } from '../utils/imageCompressor';
import {
  PDF_COMPRESSION_PRESETS,
  MAX_PDF_FILE_SIZE,
  compressPdfFile,
  renderPdfPagePreview,
  generateSampleStudioPdf,
  formatBytes
} from '../utils/pdfCompressor';

const DPI_OPTIONS = [
  { value: 72, label: '72 DPI', hint: 'Screen Min' },
  { value: 110, label: '110 DPI', hint: 'Compact' },
  { value: 150, label: '150 DPI', hint: 'Web / Email' },
  { value: 200, label: '200 DPI', hint: 'Sharp' },
  { value: 300, label: '300 DPI', hint: 'Print' }
];

const DPI_TO_MAX_DIM = {
  72: 800,
  110: 1100,
  150: 1600,
  200: 2000,
  300: 2800
};

const StudioPdfCompressor = () => {
  const { t, isLiveEditMode, isCmsAdmin, openCms } = useCms();

  // Preset & Compression Settings
  const [selectedPresetId, setSelectedPresetId] = useState('balanced');
  const [quality, setQuality] = useState(74);
  const [dpi, setDpi] = useState(150);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [grayscale, setGrayscale] = useState(false);
  const [rasterizePages, setRasterizePages] = useState(false);
  const [losslessOnly, setLosslessOnly] = useState(false);

  // Batch Queue & Selection
  const [filesQueue, setFilesQueue] = useState([]);
  const [activeFileId, setActiveFileId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [statusMessage, setStatusMessage] = useState('READY // DROP ANY PDF TO SQUEEZE LOCALLY IN YOUR BROWSER');
  const [errorNotice, setErrorNotice] = useState(null);

  // Visual Page Preview Inspector
  const [previewMode, setPreviewMode] = useState('slider'); // 'slider' | 'side'
  const [previewPage, setPreviewPage] = useState(1);
  const [previewData, setPreviewData] = useState({
    loading: false,
    originalUrl: null,
    compressedUrl: null,
    pageCount: 0,
    width: 0,
    height: 0
  });

  const fileInputRef = useRef(null);
  const activeUrlsRef = useRef([]);

  const registerUrl = useCallback((url) => {
    if (url && url.startsWith('blob:')) {
      activeUrlsRef.current.push(url);
    }
    return url;
  }, []);

  const cleanupUrls = useCallback(() => {
    activeUrlsRef.current.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // Ignore cleanup errors
      }
    });
    activeUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => cleanupUrls();
  }, [cleanupUrls]);

  const activeFile = useMemo(
    () => filesQueue.find((f) => f.id === activeFileId) || filesQueue[0] || null,
    [filesQueue, activeFileId]
  );

  // Aggregate batch stats
  const batchStats = useMemo(() => {
    const done = filesQueue.filter((f) => f.status === 'done' && f.result);
    const totalOriginal = done.reduce((acc, f) => acc + f.result.originalSize, 0);
    const totalCompressed = done.reduce((acc, f) => acc + f.result.compressedSize, 0);
    const totalSaved = Math.max(0, totalOriginal - totalCompressed);
    const pct = totalOriginal > 0 ? (totalSaved / totalOriginal) * 100 : 0;
    return { count: done.length, totalOriginal, totalCompressed, totalSaved, pct };
  }, [filesQueue]);

  // Apply preset settings
  const applyPreset = (preset) => {
    setSelectedPresetId(preset.id);
    setQuality(preset.quality);
    setDpi(preset.dpi);
    setStripMetadata(preset.stripMetadata);
    setGrayscale(preset.grayscale);
    setRasterizePages(Boolean(preset.rasterizePages));
    setLosslessOnly(Boolean(preset.losslessOnly));
    setStatusMessage(`PRESET LOADED: ${preset.name} (${preset.tag})`);
  };

  // Compress a single queued item
  const runCompressionForItem = useCallback(
    async (item, overrideSettings = null) => {
      const settings = overrideSettings || {
        quality,
        dpi,
        maxImageDim: DPI_TO_MAX_DIM[dpi] || 1600,
        stripMetadata,
        grayscale,
        rasterizePages,
        losslessOnly
      };

      setFilesQueue((prev) =>
        prev.map((f) =>
          f.id === item.id
            ? { ...f, status: 'processing', progress: { label: 'Initializing...', pct: 8 }, error: null }
            : f
        )
      );

      try {
        const result = await compressPdfFile(item.file, settings, (prog) => {
          const pct = prog.total > 0 ? Math.min(96, Math.round((prog.current / prog.total) * 90) + 6) : 30;
          setFilesQueue((prev) =>
            prev.map((f) =>
              f.id === item.id
                ? { ...f, progress: { label: prog.label || 'Compressing...', pct } }
                : f
            )
          );
        });

        const downloadUrl = registerUrl(URL.createObjectURL(result.blob));

        setFilesQueue((prev) =>
          prev.map((f) =>
            f.id === item.id
              ? {
                  ...f,
                  status: 'done',
                  progress: { label: 'Complete', pct: 100 },
                  result,
                  downloadUrl,
                  settingsSnapshot: { ...settings }
                }
              : f
          )
        );

        return result;
      } catch (err) {
        const msg = err?.message || 'Unable to parse or compress this PDF.';
        setFilesQueue((prev) =>
          prev.map((f) =>
            f.id === item.id
              ? { ...f, status: 'error', error: msg, progress: null }
              : f
          )
        );
        return null;
      }
    },
    [quality, dpi, stripMetadata, grayscale, rasterizePages, losslessOnly, registerUrl]
  );

  // Add incoming PDF files & auto-compress
  const handleFilesAdded = useCallback(
    async (incomingFiles) => {
      setErrorNotice(null);
      const list = Array.from(incomingFiles || []);
      if (!list.length) return;

      const valid = [];
      const rejected = [];

      list.forEach((file) => {
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (!isPdf) {
          rejected.push(`${file.name} (not a PDF)`);
          return;
        }
        if (file.size > MAX_PDF_FILE_SIZE) {
          rejected.push(`${file.name} (exceeds 100 MB limit)`);
          return;
        }
        valid.push({
          id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          file,
          name: file.name,
          originalSize: file.size,
          status: 'queued',
          progress: null,
          result: null,
          downloadUrl: null,
          error: null
        });
      });

      if (rejected.length > 0) {
        setErrorNotice(`Skipped: ${rejected.join(', ')}`);
      }
      if (!valid.length) return;

      setFilesQueue((prev) => [...prev, ...valid]);
      setActiveFileId(valid[0].id);
      setPreviewPage(1);
      setIsProcessing(true);
      setStatusMessage(`COMPRESSING ${valid.length} PDF${valid.length > 1 ? 'S' : ''} LOCALLY...`);

      for (const item of valid) {
        await runCompressionForItem(item);
      }

      setIsProcessing(false);
      setStatusMessage(`DONE // ${valid.length} PDF${valid.length > 1 ? 'S' : ''} OPTIMIZED IN YOUR BROWSER`);
    },
    [runCompressionForItem]
  );

  // Re-compress all queued PDFs with current settings
  const handleRecompressAll = async (overrideSettings = null) => {
    if (!filesQueue.length || isProcessing) return;
    setIsProcessing(true);
    setErrorNotice(null);
    setStatusMessage(`RE-COMPRESSING ${filesQueue.length} PDF${filesQueue.length > 1 ? 'S' : ''}...`);

    for (const item of filesQueue) {
      await runCompressionForItem(item, overrideSettings);
    }

    setIsProcessing(false);
    setStatusMessage('ALL QUEUED PDFS UPDATED WITH NEW SETTINGS');
  };

  // Switch immediately to Extreme Squeeze & re-run
  const handleTryExtremeSqueeze = async () => {
    const extreme = PDF_COMPRESSION_PRESETS.find((p) => p.id === 'extreme');
    if (!extreme) return;
    applyPreset(extreme);
    await handleRecompressAll({
      quality: extreme.quality,
      dpi: extreme.dpi,
      maxImageDim: extreme.maxImageDim,
      stripMetadata: extreme.stripMetadata,
      grayscale: extreme.grayscale,
      rasterizePages: true,
      losslessOnly: false
    });
  };

  // 1-Click Sample PDF Test Drive
  const handleLoadSample = async () => {
    if (isGeneratingSample || isProcessing) return;
    setIsGeneratingSample(true);
    setErrorNotice(null);
    setStatusMessage('GENERATING 3-PAGE UNCOMPRESSED STUDIO SAMPLE PDF...');
    try {
      const sampleFile = await generateSampleStudioPdf();
      await handleFilesAdded([sampleFile]);
    } catch (err) {
      setErrorNotice(`Sample generation failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsGeneratingSample(false);
    }
  };

  // Render visual before/after preview whenever activeFile or previewPage changes
  useEffect(() => {
    let cancelled = false;

    const buildPreview = async () => {
      if (!activeFile || activeFile.status !== 'done' || !activeFile.result) {
        setPreviewData({
          loading: false,
          originalUrl: null,
          compressedUrl: null,
          pageCount: 0,
          width: 0,
          height: 0
        });
        return;
      }

      setPreviewData((prev) => ({ ...prev, loading: true }));
      try {
        const [orig, comp] = await Promise.all([
          renderPdfPagePreview(activeFile.file, previewPage, 740),
          renderPdfPagePreview(activeFile.result.blob, previewPage, 740)
        ]);
        if (!cancelled) {
          setPreviewData({
            loading: false,
            originalUrl: orig.dataUrl,
            compressedUrl: comp.dataUrl,
            pageCount: orig.pageCount,
            width: orig.width,
            height: orig.height
          });
        }
      } catch {
        if (!cancelled) {
          setPreviewData({
            loading: false,
            originalUrl: null,
            compressedUrl: null,
            pageCount: activeFile.result.pageCount || 1,
            width: 0,
            height: 0
          });
        }
      }
    };

    buildPreview();
    return () => {
      cancelled = true;
    };
  }, [activeFile, previewPage]);

  // Download single compressed PDF
  const downloadSinglePdf = (item) => {
    if (!item?.downloadUrl) return;
    const baseName = item.name.replace(/\.pdf$/i, '');
    const link = document.createElement('a');
    link.href = item.downloadUrl;
    link.download = `${baseName}-compressed.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusMessage(`DOWNLOADED ${baseName}-compressed.pdf (${formatBytes(item.result.compressedSize)})`);
  };

  // Download all compressed PDFs as a ZIP archive
  const downloadAllAsZip = async () => {
    const ready = filesQueue.filter((f) => f.status === 'done' && f.result?.blob);
    if (!ready.length || isZipping) return;
    if (ready.length === 1) {
      downloadSinglePdf(ready[0]);
      return;
    }

    setIsZipping(true);
    setErrorNotice(null);
    try {
      const seenNames = new Map();
      const zipEntries = ready.map((item) => {
        const base = item.name.replace(/\.pdf$/i, '');
        const count = seenNames.get(base) || 0;
        seenNames.set(base, count + 1);
        const uniqueName = count === 0 ? `${base}-compressed.pdf` : `${base}-compressed-${count + 1}.pdf`;
        return {
          name: uniqueName,
          blob: item.result.blob
        };
      });
      const zipBlob = await createZipArchive(zipEntries);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `rynell-compressed-pdfs-${ready.length}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusMessage(`EXPORTED ${ready.length} COMPRESSED PDFS AS ZIP (${formatBytes(zipBlob.size)})`);
    } catch (err) {
      setErrorNotice(`ZIP export failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsZipping(false);
    }
  };

  const removeFile = (id) => {
    setFilesQueue((prev) => {
      const next = prev.filter((f) => f.id !== id);
      if (activeFileId === id) {
        setActiveFileId(next[0]?.id || null);
        setPreviewPage(1);
      }
      return next;
    });
  };

  const clearQueue = () => {
    cleanupUrls();
    setFilesQueue([]);
    setActiveFileId(null);
    setPreviewPage(1);
    setErrorNotice(null);
    setStatusMessage('QUEUE CLEARED // ALL LOCAL PDF BUFFERS PURGED');
  };

  // Drag & Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };
  const handleDragLeave = (e) => {
    e.preventDefault();
    if (e.currentTarget === e.target) setIsDragging(false);
  };
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  return (
    <section
      id="pdf-compressor"
      className={`studio-pdf-section bg-halftone ${isDragging ? 'drag-active' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="container pdf-container">
        {/* Header */}
        <header
          className={`pdf-header ${isLiveEditMode && isCmsAdmin ? 'cms-editable-target' : ''}`}
          onClick={() => isLiveEditMode && isCmsAdmin && openCms('studioTools')}
        >
          <div className="pdf-header-copy">
            <div className="section-label">
              {t('studioTools.pdfCompressor.sectionLabel', 'PDF PRESS // ZERO-SERVER PDF COMPRESSOR')}
            </div>
            <h2 className="pdf-main-title comic-text">
              {t('studioTools.pdfCompressor.title', 'RYNELL PDF PRESS: LOCAL PDF SQUEEZER')}
            </h2>
            <p className="pdf-sub-desc">
              {t(
                'studioTools.pdfCompressor.subDescription',
                'Shrink bloated decks, portfolios, invoices & scanned PDFs directly in your browser. Preserves crisp selectable text & vectors with smart in-place image recompression, metadata scrubbing, or extreme full-page rebuild.'
              )}
            </p>
          </div>
          <div className="pdf-local-stamp" aria-label="100 percent local browser processing">
            <span>100% LOCAL</span>
            <small>NO UPLOADS</small>
          </div>
        </header>

        {/* Main Brutalist Workbench */}
        <div className="pdf-workbench">
          {/* Top Status Bar */}
          <div className="pdf-workbench-topbar">
            <div className="pdf-topbar-left">
              <span className="pdf-live-dot" />
              <strong>PDF COMPRESSION ENGINE</strong>
              <span className="pdf-topbar-sep">//</span>
              <span className="pdf-topbar-status">{statusMessage}</span>
            </div>
            <div className="pdf-topbar-right">
              <span className="pdf-privacy-chip">
                <i className="ph ph-shield-check" aria-hidden="true" /> CLIENT-SIDE ONLY
              </span>
              {filesQueue.length > 0 && (
                <button type="button" className="pdf-clear-btn" onClick={clearQueue}>
                  <i className="ph ph-trash" aria-hidden="true" /> CLEAR ALL
                </button>
              )}
            </div>
          </div>

          {errorNotice && (
            <div className="pdf-error-banner" role="alert">
              <span>⚠ {errorNotice}</span>
              <button type="button" onClick={() => setErrorNotice(null)} aria-label="Dismiss alert">
                ×
              </button>
            </div>
          )}

          {/* Two-Column Workbench Grid */}
          <div className="pdf-workbench-grid">
            {/* LEFT PANEL: Upload, Presets, Fine-Tune & Queue */}
            <div className="pdf-controls-panel">
              {/* Dropzone */}
              <div
                className={`pdf-dropzone ${isDragging ? 'active' : ''} ${filesQueue.length === 0 ? 'is-empty' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleFilesAdded(e.target.files);
                    e.target.value = '';
                  }}
                />
                <div className="pdf-drop-icon">
                  <i className="ph ph-file-pdf" aria-hidden="true" />
                </div>
                <div className="pdf-drop-copy">
                  <strong>DROP PDF FILES HERE</strong>
                  <span>MULTIPLE FILES SUPPORTED · MAX 100 MB PER PDF</span>
                </div>
                <span className="pdf-drop-cta">CHOOSE PDF</span>
              </div>

              {/* 1-Click Sample Row */}
              <div className="pdf-sample-row">
                <span className="pdf-sample-hint">NEED A TEST FILE?</span>
                <button
                  type="button"
                  className="pdf-sample-btn"
                  onClick={handleLoadSample}
                  disabled={isGeneratingSample || isProcessing}
                >
                  <i className="ph ph-sparkle" aria-hidden="true" />
                  {isGeneratingSample ? 'BUILDING SAMPLE PDF...' : 'LOAD 3-PAGE STUDIO SAMPLE PDF'}
                </button>
              </div>

              {/* Compression Presets */}
              <div className="pdf-control-block">
                <div className="pdf-block-head">
                  <span>01 / COMPRESSION PRESET</span>
                  <em>{rasterizePages ? 'FULL PAGE REBUILD' : losslessOnly ? 'LOSSLESS STRUCTURE' : 'TEXT & VECTORS KEPT'}</em>
                </div>
                <div className="pdf-preset-grid">
                  {PDF_COMPRESSION_PRESETS.map((preset) => {
                    const isActive = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`pdf-preset-card ${isActive ? 'active' : ''}`}
                        onClick={() => applyPreset(preset)}
                      >
                        <div className="pdf-preset-top">
                          <strong>{preset.name}</strong>
                          <span className="pdf-preset-badge">{preset.badge}</span>
                        </div>
                        <p>{preset.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fine-Tune Controls */}
              <div className="pdf-control-block">
                <div className="pdf-block-head">
                  <span>02 / FINE-TUNE PARAMETERS</span>
                  {filesQueue.length > 0 && (
                    <button
                      type="button"
                      className="pdf-apply-inline-btn"
                      onClick={() => handleRecompressAll()}
                      disabled={isProcessing}
                    >
                      {isProcessing ? 'COMPRESSING...' : '↻ RE-COMPRESS QUEUE'}
                    </button>
                  )}
                </div>

                {/* Quality Slider */}
                <label className={`pdf-range-row ${losslessOnly ? 'disabled' : ''}`}>
                  <div className="pdf-range-meta">
                    <span>IMAGE QUALITY</span>
                    <em>{losslessOnly ? 'BYPASSED (LOSSLESS)' : `${quality}%`}</em>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="95"
                    step="1"
                    value={quality}
                    disabled={losslessOnly}
                    onChange={(e) => setQuality(Number(e.target.value))}
                  />
                </label>

                {/* DPI Pills */}
                <div className={`pdf-dpi-group ${losslessOnly ? 'disabled' : ''}`}>
                  <span className="pdf-sublabel">TARGET RESOLUTION / IMAGE CAP</span>
                  <div className="pdf-dpi-pills">
                    {DPI_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={losslessOnly}
                        className={`pdf-dpi-pill ${dpi === opt.value ? 'active' : ''}`}
                        onClick={() => setDpi(opt.value)}
                      >
                        <strong>{opt.label}</strong>
                        <small>{opt.hint}</small>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Option Toggles */}
                <div className="pdf-toggle-grid">
                  <label className="pdf-toggle-chip">
                    <input
                      type="checkbox"
                      checked={stripMetadata}
                      onChange={(e) => setStripMetadata(e.target.checked)}
                    />
                    <span>STRIP METADATA & XMP</span>
                  </label>

                  <label className={`pdf-toggle-chip ${losslessOnly ? 'disabled' : ''}`}>
                    <input
                      type="checkbox"
                      checked={grayscale}
                      disabled={losslessOnly}
                      onChange={(e) => setGrayscale(e.target.checked)}
                    />
                    <span>GRAYSCALE MODE</span>
                  </label>

                  <label className="pdf-toggle-chip">
                    <input
                      type="checkbox"
                      checked={rasterizePages}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRasterizePages(checked);
                        if (checked) setLosslessOnly(false);
                      }}
                    />
                    <span>FULL PAGE REBUILD (SCANS)</span>
                  </label>
                </div>
              </div>

              {/* Batch Queue List */}
              <div className="pdf-control-block">
                <div className="pdf-block-head">
                  <span>03 / PDF QUEUE ({filesQueue.length})</span>
                  {batchStats.count > 0 && (
                    <em className="pdf-saved-accent">
                      SAVED {formatBytes(batchStats.totalSaved)} ({batchStats.pct.toFixed(1)}%)
                    </em>
                  )}
                </div>

                {filesQueue.length === 0 ? (
                  <div className="pdf-empty-queue">
                    No PDFs queued yet. Drop one or more PDF files above, or click <strong>LOAD 3-PAGE STUDIO SAMPLE PDF</strong> to test immediately.
                  </div>
                ) : (
                  <ul className="pdf-queue-list">
                    {filesQueue.map((item) => {
                      const isSelected = activeFile?.id === item.id;
                      const res = item.result;
                      return (
                        <li
                          key={item.id}
                          className={`pdf-queue-item ${isSelected ? 'active' : ''} ${item.status}`}
                          onClick={() => {
                            setActiveFileId(item.id);
                            setPreviewPage(1);
                          }}
                        >
                          <div className="pdf-queue-main">
                            <div className="pdf-queue-name-row">
                              <i className="ph ph-file-pdf" aria-hidden="true" />
                              <strong title={item.name}>{item.name}</strong>
                            </div>

                            {item.status === 'processing' && (
                              <div className="pdf-progress-wrap">
                                <div className="pdf-progress-bar">
                                  <div
                                    className="pdf-progress-fill"
                                    style={{ width: `${item.progress?.pct || 15}%` }}
                                  />
                                </div>
                                <small>{item.progress?.label || 'Compressing...'}</small>
                              </div>
                            )}

                            {item.status === 'error' && (
                              <div className="pdf-queue-error">⚠ {item.error}</div>
                            )}

                            {item.status === 'done' && res && (
                              <div className="pdf-queue-metrics">
                                <span>{formatBytes(res.originalSize)}</span>
                                <span className="pdf-arrow">→</span>
                                <strong>{formatBytes(res.compressedSize)}</strong>
                                <span className={`pdf-savings-pill ${res.alreadyOptimal ? 'neutral' : 'good'}`}>
                                  {res.alreadyOptimal ? 'OPTIMAL' : `-${res.savingsPercent.toFixed(1)}%`}
                                </span>
                                <small>{res.pageCount} {res.pageCount === 1 ? 'pg' : 'pgs'}</small>
                              </div>
                            )}
                          </div>

                          <div className="pdf-queue-actions" onClick={(e) => e.stopPropagation()}>
                            {item.status === 'done' && (
                              <button
                                type="button"
                                className="pdf-row-dl-btn"
                                onClick={() => downloadSinglePdf(item)}
                                title="Download compressed PDF"
                              >
                                ↓
                              </button>
                            )}
                            <button
                              type="button"
                              className="pdf-row-rm-btn"
                              onClick={() => removeFile(item.id)}
                              title="Remove from queue"
                              aria-label={`Remove ${item.name}`}
                            >
                              ×
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            {/* RIGHT PANEL: Telemetry & Visual Page Inspector */}
            <div className="pdf-inspector-panel">
              {/* Telemetry Strip */}
              <div className="pdf-telemetry-grid">
                <div className="pdf-stat-card">
                  <span>ORIGINAL</span>
                  <strong>{activeFile?.result ? formatBytes(activeFile.result.originalSize) : '—'}</strong>
                </div>
                <div className="pdf-stat-card">
                  <span>COMPRESSED</span>
                  <strong>{activeFile?.result ? formatBytes(activeFile.result.compressedSize) : '—'}</strong>
                </div>
                <div className="pdf-stat-card highlight">
                  <span>REDUCTION</span>
                  <strong>
                    {activeFile?.result
                      ? activeFile.result.alreadyOptimal
                        ? '0% (OPTIMAL)'
                        : `-${activeFile.result.savingsPercent.toFixed(1)}%`
                      : '—'}
                  </strong>
                </div>
                <div className="pdf-stat-card">
                  <span>TEXT & VECTORS</span>
                  <strong>
                    {activeFile?.result
                      ? activeFile.result.textPreserved
                        ? '100% INTACT'
                        : 'REBUILT'
                      : '—'}
                  </strong>
                </div>
              </div>

              {/* Smart hint when a PDF had minimal savings in structural mode */}
              {activeFile?.status === 'done' &&
                activeFile.result &&
                !rasterizePages &&
                activeFile.result.savingsPercent < 8 && (
                  <div className="pdf-smart-tip">
                    <div>
                      <strong>WANT SMALLER FILE SIZE?</strong>
                      <span>
                        This PDF has minimal recompressible JPEG/PNG streams (common with scans or heavy vector paths). Try <b>Extreme Squeeze</b> to rebuild pages at compact DPI.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pdf-smart-tip-btn"
                      onClick={handleTryExtremeSqueeze}
                      disabled={isProcessing}
                    >
                      TRY EXTREME SQUEEZE ⚡
                    </button>
                  </div>
                )}

              {/* Preview Toolbar */}
              <div className="pdf-preview-toolbar">
                <div className="pdf-preview-tabs">
                  <button
                    type="button"
                    className={previewMode === 'slider' ? 'active' : ''}
                    onClick={() => setPreviewMode('slider')}
                  >
                    <i className="ph ph-columns" aria-hidden="true" /> SPLIT DIFF
                  </button>
                  <button
                    type="button"
                    className={previewMode === 'side' ? 'active' : ''}
                    onClick={() => setPreviewMode('side')}
                  >
                    <i className="ph ph-squares-four" aria-hidden="true" /> SIDE BY SIDE
                  </button>
                </div>

                {previewData.pageCount > 1 && (
                  <div className="pdf-page-nav">
                    <button
                      type="button"
                      disabled={previewPage <= 1 || previewData.loading}
                      onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous page"
                    >
                      ◀
                    </button>
                    <span>
                      PAGE {previewPage} / {previewData.pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={previewPage >= previewData.pageCount || previewData.loading}
                      onClick={() => setPreviewPage((p) => Math.min(previewData.pageCount, p + 1))}
                      aria-label="Next page"
                    >
                      ▶
                    </button>
                  </div>
                )}
              </div>

              {/* Live Visual Page Stage */}
              <div className="pdf-preview-stage">
                {!activeFile ? (
                  <div className="pdf-stage-placeholder">
                    <i className="ph ph-file-pdf" aria-hidden="true" />
                    <h3>VISUAL BEFORE / AFTER INSPECTOR</h3>
                    <p>
                      Drop a PDF on the left (or load our 3-page sample) to inspect page quality side-by-side before downloading.
                    </p>
                  </div>
                ) : activeFile.status === 'processing' ? (
                  <div className="pdf-stage-placeholder">
                    <div className="pdf-spinner" />
                    <h3>COMPRESSING {activeFile.name}</h3>
                    <p>{activeFile.progress?.label || 'Optimizing PDF streams locally...'}</p>
                  </div>
                ) : previewData.loading ? (
                  <div className="pdf-stage-placeholder">
                    <div className="pdf-spinner" />
                    <h3>RENDERING PAGE {previewPage} PREVIEW...</h3>
                    <p>Inspecting original vs compressed output locally.</p>
                  </div>
                ) : previewData.originalUrl && previewData.compressedUrl ? (
                  previewMode === 'slider' ? (
                    <div className="pdf-slider-container">
                      <BeforeAfterSlider
                        beforeImage={previewData.originalUrl}
                        afterImage={previewData.compressedUrl}
                        beforeLabel={`ORIGINAL (${formatBytes(activeFile.result.originalSize)})`}
                        afterLabel={`COMPRESSED (${formatBytes(activeFile.result.compressedSize)})`}
                        bgGrid="light"
                      />
                    </div>
                  ) : (
                    <div className="pdf-side-grid">
                      <figure className="pdf-side-pane">
                        <figcaption>
                          ORIGINAL · {formatBytes(activeFile.result.originalSize)}
                        </figcaption>
                        <img src={previewData.originalUrl} alt={`Original page ${previewPage}`} />
                      </figure>
                      <figure className="pdf-side-pane">
                        <figcaption>
                          COMPRESSED · {formatBytes(activeFile.result.compressedSize)}
                        </figcaption>
                        <img src={previewData.compressedUrl} alt={`Compressed page ${previewPage}`} />
                      </figure>
                    </div>
                  )
                ) : (
                  <div className="pdf-stage-placeholder">
                    <i className="ph ph-check-circle" aria-hidden="true" />
                    <h3>COMPRESSION COMPLETE</h3>
                    <p>
                      {activeFile.result
                        ? `Reduced from ${formatBytes(activeFile.result.originalSize)} to ${formatBytes(activeFile.result.compressedSize)} in ${activeFile.result.durationMs} ms.`
                        : 'Ready for download.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Technical Breakdown Footer */}
              {activeFile?.result && (
                <div className="pdf-tech-strip">
                  <span>
                    <b>PAGES:</b> {activeFile.result.pageCount}
                  </span>
                  <span>
                    <b>IMAGES OPTIMIZED:</b> {activeFile.result.imagesCompressed} / {activeFile.result.imagesProcessed}
                  </span>
                  <span>
                    <b>ENGINE:</b> {activeFile.result.modeUsed.toUpperCase()}
                  </span>
                  <span>
                    <b>TIME:</b> {activeFile.result.durationMs} MS
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Export Bar */}
          <div className="pdf-export-bar">
            <div className="pdf-export-meta">
              <span className="pdf-privacy-dot">●</span>
              <span>
                Zero-server architecture: contracts, invoices & decks stay 100% on your device.
              </span>
            </div>
            <div className="pdf-export-actions">
              {batchStats.count >= 2 && (
                <button
                  type="button"
                  className="pdf-zip-btn"
                  onClick={downloadAllAsZip}
                  disabled={isZipping || isProcessing}
                >
                  {isZipping ? 'PACKING ZIP...' : `DOWNLOAD ALL ${batchStats.count} AS ZIP ↓`}
                </button>
              )}
              <button
                type="button"
                className="pdf-download-btn"
                disabled={!activeFile || activeFile.status !== 'done'}
                onClick={() => downloadSinglePdf(activeFile)}
              >
                {activeFile?.result
                  ? `DOWNLOAD COMPRESSED PDF (${formatBytes(activeFile.result.compressedSize)}) ↓`
                  : 'DOWNLOAD COMPRESSED PDF ↓'}
              </button>
            </div>
          </div>
        </div>

        <div className="pdf-steps-row">
          <span><b>01</b> DROP ONE OR MULTIPLE PDFS (UP TO 100 MB)</span>
          <span><b>02</b> KEEP TEXT CRISP OR CRUSH SCANS WITH EXTREME SQUEEZE</span>
          <span><b>03</b> INSPECT PAGES LIVE & DOWNLOAD LOCALLY</span>
        </div>
      </div>

      <style>{`
        .studio-pdf-section {
          position: relative;
          padding: 7rem 0 6rem;
          background: var(--bg-primary);
          color: var(--text-primary);
          overflow: hidden;
          scroll-margin-top: 80px;
          --pdf-surface: #070C17;
          --pdf-surface-soft: #0C1324;
          --pdf-surface-active: #121D35;
          --pdf-border: rgba(255, 255, 255, 0.14);
          --pdf-text: #FFFFFF;
          --pdf-muted: rgba(255, 255, 255, 0.68);
          --pdf-cyan: #00E5FF;
          --pdf-green: #00E676;
        }
        body.light-theme .studio-pdf-section {
          --pdf-surface: #FFFFFF;
          --pdf-surface-soft: #F3F5F8;
          --pdf-surface-active: #FFE9D6;
          --pdf-border: rgba(0, 0, 0, 0.16);
          --pdf-text: #0A0D14;
          --pdf-muted: rgba(10, 13, 20, 0.68);
          --pdf-cyan: #0057D9;
          --pdf-green: #0B875B;
        }
        .studio-pdf-section.drag-active::after {
          content: 'DROP PDF FILES TO COMPRESS';
          position: fixed;
          inset: 16px;
          z-index: 999;
          display: grid;
          place-items: center;
          background: rgba(0, 0, 0, 0.82);
          border: 4px dashed var(--primary-orange);
          color: var(--primary-orange);
          font: 3rem var(--font-heading);
          letter-spacing: 3px;
          pointer-events: none;
        }

        .pdf-container { position: relative; z-index: 1; }
        .pdf-header {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: end;
          gap: 2rem;
          margin-bottom: 2.2rem;
        }
        .pdf-main-title {
          margin: 1rem 0 .75rem;
          font-size: clamp(2.8rem, 6.2vw, 5.4rem);
          line-height: .88;
          letter-spacing: 2px;
          transform: skewX(-8deg);
        }
        .pdf-sub-desc {
          max-width: 780px;
          color: var(--text-secondary);
          font-size: .98rem;
          line-height: 1.55;
        }
        .pdf-local-stamp {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: .85rem 1.2rem;
          border: 3px solid var(--primary-orange);
          color: var(--primary-orange);
          box-shadow: 6px 6px 0 var(--secondary-blue);
          font: 1.8rem/.9 var(--font-heading);
          letter-spacing: 1.5px;
          transform: rotate(3deg);
        }
        .pdf-local-stamp small {
          font: 700 .66rem var(--font-body);
          letter-spacing: 1.4px;
          color: var(--text-primary);
          margin-top: .25rem;
        }

        /* Workbench Shell */
        .pdf-workbench {
          border: 3px solid var(--pdf-text);
          background: var(--pdf-surface);
          color: var(--pdf-text);
          box-shadow: 12px 12px 0 var(--primary-orange);
        }
        .pdf-workbench-topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: .75rem;
          padding: .75rem 1.2rem;
          border-bottom: 2px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          font: .76rem var(--font-heading);
          letter-spacing: 1.2px;
        }
        .pdf-topbar-left { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
        .pdf-live-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: var(--pdf-green);
          box-shadow: 0 0 0 4px color-mix(in srgb, var(--pdf-green) 22%, transparent);
        }
        .pdf-topbar-sep { opacity: .4; }
        .pdf-topbar-status { color: var(--pdf-cyan); font-family: var(--font-body); font-size: .7rem; font-weight: 600; }
        .pdf-topbar-right { display: flex; align-items: center; gap: .7rem; }
        .pdf-privacy-chip {
          display: inline-flex;
          align-items: center;
          gap: .35rem;
          padding: .25rem .6rem;
          border: 1px solid var(--pdf-green);
          color: var(--pdf-green);
          font-size: .68rem;
        }
        .pdf-clear-btn {
          display: inline-flex;
          align-items: center;
          gap: .3rem;
          padding: .28rem .65rem;
          border: 1px solid var(--pdf-border);
          background: transparent;
          color: var(--pdf-text);
          font: .68rem var(--font-heading);
          letter-spacing: 1px;
          cursor: pointer;
        }
        .pdf-clear-btn:hover { border-color: #FF4D4F; color: #FF4D4F; }

        .pdf-error-banner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: .65rem 1.2rem;
          background: rgba(255, 77, 79, 0.14);
          border-bottom: 1px solid #FF4D4F;
          color: #FF7875;
          font: 600 .8rem var(--font-body);
        }
        .pdf-error-banner button {
          border: 0;
          background: none;
          color: inherit;
          font-size: 1.2rem;
          cursor: pointer;
        }

        /* Grid */
        .pdf-workbench-grid {
          display: grid;
          grid-template-columns: minmax(340px, 460px) minmax(0, 1fr);
        }
        .pdf-controls-panel {
          padding: 1.3rem;
          border-right: 2px solid var(--pdf-border);
          display: flex;
          flex-direction: column;
          gap: 1.15rem;
        }
        .pdf-inspector-panel {
          padding: 1.3rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
          min-width: 0;
        }

        /* Dropzone */
        .pdf-dropzone {
          position: relative;
          display: grid;
          grid-template-columns: auto 1fr auto;
          align-items: center;
          gap: .9rem;
          padding: 1rem 1.05rem;
          border: 2px dashed var(--pdf-border);
          background: var(--pdf-surface-soft);
          cursor: pointer;
          transition: border-color .18s ease, transform .18s ease, box-shadow .18s ease, background .18s ease;
        }
        .pdf-dropzone.is-empty {
          border-color: var(--primary-orange);
          animation: pdfDropzoneFlash 1.6s ease-in-out infinite;
        }
        .pdf-dropzone.is-empty:hover,
        .pdf-dropzone.is-empty:focus-visible {
          animation-play-state: paused;
          box-shadow: 0 0 0 3px rgba(255, 106, 0, 0.35), inset 0 0 22px rgba(255, 106, 0, 0.16);
        }
        @keyframes pdfDropzoneFlash {
          0%, 100% {
            border-color: rgba(255, 106, 0, 0.45);
            background: var(--pdf-surface-soft);
            box-shadow: 0 0 0 0 rgba(255, 106, 0, 0), inset 0 0 0 rgba(255, 106, 0, 0);
          }
          50% {
            border-color: var(--primary-orange);
            background: color-mix(in srgb, var(--primary-orange) 14%, var(--pdf-surface-soft));
            box-shadow: 0 0 18px rgba(255, 106, 0, 0.55), inset 0 0 18px rgba(255, 106, 0, 0.18);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .pdf-dropzone.is-empty {
            animation: none;
            border-color: var(--primary-orange);
            box-shadow: 0 0 0 2px rgba(255, 106, 0, 0.25);
          }
        }
        .pdf-dropzone:hover, .pdf-dropzone:focus-visible, .pdf-dropzone.active {
          border-color: var(--primary-orange);
          outline: none;
        }
        .pdf-drop-icon {
          display: grid;
          place-items: center;
          width: 44px;
          height: 44px;
          border: 2px solid var(--pdf-text);
          color: var(--primary-orange);
          font-size: 1.5rem;
          box-shadow: 3px 3px 0 var(--primary-orange);
        }
        .pdf-drop-copy strong {
          display: block;
          font: 1rem/1.1 var(--font-heading);
          letter-spacing: 1.2px;
        }
        .pdf-drop-copy span {
          display: block;
          margin-top: .2rem;
          font: .66rem var(--font-body);
          color: var(--pdf-muted);
        }
        .pdf-drop-cta {
          padding: .42rem .75rem;
          border: 2px solid var(--pdf-text);
          background: var(--primary-orange);
          color: #000;
          font: .78rem var(--font-heading);
          letter-spacing: 1px;
        }

        .pdf-sample-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: .6rem;
          flex-wrap: wrap;
        }
        .pdf-sample-hint {
          font: .68rem var(--font-heading);
          letter-spacing: 1px;
          color: var(--pdf-muted);
        }
        .pdf-sample-btn {
          display: inline-flex;
          align-items: center;
          gap: .4rem;
          padding: .36rem .75rem;
          border: 1px solid var(--pdf-cyan);
          background: transparent;
          color: var(--pdf-cyan);
          font: .72rem var(--font-heading);
          letter-spacing: 1px;
          cursor: pointer;
          transition: all .15s ease;
        }
        .pdf-sample-btn:hover:not(:disabled) {
          background: var(--pdf-cyan);
          color: #000;
        }
        .pdf-sample-btn:disabled { opacity: .5; cursor: wait; }

        /* Control Blocks */
        .pdf-control-block {
          display: flex;
          flex-direction: column;
          gap: .65rem;
          padding-top: .85rem;
          border-top: 1px solid var(--pdf-border);
        }
        .pdf-block-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: .5rem;
          font: .76rem var(--font-heading);
          letter-spacing: 1.2px;
          color: var(--primary-orange);
        }
        .pdf-block-head em {
          font-style: normal;
          color: var(--pdf-muted);
          font-size: .68rem;
        }
        .pdf-block-head em.pdf-saved-accent { color: var(--pdf-green); }

        .pdf-apply-inline-btn {
          padding: .28rem .6rem;
          border: 1px solid var(--primary-orange);
          background: var(--primary-orange);
          color: #000;
          font: .7rem var(--font-heading);
          letter-spacing: 1px;
          cursor: pointer;
        }
        .pdf-apply-inline-btn:disabled { opacity: .5; cursor: wait; }

        /* Presets */
        .pdf-preset-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: .45rem;
        }
        .pdf-preset-card {
          text-align: left;
          padding: .62rem .75rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          color: var(--pdf-text);
          cursor: pointer;
          transition: all .15s ease;
        }
        .pdf-preset-card:hover { border-color: var(--pdf-text); }
        .pdf-preset-card.active {
          border-color: var(--primary-orange);
          background: var(--pdf-surface-active);
          box-shadow: 3px 3px 0 var(--primary-orange);
        }
        .pdf-preset-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: .5rem;
        }
        .pdf-preset-top strong {
          font: .86rem var(--font-heading);
          letter-spacing: 1.1px;
        }
        .pdf-preset-badge {
          padding: .12rem .42rem;
          background: var(--yellow);
          color: #000;
          font: 700 .56rem var(--font-body);
          letter-spacing: .7px;
        }
        .pdf-preset-card p {
          margin: .22rem 0 0;
          font: .7rem/1.35 var(--font-body);
          color: var(--pdf-muted);
        }

        /* Range & DPI */
        .pdf-range-row {
          display: flex;
          flex-direction: column;
          gap: .35rem;
        }
        .pdf-range-row.disabled, .pdf-dpi-group.disabled, .pdf-toggle-chip.disabled {
          opacity: .42;
          pointer-events: none;
        }
        .pdf-range-meta {
          display: flex;
          justify-content: space-between;
          font: .72rem var(--font-heading);
          letter-spacing: 1px;
        }
        .pdf-range-meta em { font-style: normal; color: var(--pdf-cyan); }
        .pdf-range-row input[type="range"] {
          width: 100%;
          accent-color: var(--primary-orange);
          cursor: ew-resize;
        }

        .pdf-sublabel {
          display: block;
          margin-bottom: .35rem;
          font: .7rem var(--font-heading);
          letter-spacing: 1px;
          color: var(--pdf-muted);
        }
        .pdf-dpi-pills {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: .35rem;
        }
        .pdf-dpi-pill {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: .4rem .2rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          color: var(--pdf-text);
          cursor: pointer;
          transition: all .15s ease;
        }
        .pdf-dpi-pill strong { font: .76rem var(--font-heading); letter-spacing: .6px; }
        .pdf-dpi-pill small { font: .56rem var(--font-body); color: var(--pdf-muted); }
        .pdf-dpi-pill.active {
          border-color: var(--primary-orange);
          background: var(--primary-orange);
          color: #000;
        }
        .pdf-dpi-pill.active small { color: #000; }

        .pdf-toggle-grid {
          display: flex;
          flex-wrap: wrap;
          gap: .45rem;
          margin-top: .2rem;
        }
        .pdf-toggle-chip {
          display: inline-flex;
          align-items: center;
          gap: .4rem;
          padding: .36rem .6rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          font: .68rem var(--font-heading);
          letter-spacing: .9px;
          cursor: pointer;
        }
        .pdf-toggle-chip input { accent-color: var(--primary-orange); }

        /* Queue */
        .pdf-empty-queue {
          padding: .9rem;
          border: 1px dashed var(--pdf-border);
          font: .76rem/1.45 var(--font-body);
          color: var(--pdf-muted);
        }
        .pdf-queue-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: .45rem;
          max-height: 280px;
          overflow-y: auto;
        }
        .pdf-queue-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: .6rem;
          padding: .6rem .7rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          cursor: pointer;
          transition: border-color .15s ease;
        }
        .pdf-queue-item.active {
          border-color: var(--primary-orange);
          box-shadow: 3px 3px 0 var(--primary-orange);
        }
        .pdf-queue-main { min-width: 0; flex: 1; }
        .pdf-queue-name-row {
          display: flex;
          align-items: center;
          gap: .4rem;
          font: 600 .78rem var(--font-body);
        }
        .pdf-queue-name-row i { color: var(--primary-orange); font-size: 1rem; flex-shrink: 0; }
        .pdf-queue-name-row strong {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pdf-progress-wrap { margin-top: .35rem; }
        .pdf-progress-bar {
          height: 5px;
          background: rgba(128, 128, 128, 0.25);
          overflow: hidden;
        }
        .pdf-progress-fill {
          height: 100%;
          background: var(--primary-orange);
          transition: width .2s ease;
        }
        .pdf-progress-wrap small { font: .64rem var(--font-body); color: var(--pdf-cyan); }
        .pdf-queue-error { margin-top: .25rem; font: .68rem var(--font-body); color: #FF7875; }
        .pdf-queue-metrics {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: .4rem;
          margin-top: .25rem;
          font: .7rem var(--font-body);
          color: var(--pdf-muted);
        }
        .pdf-queue-metrics strong { color: var(--pdf-text); }
        .pdf-arrow { opacity: .5; }
        .pdf-savings-pill {
          padding: .08rem .38rem;
          font: 700 .62rem var(--font-body);
          border-radius: 3px;
        }
        .pdf-savings-pill.good { background: rgba(0, 230, 118, 0.18); color: var(--pdf-green); }
        .pdf-savings-pill.neutral { background: rgba(128, 128, 128, 0.2); color: var(--pdf-muted); }

        .pdf-queue-actions { display: flex; align-items: center; gap: .3rem; }
        .pdf-row-dl-btn, .pdf-row-rm-btn {
          width: 28px;
          height: 28px;
          border: 1px solid var(--pdf-border);
          background: transparent;
          color: var(--pdf-text);
          font-weight: 700;
          cursor: pointer;
        }
        .pdf-row-dl-btn:hover { background: var(--primary-orange); color: #000; border-color: var(--primary-orange); }
        .pdf-row-rm-btn:hover { background: #FF4D4F; color: #FFF; border-color: #FF4D4F; }

        /* Inspector Right Panel */
        .pdf-telemetry-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: .6rem;
        }
        .pdf-stat-card {
          padding: .65rem .75rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
        }
        .pdf-stat-card span {
          display: block;
          font: .64rem var(--font-heading);
          letter-spacing: 1px;
          color: var(--pdf-muted);
        }
        .pdf-stat-card strong {
          display: block;
          margin-top: .2rem;
          font: 1.15rem/1.1 var(--font-heading);
          letter-spacing: .8px;
        }
        .pdf-stat-card.highlight strong { color: var(--pdf-green); }

        .pdf-smart-tip {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: .75rem;
          padding: .75rem .9rem;
          border: 1px solid var(--yellow);
          background: rgba(255, 180, 0, 0.1);
        }
        .pdf-smart-tip strong {
          display: block;
          font: .8rem var(--font-heading);
          letter-spacing: 1px;
          color: var(--yellow);
        }
        .pdf-smart-tip span {
          display: block;
          font: .72rem/1.4 var(--font-body);
          color: var(--pdf-text);
        }
        .pdf-smart-tip-btn {
          padding: .42rem .8rem;
          border: 2px solid #000;
          background: var(--yellow);
          color: #000;
          font: .78rem var(--font-heading);
          letter-spacing: 1px;
          cursor: pointer;
          box-shadow: 3px 3px 0 #000;
        }

        .pdf-preview-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: .6rem;
        }
        .pdf-preview-tabs { display: flex; gap: .35rem; }
        .pdf-preview-tabs button {
          display: inline-flex;
          align-items: center;
          gap: .35rem;
          padding: .38rem .75rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          color: var(--pdf-muted);
          font: .74rem var(--font-heading);
          letter-spacing: 1px;
          cursor: pointer;
        }
        .pdf-preview-tabs button.active {
          border-color: var(--primary-orange);
          background: var(--primary-orange);
          color: #000;
        }
        .pdf-page-nav {
          display: inline-flex;
          align-items: center;
          gap: .55rem;
          font: .74rem var(--font-heading);
          letter-spacing: 1px;
        }
        .pdf-page-nav button {
          width: 28px;
          height: 28px;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          color: var(--pdf-text);
          cursor: pointer;
        }
        .pdf-page-nav button:disabled { opacity: .35; cursor: not-allowed; }

        .pdf-preview-stage {
          flex: 1;
          min-height: 420px;
          display: grid;
          place-items: center;
          padding: 1rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          overflow: hidden;
        }
        .pdf-stage-placeholder {
          text-align: center;
          max-width: 420px;
          padding: 2rem 1rem;
          color: var(--pdf-muted);
        }
        .pdf-stage-placeholder i {
          font-size: 3rem;
          color: var(--primary-orange);
          display: block;
          margin-bottom: .75rem;
        }
        .pdf-stage-placeholder h3 {
          font: 1.35rem var(--font-heading);
          letter-spacing: 1.5px;
          color: var(--pdf-text);
          margin-bottom: .4rem;
        }
        .pdf-stage-placeholder p { font: .82rem/1.5 var(--font-body); }

        .pdf-spinner {
          width: 36px;
          height: 36px;
          margin: 0 auto .9rem;
          border: 3px solid var(--pdf-border);
          border-top-color: var(--primary-orange);
          border-radius: 50%;
          animation: pdfSpin .75s linear infinite;
        }
        @keyframes pdfSpin { to { transform: rotate(360deg); } }

        .pdf-slider-container {
          width: 100%;
          max-width: 560px;
          margin: 0 auto;
        }
        .pdf-side-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: .85rem;
          width: 100%;
        }
        .pdf-side-pane {
          margin: 0;
          border: 1px solid var(--pdf-border);
          background: #FFF;
          overflow: hidden;
        }
        .pdf-side-pane figcaption {
          padding: .4rem .6rem;
          background: #0A0D14;
          color: #FFF;
          font: .68rem var(--font-heading);
          letter-spacing: 1px;
        }
        .pdf-side-pane img {
          display: block;
          width: 100%;
          height: auto;
        }

        .pdf-tech-strip {
          display: flex;
          flex-wrap: wrap;
          gap: .8rem 1.4rem;
          padding: .6rem .85rem;
          border: 1px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
          font: .72rem var(--font-heading);
          letter-spacing: 1px;
          color: var(--pdf-muted);
        }
        .pdf-tech-strip b { color: var(--pdf-text); margin-right: .25rem; }

        /* Bottom Export Bar */
        .pdf-export-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1rem;
          padding: 1rem 1.3rem;
          border-top: 2px solid var(--pdf-border);
          background: var(--pdf-surface-soft);
        }
        .pdf-export-meta {
          display: flex;
          align-items: center;
          gap: .5rem;
          font: .74rem var(--font-body);
          color: var(--pdf-muted);
        }
        .pdf-privacy-dot { color: var(--pdf-green); }
        .pdf-export-actions { display: flex; flex-wrap: wrap; gap: .65rem; }
        .pdf-zip-btn {
          min-height: 44px;
          padding: .6rem 1rem;
          border: 2px solid var(--pdf-cyan);
          background: transparent;
          color: var(--pdf-cyan);
          font: .9rem var(--font-heading);
          letter-spacing: 1.2px;
          cursor: pointer;
        }
        .pdf-zip-btn:hover:not(:disabled) { background: var(--pdf-cyan); color: #000; }
        .pdf-download-btn {
          min-height: 44px;
          padding: .6rem 1.15rem;
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          box-shadow: 4px 4px 0 var(--secondary-blue);
          font: .95rem var(--font-heading);
          letter-spacing: 1.2px;
          cursor: pointer;
          transition: transform .15s ease, box-shadow .15s ease;
        }
        .pdf-download-btn:hover:not(:disabled) {
          transform: translate(-2px, -2px);
          box-shadow: 6px 6px 0 var(--secondary-blue);
        }
        .pdf-download-btn:disabled {
          opacity: .42;
          cursor: not-allowed;
          box-shadow: none;
        }

        .pdf-steps-row {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 1rem;
          margin-top: 2.4rem;
        }
        .pdf-steps-row span {
          display: flex;
          align-items: center;
          gap: .75rem;
          padding: .8rem 1rem;
          border-top: 2px solid var(--border-color);
          color: var(--text-secondary);
          font: .74rem var(--font-heading);
          letter-spacing: 1px;
        }
        .pdf-steps-row b { color: var(--primary-orange); font-size: 1.25rem; }

        @media (max-width: 1040px) {
          .pdf-workbench-grid { grid-template-columns: 1fr; }
          .pdf-controls-panel { border-right: 0; border-bottom: 2px solid var(--pdf-border); }
          .pdf-telemetry-grid { grid-template-columns: repeat(2, 1fr); }
        }
        @media (max-width: 720px) {
          .pdf-header { grid-template-columns: 1fr; }
          .pdf-local-stamp { display: none; }
          .pdf-side-grid { grid-template-columns: 1fr; }
          .pdf-steps-row { grid-template-columns: 1fr; }
          .pdf-dpi-pills { grid-template-columns: repeat(3, 1fr); }
        }
      `}</style>
    </section>
  );
};

export default StudioPdfCompressor;
