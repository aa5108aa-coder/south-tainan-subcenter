(function () {
  "use strict";

  const CAMERA_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>' +
    '<circle cx="12" cy="13" r="4"/></svg>';

  let appData = null;
  let activeSpot = null;
  let activePhotoIdx = 0;
  let showIsoAnalysis = true;
  let touchStartX = null;
  let lastFocusedEl = null;
  let openTimer = null;

  const $ = (id) => document.getElementById(id);

  async function init() {
    try {
      const res = await fetch("content.json", { cache: "no-store" });
      if (!res.ok) throw new Error("無法讀取 content.json (" + res.status + ")");
      appData = await res.json();
    } catch (err) {
      $("siteDescription").textContent = "內容設定檔載入失敗，請重新整理頁面。";
      console.error(err);
      return;
    }

    applyTheme(appData.site.theme);
    populateCopy(appData);
    setupHeroVideo(appData.video);
    setupExplorer(appData);
    setupGalleryControls();
  }

  function applyTheme(theme) {
    if (!theme) return;
    const root = document.documentElement.style;
    if (theme.navy) root.setProperty("--navy", theme.navy);
    if (theme.sage) root.setProperty("--sage", theme.sage);
    if (theme.paper) root.setProperty("--paper", theme.paper);
  }

  function populateCopy(d) {
    document.title = `${d.site.title}｜${d.site.subtitle}`;
    $("heroTeam").textContent = d.site.eyebrow;
    $("heroTitle").textContent = d.site.title;
    $("heroSubtitle").textContent = d.site.subtitle;
    $("siteDescription").textContent = d.site.description;
    $("footerBrand").textContent = `${d.site.title}｜${d.site.subtitle}`;
    $("footerSub").textContent = d.site.eyebrow;

    $("linkRenders").href = d.resources.rendersFolderUrl;
    $("linkRendersLabel").textContent = d.resources.rendersFolderLabel;
    $("linkVideo").href = d.resources.videoFolderUrl;
    $("linkVideoLabel").textContent = d.resources.videoFolderLabel;
  }

  function setupHeroVideo(v) {
    const video = $("heroVideo");
    const btnSound = $("btnSound");
    const btnSoundLabel = $("btnSoundLabel");
    const btnReplay = $("btnReplay");
    const btnExplore = $("btnExplore");
    const endedBanner = $("filmEndedBanner");
    const btnEndedJump = $("btnEndedJump");

    video.poster = v.poster;
    video.src = v.src;

    const jumpToExplorer = () => {
      $("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
    };

    btnExplore.addEventListener("click", jumpToExplorer);
    btnEndedJump.addEventListener("click", jumpToExplorer);

    btnSound.addEventListener("click", () => {
      video.muted = !video.muted;
      const soundOn = !video.muted;
      btnSound.setAttribute("aria-pressed", String(soundOn));
      btnSoundLabel.textContent = soundOn ? "靜音" : "開啟聲音";
      if (video.paused) video.play().catch(() => {});
    });

    btnReplay.addEventListener("click", () => {
      endedBanner.hidden = true;
      video.currentTime = 0;
      video.play().catch(() => {});
    });

    video.addEventListener("ended", () => {
      endedBanner.hidden = false;
      if (v.autoScrollOnEnd && window.scrollY < 80) {
        setTimeout(() => {
          if (window.scrollY < 80) jumpToExplorer();
        }, 1200);
      }
    });

    // Ensure autoplay gracefully works on mobile browsers
    video.play().catch(() => {});
  }

  function setupExplorer(d) {
    const mv = $("sasakiViewer");
    const tab3d = $("tab3d");
    const tabIso = $("tabIso");
    const panel3d = $("panel3d");
    const panelIso = $("panelIso");
    const btnIsoLayer = $("btnIsoLayer");
    const isoImage = $("isoImage");
    const isoCaption = $("isoCaption");
    const isoHotspots = $("isoHotspots");
    const districtStrip = $("districtStrip");
    const btnResetCam = $("btnResetCam");

    // Configure model-viewer from content.json
    mv.setAttribute("src", d.model3d.glbSrc);
    mv.setAttribute("poster", d.model3d.poster);
    mv.setAttribute("camera-orbit", d.model3d.cameraOrbit);
    mv.setAttribute("camera-target", d.model3d.cameraTarget);
    mv.setAttribute("field-of-view", d.model3d.fieldOfView);
    mv.setAttribute("min-camera-orbit", d.model3d.minCameraOrbit);
    mv.setAttribute("max-camera-orbit", d.model3d.maxCameraOrbit);
    mv.setAttribute("exposure", d.model3d.exposure);
    mv.setAttribute("shadow-intensity", d.model3d.shadowIntensity);
    mv.setAttribute("shadow-softness", d.model3d.shadowSoftness);

    // 360-degree Y-axis cylindrical billboarding for 2D SASAKI collage tree cards
    let mvSceneRef = null;
    let treeBillboards = [];

    const updateTreeBillboards = () => {
      if (!treeBillboards.length) return;
      const orbit = mv.getCameraOrbit();
      const theta = orbit ? orbit.theta : 0;
      for (let i = 0; i < treeBillboards.length; i++) {
        const item = treeBillboards[i];
        item.mesh.rotation.y = theta - item.baseYaw;
      }
      if (mvSceneRef && typeof mvSceneRef.queueRender === "function") {
        mvSceneRef.queueRender();
      }
    };

    const initTreeBillboards = () => {
      try {
        const sceneSym = Object.getOwnPropertySymbols(mv).find((s) => s.description === "scene");
        mvSceneRef = sceneSym ? mv[sceneSym] : null;
        if (!mvSceneRef) return;
        treeBillboards = [];
        mvSceneRef.traverse((obj) => {
          if (!obj.isMesh || !obj.geometry) return;
          const isTree =
            (obj.name && obj.name.startsWith("TreeCard_")) ||
            (obj.parent && obj.parent.name && obj.parent.name.startsWith("TreeCard_")) ||
            (obj.material && obj.material.name && obj.material.name.startsWith("Mat_Sasaki_V2_"));
          if (!isTree) return;
          if (!obj.userData._bbInit) {
            obj.userData._bbInit = true;
            if (obj.geometry.userData && obj.geometry.userData._bbCentered) {
              obj.geometry = obj.geometry.clone();
            }
            const geom = obj.geometry;
            geom.computeBoundingBox();
            const bb = geom.boundingBox;
            if (!bb) return;
            const cx = (bb.min.x + bb.max.x) * 0.5;
            const cy = bb.min.y;
            const cz = (bb.min.z + bb.max.z) * 0.5;

            // Find widest horizontal span vector of the flat tree card to compute its facing normal
            const pos = geom.attributes.position;
            let bestDist2 = -1;
            let wx = 1, wz = 0;
            const n = Math.min(pos.count, 32);
            for (let a = 0; a < n; a++) {
              const ax = pos.getX(a), az = pos.getZ(a);
              for (let b = a + 1; b < n; b++) {
                const dx = pos.getX(b) - ax;
                const dz = pos.getZ(b) - az;
                const d2 = dx * dx + dz * dz;
                if (d2 > bestDist2) {
                  bestDist2 = d2;
                  wx = dx;
                  wz = dz;
                }
              }
            }
            const baseYaw = Math.atan2(-wz, wx);

            geom.translate(-cx, -cy, -cz);
            geom.computeBoundingBox();
            geom.computeBoundingSphere();
            geom.userData = geom.userData || {};
            geom.userData._bbCentered = true;

            obj.position.set(obj.position.x + cx, obj.position.y + cy, obj.position.z + cz);
            obj.userData._bbBaseYaw = baseYaw;
          }
          treeBillboards.push({ mesh: obj, baseYaw: obj.userData._bbBaseYaw || 0 });
        });
        window.__treeBillboardCount = treeBillboards.length;
        enhanceSasakiDaylight();
        updateTreeBillboards();
      } catch (err) {
        console.warn("Tree billboard init skipped:", err);
      }
    };

    // Inject directional architectural sunlight + cool sky fill matching Rhino Rendered / Isometric tone
    const enhanceSasakiDaylight = () => {
      try {
        if (!mvSceneRef || mvSceneRef.userData._sasakiSunAdded) return;
        mvSceneRef.userData._sasakiSunAdded = true;
        let DirLightCtor = null;
        mvSceneRef.traverse((obj) => {
          if (obj.isDirectionalLight && !DirLightCtor) {
            DirLightCtor = obj.constructor;
          }
          if (obj.isLine || obj.isLineSegments || (obj.name && obj.name.includes("EdgeLines"))) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (!m) return;
              if (m.color && typeof m.color.setHex === "function") {
                m.color.setHex(0x3a4856);
              }
              m.opacity = 0.90;
              m.transparent = true;
              if ("toneMapped" in m) m.toneMapped = false;
              m.needsUpdate = true;
            });
          }
          if (obj.isMesh) {
            const matName = obj.material && obj.material.name ? obj.material.name : "";
            const isTree =
              (obj.name && obj.name.startsWith("TreeCard_")) ||
              matName.startsWith("Mat_Sasaki_V2_");
            if (!isTree) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          }
        });
        if (DirLightCtor) {
          const sun = new DirLightCtor(0xffffff, 1.15);
          sun.position.set(420, 620, 320);
          sun.castShadow = true;
          if (sun.shadow) {
            sun.shadow.mapSize.width = 2048;
            sun.shadow.mapSize.height = 2048;
            sun.shadow.bias = -0.0004;
            sun.shadow.normalBias = 0.35;
            const cam = sun.shadow.camera;
            if (cam) {
              cam.near = 50;
              cam.far = 2200;
              cam.left = -750;
              cam.right = 750;
              cam.top = 750;
              cam.bottom = -750;
              cam.updateProjectionMatrix();
            }
          }
          mvSceneRef.add(sun);

          const fill = new DirLightCtor(0xe4effa, 0.38);
          fill.position.set(-380, 260, -280);
          mvSceneRef.add(fill);
        }
        if (typeof mvSceneRef.queueRender === "function") {
          mvSceneRef.queueRender();
        }
      } catch (err) {
        console.warn("Sasaki daylight rig skipped:", err);
      }
    };

    mv.addEventListener("load", () => {
      const prog = $("mvProgress");
      if (prog) prog.style.opacity = "0";
      initTreeBillboards();
    });

    mv.addEventListener("camera-change", updateTreeBillboards);

    mv.addEventListener("error", () => {
      const prog = $("mvProgress");
      if (prog) prog.style.display = "none";
      switchMode("iso");
      $("explorerHint").textContent = "3D 模型載入異常，已自動切換為 30° 等角構想圖模式";
    });

    btnResetCam.addEventListener("click", () => {
      mv.cameraOrbit = d.model3d.cameraOrbit;
      mv.cameraTarget = d.model3d.cameraTarget;
      mv.fieldOfView = d.model3d.fieldOfView;
    });

    // Configure 30° Sasaki isometric image view
    isoImage.src = showIsoAnalysis ? d.isometric.analysisImage : d.isometric.baseImage;
    isoCaption.textContent = d.isometric.caption;

    btnIsoLayer.addEventListener("click", () => {
      showIsoAnalysis = !showIsoAnalysis;
      btnIsoLayer.setAttribute("aria-pressed", String(showIsoAnalysis));
      isoImage.src = showIsoAnalysis ? d.isometric.analysisImage : d.isometric.baseImage;
    });

    // Mode tabs
    const switchMode = (mode) => {
      const is3d = mode === "3d";
      tab3d.classList.toggle("is-active", is3d);
      tab3d.setAttribute("aria-selected", String(is3d));
      tabIso.classList.toggle("is-active", !is3d);
      tabIso.setAttribute("aria-selected", String(!is3d));
      panel3d.hidden = !is3d;
      panelIso.hidden = is3d;
      btnIsoLayer.hidden = is3d;
      $("explorerHint").textContent = is3d
        ? "拖曳旋轉、雙指縮放，點擊圓形標記檢視街廓渲染圖"
        : "點擊圖面上圓形標記，展開各特色街廓渲染照片";
    };

    tab3d.addEventListener("click", () => switchMode("3d"));
    tabIso.addEventListener("click", () => switchMode("iso"));

    // Inject circular hotspots onto 3D model, 30° isometric map, and quick-jump strip
    d.hotspots.forEach((spot) => {
      // 1) 3D model hotspot button
      const pin3d = createHotspotPin(spot);
      pin3d.setAttribute("slot", `hotspot-${spot.id}`);
      pin3d.setAttribute("data-position", spot.pos3d);
      pin3d.setAttribute("data-normal", spot.normal3d || "0m 1m 0m");
      pin3d.addEventListener("click", (e) => {
        e.stopPropagation();
        focusSpot(spot, mv);
        clearTimeout(openTimer);
        openTimer = setTimeout(() => openGallery(spot), 380);
      });
      mv.appendChild(pin3d);

      // 2) 30° Isometric hotspot button
      const pinIso = createHotspotPin(spot);
      pinIso.style.left = `${spot.isoX}%`;
      pinIso.style.top = `${spot.isoY}%`;
      pinIso.addEventListener("click", () => openGallery(spot));
      isoHotspots.appendChild(pinIso);

      // 3) Quick-jump district pill
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "district-pill";
      pill.dataset.spotId = spot.id;
      pill.innerHTML =
        `<span class="pill-code">${spot.code}</span>` +
        `<span class="pill-text">${spot.label}</span>` +
        `<span class="pill-count">${spot.photos.length} 張</span>`;
      pill.addEventListener("click", () => {
        if (!panel3d.hidden) focusSpot(spot, mv);
        openGallery(spot);
      });
      districtStrip.appendChild(pill);
    });
  }

  function createHotspotPin(spot) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hotspot-pin";
    btn.setAttribute("aria-label", `檢視 ${spot.fullTitle} 照片`);
    btn.innerHTML = `${CAMERA_ICON}<span class="hotspot-tag">${spot.label}</span>`;
    return btn;
  }

  function focusSpot(spot, mv) {
    if (spot.cameraTarget) mv.cameraTarget = spot.cameraTarget;
    if (spot.cameraOrbit) mv.cameraOrbit = spot.cameraOrbit;
  }

  function openGallery(spot) {
    lastFocusedEl = document.activeElement;
    activeSpot = spot;
    activePhotoIdx = 0;

    document.querySelectorAll(".district-pill").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.spotId === spot.id);
    });

    $("galleryZone").textContent = spot.zoneTag;
    $("galleryTitle").textContent = spot.fullTitle;
    $("gallerySummary").textContent = spot.summary;

    const multi = spot.photos.length > 1;
    $("galleryPrev").hidden = !multi;
    $("galleryNext").hidden = !multi;

    renderGalleryPhoto();
    $("galleryBackdrop").hidden = false;
    document.body.style.overflow = "hidden";
    $("galleryClose").focus();
  }

  function renderGalleryPhoto() {
    if (!activeSpot) return;
    const photos = activeSpot.photos;
    const p = photos[activePhotoIdx];
    const img = $("galleryImg");
    img.onerror = () => {
      $("galleryCaption").textContent = "圖片載入失敗，請檢查網路或重新整理";
    };
    img.src = p.src;
    img.alt = p.caption;
    $("galleryCaption").textContent = p.caption;
    $("galleryMood").textContent = p.mood || "";
    $("galleryCounter").textContent = `${activePhotoIdx + 1} / ${photos.length}`;

    const dots = $("galleryDots");
    dots.innerHTML = "";
    if (photos.length > 1) {
      photos.forEach((_, idx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "gallery-dot" + (idx === activePhotoIdx ? " is-active" : "");
        dot.setAttribute("aria-label", `第 ${idx + 1} 張`);
        dot.addEventListener("click", () => {
          activePhotoIdx = idx;
          renderGalleryPhoto();
        });
        dots.appendChild(dot);
      });
    }
  }

  function stepPhoto(delta) {
    if (!activeSpot || activeSpot.photos.length <= 1) return;
    const len = activeSpot.photos.length;
    activePhotoIdx = (activePhotoIdx + delta + len) % len;
    renderGalleryPhoto();
  }

  function closeGallery() {
    clearTimeout(openTimer);
    $("galleryBackdrop").hidden = true;
    document.body.style.overflow = "";
    activeSpot = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  function setupGalleryControls() {
    $("galleryClose").addEventListener("click", closeGallery);
    $("galleryPrev").addEventListener("click", () => stepPhoto(-1));
    $("galleryNext").addEventListener("click", () => stepPhoto(1));

    $("galleryBackdrop").addEventListener("click", (e) => {
      if (e.target === $("galleryBackdrop")) closeGallery();
    });

    document.addEventListener("keydown", (e) => {
      if (!activeSpot) return;
      if (e.key === "Escape") closeGallery();
      if (e.key === "ArrowLeft") stepPhoto(-1);
      if (e.key === "ArrowRight") stepPhoto(1);
    });

    // Touch swipe for mobile gallery
    const viewer = $("galleryViewer");
    viewer.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
      },
      { passive: true }
    );
    viewer.addEventListener(
      "touchend",
      (e) => {
        if (touchStartX === null) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(dx) > 42) stepPhoto(dx < 0 ? 1 : -1);
      },
      { passive: true }
    );
  }

  init();
})();
