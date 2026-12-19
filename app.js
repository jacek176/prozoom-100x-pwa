(() => {
  const STORAGE_KEY = "prozoom_100x_settings_v1";
  const DB_NAME = "ProZoom100X_DB";
  const STORE_NAME = "photos";

  const state = {
    zoom: 1.0,
    facingMode: "environment",
    stream: null,
    track: null,
    aiMode: "local",
    settings: {
      geminiApiKey: "",
      denoise: "medium",
      sharpening: 65,
      format: "image/jpeg",
    },
    currentCapture: null,
    galleryItems: [],
    activeViewerItem: null,
    eisOffset: { x: 0, y: 0 },
  };

  const els = {
    video: document.getElementById("camera-video"),
    zoomStage: document.getElementById("zoom-stage"),
    eisReticle: document.getElementById("eis-reticle"),
    reticleRing: document.querySelector(".reticle-ring"),
    shutterFlash: document.getElementById("shutter-flash"),
    cameraError: document.getElementById("camera-error"),
    cameraErrorMsg: document.getElementById("camera-error-msg"),
    retryCameraBtn: document.getElementById("retry-camera-btn"),
    zoomBadge: document.getElementById("zoom-badge"),
    zoomSlider: document.getElementById("zoom-slider"),
    presetBtns: [...document.querySelectorAll(".preset-btn")],
    shutterBtn: document.getElementById("shutter-btn"),
    switchCameraBtn: document.getElementById("switch-camera-btn"),
    aiModeBtn: document.getElementById("ai-mode-btn"),
    aiModeLabel: document.getElementById("ai-mode-label"),
    lastThumb: document.getElementById("last-thumb"),
    thumbPlaceholder: document.getElementById("thumb-placeholder"),
    openGalleryBtn: document.getElementById("open-gallery-btn"),
    galleryModal: document.getElementById("gallery-modal"),
    closeGalleryBtn: document.getElementById("close-gallery-btn"),
    galleryGrid: document.getElementById("gallery-grid"),
    galleryCount: document.getElementById("gallery-count"),
    galleryViewer: document.getElementById("gallery-viewer"),
    viewerImg: document.getElementById("viewer-img"),
    viewerMeta: document.getElementById("viewer-meta"),
    viewerCompareBtn: document.getElementById("viewer-compare-btn"),
    viewerDownloadBtn: document.getElementById("viewer-download-btn"),
    viewerDeleteBtn: document.getElementById("viewer-delete-btn"),
    viewerCloseBtn: document.getElementById("viewer-close-btn"),
    compareModal: document.getElementById("compare-modal"),
    closeCompareBtn: document.getElementById("close-compare-btn"),
    compareMeta: document.getElementById("compare-meta"),
    compareContainer: document.getElementById("compare-container"),
    compareBeforeWrap: document.getElementById("compare-before-wrap"),
    compareBefore: document.getElementById("compare-before"),
    compareAfter: document.getElementById("compare-after"),
    compareDivider: document.getElementById("compare-divider"),
    enhanceGeminiBtn: document.getElementById("enhance-gemini-btn"),
    processingOverlay: document.getElementById("processing-overlay"),
    processingText: document.getElementById("processing-text"),
    geminiNotes: document.getElementById("gemini-notes"),
    saveCompareBtn: document.getElementById("save-compare-btn"),
    downloadCompareBtn: document.getElementById("download-compare-btn"),
    openSettingsBtn: document.getElementById("open-settings-btn"),
    closeSettingsBtn: document.getElementById("close-settings-btn"),
    settingsBackdrop: document.getElementById("settings-backdrop"),
    settingsSheet: document.getElementById("settings-sheet"),
    geminiKeyInput: document.getElementById("gemini-key-input"),
    testGeminiBtn: document.getElementById("test-gemini-btn"),
    geminiStatus: document.getElementById("gemini-status"),
    denoiseGroup: document.getElementById("denoise-group"),
    sharpSlider: document.getElementById("sharp-slider"),
    sharpVal: document.getElementById("sharp-val"),
    formatGroup: document.getElementById("format-group"),
    storageUsage: document.getElementById("storage-usage"),
    clearCacheBtn: document.getElementById("clear-cache-btn"),
    toast: document.getElementById("toast"),
  };

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.add("hidden"), 2400);
  }

  function haptic(pattern = 12) {
    if (typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      state.settings = { ...state.settings, ...saved };
    } catch (_) {}
    els.geminiKeyInput.value = state.settings.geminiApiKey || "";
    els.sharpSlider.value = state.settings.sharpening;
    els.sharpVal.textContent = `${state.settings.sharpening}%`;
    setSegmentedActive(els.denoiseGroup, state.settings.denoise);
    setSegmentedActive(els.formatGroup, state.settings.format);
  }

  function saveSettings() {
    state.settings.geminiApiKey = els.geminiKeyInput.value.trim();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
  }

  function setSegmentedActive(group, value) {
    [...group.querySelectorAll("button")].forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.val === value);
    });
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function savePhotoToDB(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).add(record);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllPhotosFromDB() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result.reverse());
      req.onerror = () => reject(req.error);
    });
  }

  async function deletePhotoFromDB(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function clearDB() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function refreshGalleryAndStorage() {
    state.galleryItems = await getAllPhotosFromDB();
    els.galleryCount.textContent = String(state.galleryItems.length);

    if (state.galleryItems.length > 0) {
      els.lastThumb.src = state.galleryItems[0].enhancedUrl;
      els.lastThumb.classList.remove("hidden");
      els.thumbPlaceholder.classList.add("hidden");
    } else {
      els.lastThumb.classList.add("hidden");
      els.thumbPlaceholder.classList.remove("hidden");
    }

    els.galleryGrid.innerHTML = "";
    state.galleryItems.forEach((item) => {
      const card = document.createElement("div");
      card.className = "gallery-card";
      card.innerHTML = `<img src="${item.enhancedUrl}" alt="Zdjęcie ${item.zoom.toFixed(1)}x" /><span>${item.zoom.toFixed(1)}x</span>`;
      card.addEventListener("click", () => openViewer(item));
      els.galleryGrid.appendChild(card);
    });

    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      const usedMB = ((est.usage || 0) / (1024 * 1024)).toFixed(2);
      els.storageUsage.textContent = `Zajęte: ${usedMB} MB (${state.galleryItems.length} zdjęć)`;
    } else {
      els.storageUsage.textContent = `Zapisanych zdjęć: ${state.galleryItems.length}`;
    }
  }

  function withTimeout(promise, ms = 4500) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout kamery")), ms)),
    ]);
  }

  async function initCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
    }
    els.cameraError.classList.add("hidden");

    const attempts = [
      { audio: false, video: { facingMode: { ideal: state.facingMode } } },
      { audio: false, video: true },
    ];

    try {
      let stream = null;
      let lastErr = null;
      for (const c of attempts) {
        try {
          stream = await withTimeout(navigator.mediaDevices.getUserMedia(c), 4500);
          break;
        } catch (e) {
          lastErr = e;
        }
      }
      if (!stream) throw lastErr || new Error("Nie udało się uruchomić kamery");
      state.stream = stream;
      els.video.srcObject = state.stream;
      await els.video.play().catch(() => {});
      state.track = state.stream.getVideoTracks()[0] || null;
      applyZoom(state.zoom).catch(() => {});
    } catch (err) {
      els.cameraError.classList.remove("hidden");
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        els.cameraErrorMsg.textContent =
          "Odmówiono dostępu do kamery. Wejdź w Ustawienia > Safari > Kamera i zezwól na dostęp.";
      } else if (!window.isSecureContext) {
        els.cameraErrorMsg.textContent =
          "iOS WebKit wymaga HTTPS (np. ngrok lub lokalnego certyfikatu), aby uruchomić kamerę.";
      } else {
        els.cameraErrorMsg.textContent = `Błąd kamery: ${err.message || err.name}`;
      }
    }
  }

  async function applyZoom(value) {
    const clamped = Math.max(1, Math.min(100, Number(value) || 1));
    state.zoom = clamped;
    els.zoomSlider.value = String(clamped);
    els.zoomBadge.textContent = `${clamped.toFixed(1)}x`;

    if (state.track?.getCapabilities) {
      const caps = state.track.getCapabilities();
      if (caps.zoom) {
        const hwZoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, clamped));
        try {
          await state.track.applyConstraints({ advanced: [{ zoom: hwZoom }] });
        } catch (_) {}
      }
    }

    const digitalScale = Math.min(20, 1 + (clamped - 1) * 0.18);
    els.zoomStage.style.transform = `translate3d(${state.eisOffset.x}px, ${state.eisOffset.y}px, 0) scale(${digitalScale.toFixed(3)})`;

    const eisActive = clamped > 30;
    els.eisReticle.classList.toggle("hidden", !eisActive);

    const presets = [1, 3, 10, 30, 100];
    let closest = presets[0];
    let bestDiff = Infinity;
    for (const p of presets) {
      const d = Math.abs(p - clamped);
      if (d < bestDiff) {
        bestDiff = d;
        closest = p;
      }
    }
    els.presetBtns.forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.zoom) === closest && bestDiff < 0.6);
    });
  }

  let lastTouch = null;
  els.viewfinder.addEventListener("pointermove", (e) => {
    if (state.zoom <= 30) return;
    if (!lastTouch) {
      lastTouch = { x: e.clientX, y: e.clientY };
      return;
    }
    const dx = Math.max(-18, Math.min(18, (e.clientX - lastTouch.x) * 0.35));
    const dy = Math.max(-18, Math.min(18, (e.clientY - lastTouch.y) * 0.35));
    state.eisOffset = { x: -dx * 0.4, y: -dy * 0.4 };
    els.reticleRing.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    lastTouch = { x: e.clientX, y: e.clientY };
  });

  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let lastTap = 0;

  els.viewfinder.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartZoom = state.zoom;
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 280) {
          applyZoom(1);
          haptic(18);
          showToast("Zoom zresetowany do 1.0x");
        }
        lastTap = now;
      }
    },
    { passive: true }
  );

  els.viewfinder.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const ratio = dist / pinchStartDist;
        applyZoom(pinchStartZoom * ratio);
      }
    },
    { passive: true }
  );

  function captureRawCanvas() {
    const vw = els.video.videoWidth || 1920;
    const vh = els.video.videoHeight || 1080;
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = Math.round(1600 * (vh / vw));
    const ctx = canvas.getContext("2d");

    const cropFactor = Math.min(0.92, 1 / (1 + (state.zoom - 1) * 0.045));
    const sw = vw * cropFactor;
    const sh = vh * cropFactor;
    const sx = (vw - sw) / 2 + state.eisOffset.x * 2;
    const sy = (vh - sh) / 2 + state.eisOffset.y * 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(els.video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function enhanceLocally(rawCanvas) {
    const w = rawCanvas.width;
    const h = rawCanvas.height;
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d");

    const blurMap = { low: "0.4px", medium: "0.9px", ultra: "1.6px" };
    ctx.filter = `contrast(1.12) saturate(1.08) blur(${blurMap[state.settings.denoise] || "0.9px"})`;
    ctx.drawImage(rawCanvas, 0, 0);
    ctx.filter = "none";

    const strength = (state.settings.sharpening / 100) * 1.15;
    if (strength > 0.02) {
      const origData = rawCanvas.getContext("2d").getImageData(0, 0, w, h);
      const blurData = ctx.getImageData(0, 0, w, h);
      const o = origData.data;
      const b = blurData.data;

      for (let i = 0; i < o.length; i += 4) {
        const lumaOrig = 0.299 * o[i] + 0.587 * o[i + 1] + 0.114 * o[i + 2];
        const lumaBlur = 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2];
        const detail = (lumaOrig - lumaBlur) * strength;
        o[i] = Math.max(0, Math.min(255, o[i] + detail));
        o[i + 1] = Math.max(0, Math.min(255, o[i + 1] + detail));
        o[i + 2] = Math.max(0, Math.min(255, o[i + 2] + detail));
      }
      ctx.putImageData(origData, 0, 0);
    }

    return out;
  }

  async function callGeminiEnhance(dataUrl, zoom) {
    const apiKey = state.settings.geminiApiKey;
    if (!apiKey) {
      throw new Error("Brak klucza API Gemini w Ustawieniach.");
    }
    const base64 = dataUrl.split(",")[1];
    const mimeType = dataUrl.match(/data:(.*?);/)?.[1] || "image/jpeg";

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const body = {
      contents: [
        {
          parts: [
            {
              text: `To zdjęcie wykonane z hybrydowym zoomem ${zoom.toFixed(
                1
              )}x. Oceń ostrość, szum, ekspozycję i podaj krótkie, konkretne wskazówki postprodukcji (w języku polskim, max 3 zdania).`,
            },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Błąd Gemini API (${res.status}): ${errText.slice(0, 140)}`);
    }

    const json = await res.json();
    return (
      json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("
").trim() ||
      "Analiza zakończona."
    );
  }

  els.shutterBtn.addEventListener("click", async () => {
    if (!els.video.videoWidth) {
      showToast("Kamera nie jest gotowa");
      return;
    }

    haptic(25);
    els.shutterFlash.classList.add("active");
    setTimeout(() => els.shutterFlash.classList.remove("active"), 160);

    const t0 = performance.now();
    const rawCanvas = captureRawCanvas();
    const enhancedCanvas = enhanceLocally(rawCanvas);
    const procMs = Math.round(performance.now() - t0);

    const fmt = state.settings.format;
    const rawUrl = rawCanvas.toDataURL(fmt, 0.92);
    const enhancedUrl = enhancedCanvas.toDataURL(fmt, 0.94);

    state.currentCapture = {
      createdAt: new Date().toISOString(),
      zoom: state.zoom,
      mode: state.aiMode,
      processingMs: procMs,
      format: fmt,
      rawUrl,
      enhancedUrl,
      notes: "",
    };

    if (state.aiMode === "gemini") {
      openCompareModal(state.currentCapture);
      await runGeminiOnCurrentCapture();
    } else {
      openCompareModal(state.currentCapture);
    }
  });

  async function runGeminiOnCurrentCapture() {
    if (!state.currentCapture) return;
    els.processingOverlay.classList.remove("hidden");
    els.processingText.textContent = "Analiza Gemini AI...";
    try {
      const notes = await callGeminiEnhance(state.currentCapture.enhancedUrl, state.currentCapture.zoom);
      state.currentCapture.notes = notes;
      state.currentCapture.mode = "gemini";
      els.geminiNotes.textContent = notes;
      els.geminiNotes.classList.remove("hidden");
      showToast("Analiza Gemini AI gotowa");
    } catch (err) {
      showToast(err.message);
    } finally {
      els.processingOverlay.classList.add("hidden");
    }
  }

  function openCompareModal(item) {
    state.currentCapture = item;
    els.compareMeta.textContent = `${item.zoom.toFixed(1)}x • ${item.processingMs} ms`;
    els.compareBefore.src = item.rawUrl;
    els.compareAfter.src = item.enhancedUrl;
    setCompareSplit(0.5);

    if (item.notes) {
      els.geminiNotes.textContent = item.notes;
      els.geminiNotes.classList.remove("hidden");
    } else {
      els.geminiNotes.classList.add("hidden");
    }
    els.compareModal.classList.remove("hidden");
  }

  function setCompareSplit(ratio) {
    const r = Math.max(0.05, Math.min(0.95, ratio));
    els.compareBeforeWrap.style.width = `${r * 100}%`;
    els.compareDivider.style.left = `${r * 100}%`;
  }

  let draggingSplit = false;
  els.compareContainer.addEventListener("pointerdown", (e) => {
    draggingSplit = true;
    updateSplitFromEvent(e);
  });
  window.addEventListener("pointermove", (e) => {
    if (draggingSplit) updateSplitFromEvent(e);
  });
  window.addEventListener("pointerup", () => {
    draggingSplit = false;
  });

  function updateSplitFromEvent(e) {
    const rect = els.compareContainer.getBoundingClientRect();
    setCompareSplit((e.clientX - rect.left) / rect.width);
  }

  els.enhanceGeminiBtn.addEventListener("click", runGeminiOnCurrentCapture);
  els.closeCompareBtn.addEventListener("click", () => els.compareModal.classList.add("hidden"));

  els.saveCompareBtn.addEventListener("click", async () => {
    if (!state.currentCapture) return;
    await savePhotoToDB(state.currentCapture);
    await refreshGalleryAndStorage();
    els.compareModal.classList.add("hidden");
    showToast("Zapisano w IndexedDB");
  });

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    a.click();
  }

  els.downloadCompareBtn.addEventListener("click", () => {
    if (!state.currentCapture) return;
    const ext = state.currentCapture.format === "image/png" ? "png" : "jpg";
    downloadDataUrl(state.currentCapture.enhancedUrl, `prozoom_${Date.now()}.${ext}`);
  });

  els.openGalleryBtn.addEventListener("click", async () => {
    await refreshGalleryAndStorage();
    els.galleryModal.classList.remove("hidden");
  });
  els.closeGalleryBtn.addEventListener("click", () => els.galleryModal.classList.add("hidden"));

  function openViewer(item) {
    state.activeViewerItem = item;
    els.viewerImg.src = item.enhancedUrl;
    const dateStr = new Date(item.createdAt).toLocaleString("pl-PL");
    els.viewerMeta.textContent = `${dateStr} • Zoom ${item.zoom.toFixed(1)}x • Tryb ${item.mode.toUpperCase()} • ${item.processingMs} ms`;
    els.galleryViewer.classList.remove("hidden");
  }

  els.viewerCloseBtn.addEventListener("click", () => els.galleryViewer.classList.add("hidden"));
  els.viewerCompareBtn.addEventListener("click", () => {
    if (!state.activeViewerItem) return;
    els.galleryViewer.classList.add("hidden");
    els.galleryModal.classList.add("hidden");
    openCompareModal(state.activeViewerItem);
  });
  els.viewerDownloadBtn.addEventListener("click", () => {
    if (!state.activeViewerItem) return;
    const ext = state.activeViewerItem.format === "image/png" ? "png" : "jpg";
    downloadDataUrl(state.activeViewerItem.enhancedUrl, `prozoom_${state.activeViewerItem.id}.${ext}`);
  });
  els.viewerDeleteBtn.addEventListener("click", async () => {
    if (!state.activeViewerItem) return;
    await deletePhotoFromDB(state.activeViewerItem.id);
    els.galleryViewer.classList.add("hidden");
    await refreshGalleryAndStorage();
    showToast("Usunięto zdjęcie");
  });

  function toggleSettings(open) {
    els.settingsBackdrop.classList.toggle("hidden", !open);
    els.settingsSheet.classList.toggle("open", open);
  }

  els.openSettingsBtn.addEventListener("click", () => toggleSettings(true));
  els.closeSettingsBtn.addEventListener("click", () => {
    saveSettings();
    toggleSettings(false);
  });
  els.settingsBackdrop.addEventListener("click", () => {
    saveSettings();
    toggleSettings(false);
  });

  els.geminiKeyInput.addEventListener("change", saveSettings);

  els.testGeminiBtn.addEventListener("click", async () => {
    saveSettings();
    const key = state.settings.geminiApiKey;
    if (!key) {
      els.geminiStatus.textContent = "Wpisz klucz API Gemini.";
      return;
    }
    els.geminiStatus.textContent = "Testowanie połączenia...";
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      els.geminiStatus.textContent = "Połączenie z Gemini API OK.";
      showToast("Klucz Gemini zweryfikowany");
    } catch (e) {
      els.geminiStatus.textContent = `Błąd połączenia: ${e.message}`;
    }
  });

  els.denoiseGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-val]");
    if (!btn) return;
    state.settings.denoise = btn.dataset.val;
    setSegmentedActive(els.denoiseGroup, state.settings.denoise);
    saveSettings();
  });

  els.formatGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-val]");
    if (!btn) return;
    state.settings.format = btn.dataset.val;
    setSegmentedActive(els.formatGroup, state.settings.format);
    saveSettings();
  });

  els.sharpSlider.addEventListener("input", () => {
    state.settings.sharpening = Number(els.sharpSlider.value);
    els.sharpVal.textContent = `${state.settings.sharpening}%`;
    saveSettings();
  });

  els.clearCacheBtn.addEventListener("click", async () => {
    await clearDB();
    await refreshGalleryAndStorage();
    showToast("Wyczyszczono pamięć IndexedDB");
  });

  els.zoomSlider.addEventListener("input", (e) => {
    applyZoom(e.target.value);
    haptic(6);
  });

  els.presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyZoom(Number(btn.dataset.zoom));
      haptic(14);
    });
  });

  els.switchCameraBtn.addEventListener("click", async () => {
    state.facingMode = state.facingMode === "environment" ? "user" : "environment";
    await initCamera();
  });

  els.aiModeBtn.addEventListener("click", () => {
    state.aiMode = state.aiMode === "local" ? "gemini" : "local";
    const isGemini = state.aiMode === "gemini";
    els.aiModeBtn.classList.toggle("active", isGemini);
    els.aiModeBtn.setAttribute("aria-pressed", String(isGemini));
    els.aiModeLabel.textContent = isGemini ? "GEMINI" : "LOCAL";
    showToast(isGemini ? "Tryb Gemini AI włączony" : "Tryb lokalny Canvas włączony");
  });

  els.retryCameraBtn.addEventListener("click", initCamera);

  window.addEventListener("DOMContentLoaded", () => {
    loadSettings();
    refreshGalleryAndStorage().catch(() => {});
    setTimeout(() => { initCamera().catch(() => {}); }, 80);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  });
})();
