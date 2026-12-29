import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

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
let viewerApi = null;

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
  const hero = $("top");
  const video = $("heroVideo");
  const btnIntroSound = $("btnIntroSound");
  const btnIntroSoundLabel = $("btnIntroSoundLabel");
  const btnIntroSkip = $("btnIntroSkip");
  const progressFill = $("heroIntroProgressFill");
  const btnReplay = $("btnReplay");
  const btnExplore = $("btnExplore");

  const INTRO_SEEN_KEY = "st_intro_seen_v18";
  const introSrc = v.src;
  const loopSrc = v.loopSrc || v.src;
  let inIntro = !sessionStorage.getItem(INTRO_SEEN_KEY);

  video.poster = v.poster;

  const updateSoundBtn = () => {
    const soundOn = !video.muted;
    btnIntroSound.setAttribute("aria-pressed", String(soundOn));
    btnIntroSoundLabel.textContent = soundOn ? "靜音" : "開啟配樂";
  };

  const enterHeroHeaderMode = (smoothScroll = false) => {
    if (!inIntro && !hero.classList.contains("is-intro")) return;
    inIntro = false;
    sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    hero.classList.remove("is-intro");
    // Switch seamlessly to clean textless muted loop for editorial Hero header
    video.muted = true;
    video.loop = true;
    if (video.dataset.mode !== "loop") {
      video.dataset.mode = "loop";
      video.src = loopSrc;
      video.load();
    }
    video.play().catch(() => {});
    if (smoothScroll && window.scrollY > 10) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const enterFullIntroMode = (withSound = false) => {
    inIntro = true;
    hero.classList.add("is-intro");
    window.scrollTo({ top: 0, behavior: "smooth" });
    video.loop = false;
    video.muted = !withSound;
    updateSoundBtn();
    if (video.dataset.mode !== "intro") {
      video.dataset.mode = "intro";
      video.src = introSrc;
      video.load();
    } else {
      video.currentTime = 0;
    }
    if (progressFill) progressFill.style.width = "0%";
    video.play().catch(() => {});
  };

  // Initial state: full-screen intro on first visit, compact header loop on revisit
  if (inIntro) {
    hero.classList.add("is-intro");
    video.dataset.mode = "intro";
    video.loop = false;
    video.muted = true;
    video.src = introSrc;
    updateSoundBtn();
    video.play().catch(() => {});
  } else {
    hero.classList.remove("is-intro");
    video.dataset.mode = "loop";
    video.loop = true;
    video.muted = true;
    video.src = loopSrc;
    video.play().catch(() => {});
  }

  video.addEventListener("timeupdate", () => {
    if (inIntro && progressFill && video.duration > 0) {
      progressFill.style.width = `${Math.min(100, (video.currentTime / video.duration) * 100)}%`;
    }
  });

  video.addEventListener("ended", () => {
    if (inIntro) {
      enterHeroHeaderMode(false);
    }
  });

  btnIntroSound.addEventListener("click", () => {
    video.muted = !video.muted;
    updateSoundBtn();
    if (video.paused) video.play().catch(() => {});
  });

  btnIntroSkip.addEventListener("click", () => {
    enterHeroHeaderMode(false);
  });

  btnReplay.addEventListener("click", () => {
    enterFullIntroMode(true);
  });

  btnExplore.addEventListener("click", () => {
    $("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Collapse intro smoothly if user scrolls down during intro
  window.addEventListener(
    "scroll",
    () => {
      if (inIntro && window.scrollY > 48) {
        enterHeroHeaderMode(false);
      }
    },
    { passive: true }
  );
}

// Parse "<x>m <y>m <z>m" into THREE.Vector3
function parseVec3(str, fallback = [0, 0, 0]) {
  if (!str) return new THREE.Vector3(...fallback);
  const parts = String(str)
    .trim()
    .split(/\s+/)
    .map((s) => parseFloat(s));
  if (parts.length < 3 || parts.some(Number.isNaN)) {
    return new THREE.Vector3(...fallback);
  }
  return new THREE.Vector3(parts[0], parts[1], parts[2]);
}

// Parse "<theta>deg <phi>deg <radius>m" matching model-viewer spherical convention
function parseOrbit(str) {
  const parts = String(str || "-45deg 54deg 1480m").trim().split(/\s+/);
  const toRad = (v, defDeg) => {
    if (!v || v === "auto") return THREE.MathUtils.degToRad(defDeg);
    const num = parseFloat(v);
    if (Number.isNaN(num)) return THREE.MathUtils.degToRad(defDeg);
    return v.endsWith("rad") ? num : THREE.MathUtils.degToRad(num);
  };
  const theta = toRad(parts[0], -45);
  const phi = toRad(parts[1], 54);
  const radius = parseFloat(parts[2]) || 1480;
  return { theta, phi, radius };
}

function orbitToPosition(target, orbit) {
  const sinPhi = Math.sin(orbit.phi);
  return new THREE.Vector3(
    target.x + orbit.radius * sinPhi * Math.sin(orbit.theta),
    target.y + orbit.radius * Math.cos(orbit.phi),
    target.z + orbit.radius * sinPhi * Math.cos(orbit.theta)
  );
}

function initThreeViewer(d, onFallbackIso) {
  const container = $("sasakiViewer");
  const canvas = $("threeCanvas");
  const hotspotLayer = $("threeHotspots");
  const prog = $("mvProgress");
  const progText = $("mvProgressText");

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch (err) {
    console.error("WebGL init failed:", err);
    onFallbackIso();
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  const fovDeg = parseFloat(d.model3d.fieldOfView) || 28;
  const camera = new THREE.PerspectiveCamera(fovDeg, 16 / 9, 4, 12000);

  const defaultTarget = parseVec3(d.model3d.cameraTarget, [-20, 16, -150]);
  const defaultOrbit = parseOrbit(d.model3d.cameraOrbit);
  const minOrbit = parseOrbit(d.model3d.minCameraOrbit || "auto 18deg 260m");
  const maxOrbit = parseOrbit(d.model3d.maxCameraOrbit || "auto 84deg 2800m");

  camera.position.copy(orbitToPosition(defaultTarget, defaultOrbit));

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(defaultTarget);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.95;
  controls.panSpeed = 0.85;
  controls.screenSpacePanning = false;
  controls.minPolarAngle = minOrbit.phi;
  controls.maxPolarAngle = maxOrbit.phi;
  controls.minDistance = minOrbit.radius;
  controls.maxDistance = maxOrbit.radius;
  controls.update();

  // High-key SASAKI architectural daylight rig (snow-white roofs + airy cool-grey shadows)
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xf0f3f7, 1.48);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffffff, 2.05);
  const shadowCenter = new THREE.Vector3(-20, 16, -185);
  sunLight.position.set(shadowCenter.x + 380, 560, shadowCenter.z + 360);
  sunLight.target.position.copy(shadowCenter);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 80;
  sunLight.shadow.camera.far = 1900;
  sunLight.shadow.camera.left = -480;
  sunLight.shadow.camera.right = 480;
  sunLight.shadow.camera.top = 480;
  sunLight.shadow.camera.bottom = -480;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.42;
  sunLight.shadow.radius = 2.2;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const fillLight = new THREE.DirectionalLight(0xf2f7ff, 0.45);
  fillLight.position.set(defaultTarget.x - 420, 280, defaultTarget.z - 320);
  scene.add(fillLight);

  // Tree billboards & projected 3D hotspots
  const treeBillboards = [];
  const hotspotItems = [];
  const projVec = new THREE.Vector3();

  // Smooth camera fly-to animation
  let camAnim = null;
  controls.addEventListener("start", () => {
    camAnim = null;
  });

  function flyTo(targetStr, orbitStr, durationMs = 540) {
    const endTarget = targetStr ? parseVec3(targetStr) : defaultTarget.clone();
    const endOrbit = orbitStr ? parseOrbit(orbitStr) : defaultOrbit;
    const endPos = orbitToPosition(endTarget, endOrbit);
    camAnim = {
      startTime: performance.now(),
      duration: durationMs,
      fromPos: camera.position.clone(),
      toPos: endPos,
      fromTarget: controls.target.clone(),
      toTarget: endTarget,
    };
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // Load GLB
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
  loader.setDRACOLoader(draco);

  loader.load(
    d.model3d.glbSrc,
    (gltf) => {
      const root = gltf.scene;
      let parksGreenMat = null;
      const westCommercialGrounds = [];
      const westCommercialMeshes = [];
      const wenjiaoLawnMeshes = [];
      root.traverse((obj) => {
        // 1) Hide architectural edge lines (real site shadows define the massing cleanly)
        if (
          obj.isLine ||
          obj.isLineSegments ||
          (obj.name && obj.name.includes("EdgeLines")) ||
          (obj.material && obj.material.name === "Mat_Site_ArchitecturalEdges")
        ) {
          obj.visible = false;
          return;
        }

        if (!obj.isMesh || !obj.geometry) return;

        const matName = obj.material && obj.material.name ? obj.material.name : "";
        const isTree =
          (obj.name && obj.name.startsWith("TreeCard_")) ||
          (obj.parent && obj.parent.name && obj.parent.name.startsWith("TreeCard_")) ||
          matName.startsWith("Mat_Sasaki_V2_");

        if (isTree) {
          // 2) 212 SASAKI 2D watercolor collage tree cards -> Y-axis billboard, no thin shadow artifacts
          obj.castShadow = false;
          obj.receiveShadow = false;

          if (!obj.userData._bbInit) {
            obj.userData._bbInit = true;
            if (obj.geometry.userData && obj.geometry.userData._bbCentered) {
              obj.geometry = obj.geometry.clone();
            }
            const geom = obj.geometry;
            geom.computeBoundingBox();
            const bb = geom.boundingBox;
            if (bb) {
              const cx = (bb.min.x + bb.max.x) * 0.5;
              const cy = bb.min.y;
              const cz = (bb.min.z + bb.max.z) * 0.5;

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
          }
          treeBillboards.push({ mesh: obj, baseYaw: obj.userData._bbBaseYaw || 0 });
          return;
        }

        // 3) Surrounding 3-district context buildings -> no cast/receive shadows (keep shadows inside site only)
        if (matName === "Mat_Context_OrigWhite") {
          obj.castShadow = false;
          obj.receiveShadow = false;
          return;
        }

        // 4) Eliminate Z-fighting on green parkway (綠園道), park paths, sidewalks & roads
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        if (matName === "Mat_Road_WhisperGrey") {
          obj.castShadow = false;
          obj.receiveShadow = true;
          mats.forEach((m) => {
            if (!m) return;
            m.polygonOffset = true;
            m.polygonOffsetFactor = 4;
            m.polygonOffsetUnits = 4;
            m.needsUpdate = true;
          });
          return;
        }

        if (matName === "Mat_08_Ground_Sidewalk_Plinths") {
          obj.castShadow = false;
          obj.receiveShadow = true;
          const nodeName = obj.name || (obj.parent && obj.parent.name) || "";
          if (/^Sidewalk_00_Zoning_Commercial_0[56789]$/.test(nodeName)) {
            westCommercialGrounds.push(obj);
          }
          mats.forEach((m) => {
            if (!m) return;
            m.polygonOffset = true;
            m.polygonOffsetFactor = 2;
            m.polygonOffsetUnits = 2;
            m.needsUpdate = true;
          });
          return;
        }

        if (matName === "Mat_Parks_OrigPastel") {
          if (!parksGreenMat && obj.material) parksGreenMat = obj.material;
          const pNodeName = obj.name || (obj.parent && obj.parent.name) || "";
          if (pNodeName === "Wenjiao1_CampusLawn") {
            wenjiaoLawnMeshes.push(obj);
          }
          obj.castShadow = false;
          obj.receiveShadow = true;
          const isTaiSugarGround =
            obj.name === "TaiSugar_Heritage_OpenPark_Ground" ||
            (obj.parent && obj.parent.name === "TaiSugar_Heritage_OpenPark_Ground");
          if (isTaiSugarGround) {
            const whiteMat = obj.material.clone();
            whiteMat.color.setHex(0xf7f7f5);
            whiteMat.roughness = 0.90;
            whiteMat.metalness = 0.0;
            whiteMat.polygonOffset = true;
            whiteMat.polygonOffsetFactor = 1;
            whiteMat.polygonOffsetUnits = 1;
            whiteMat.needsUpdate = true;
            obj.material = whiteMat;
            return;
          }
          obj.geometry.computeBoundingBox();
          const bb = obj.geometry.boundingBox;
          if (bb && bb.max.y < 1.8) {
            obj.position.y += 0.14;
          }
          mats.forEach((m) => {
            if (!m) return;
            m.polygonOffset = true;
            m.polygonOffsetFactor = -1;
            m.polygonOffsetUnits = -1;
            m.needsUpdate = true;
          });
          return;
        }

        if (matName === "Mat_08_Ground_ParkPaths") {
          obj.castShadow = false;
          obj.receiveShadow = true;
          obj.position.y += 0.24;
          mats.forEach((m) => {
            if (!m) return;
            m.polygonOffset = true;
            m.polygonOffsetFactor = -3;
            m.polygonOffsetUnits = -3;
            m.needsUpdate = true;
          });
          return;
        }

        // 5) Project site buildings, decks, skybridges, station, Costco & Wenjiao 1 -> real site-only shadows
        obj.castShadow = true;
        obj.receiveShadow = true;
        const clayOverrides = {
          "Mat_01_East3_Deck_2F (1)": 0xf3f3f0,
          "Mat_02_Stairs_Podium_2F (1)": 0xededeb,
          "Mat_01_East3_Podium_1F (1)": 0xe8e8e6,
          "Mat_02_Stairs_Podium_Base": 0xe8e8e6,
          "Mat_02_Stairs_Wenjiao1 (1)": 0xf0f0ee,
          "Mat_06_Detail_Skylights": 0xf0f0ee,
        };
        mats.forEach((m) => {
          if (!m) return;
          if (m.name && clayOverrides[m.name] !== undefined && m.color) {
            m.color.setHex(clayOverrides[m.name]);
          }
          if (!m.transparent && typeof m.roughness === "number") {
            m.roughness = Math.max(m.roughness, 0.84);
          }
          if (!m.transparent && typeof m.metalness === "number") {
            m.metalness = Math.min(m.metalness, 0.04);
          }
          m.needsUpdate = true;
        });
        westCommercialMeshes.push(obj);
      });

      scene.add(root);
      root.updateMatrixWorld(true);

      // Green the ground setbacks around the two commercial blocks west of the green parkway (B1 & B4)
      if (parksGreenMat && westCommercialGrounds.length) {
        const westGreenMat = parksGreenMat.clone();
        westGreenMat.polygonOffset = true;
        westGreenMat.polygonOffsetFactor = 0;
        westGreenMat.polygonOffsetUnits = 0;
        westGreenMat.needsUpdate = true;
        westCommercialGrounds.forEach((g) => {
          g.material = westGreenMat;
        });
      }

      // Add collision-free SASAKI collage perimeter trees around the two west-of-parkway commercial blocks
      if (treeBillboards.length > 0) {
        const westBuildingBoxes = [];
        const tmpBox = new THREE.Box3();
        westCommercialMeshes.forEach((m) => {
          tmpBox.setFromObject(m);
          if (
            tmpBox.max.y > 2.0 &&
            tmpBox.max.x > -465 &&
            tmpBox.min.x < -195 &&
            tmpBox.max.z > -545 &&
            tmpBox.min.z < -25
          ) {
            westBuildingBoxes.push(tmpBox.clone().expandByScalar(5.5));
          }
        });

        const existingTreePts = [];
        const tmpPos = new THREE.Vector3();
        treeBillboards.forEach((item) => {
          item.mesh.getWorldPosition(tmpPos);
          existingTreePts.push({ x: tmpPos.x, z: tmpPos.z });
        });

        const candidateSpots = [
          // B1 north & west & south-west green setback perimeter
          [-372, -502], [-348, -508], [-322, -510], [-294, -508], [-266, -502],
          [-365, -472], [-358, -442], [-348, -412], [-338, -382], [-326, -352],
          [-252, -482], [-242, -450], [-234, -416], [-228, -382],
          // B4 west, north, south & east green setback perimeter
          [-322, -168], [-318, -142], [-314, -114], [-310, -86], [-304, -58],
          [-286, -172], [-260, -174], [-246, -148], [-244, -116], [-242, -84], [-256, -52],
        ];

        let added = 0;
        candidateSpots.forEach(([x, z], idx) => {
          const blocked = westBuildingBoxes.some(
            (b) => x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z
          );
          if (blocked) return;
          const tooClose = existingTreePts.some(
            (p) => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < 16 * 16
          );
          if (tooClose) return;

          const template = treeBillboards[(idx * 7) % treeBillboards.length];
          const clone = template.mesh.clone();
          clone.position.set(x, 0.14, z);
          const scaleJitter = 0.88 + ((idx * 17) % 5) * 0.06;
          clone.scale.set(scaleJitter, scaleJitter, scaleJitter);
          clone.castShadow = false;
          clone.receiveShadow = false;
          scene.add(clone);
          treeBillboards.push({ mesh: clone, baseYaw: template.baseYaw });
          existingTreePts.push({ x, z });
          added++;
        });
        window.__westCommercialTreesAdded = added;

        // Populate Wenjiao 1 (文教一) campus lawn with organic SASAKI collage tree groves
        if (wenjiaoLawnMeshes.length > 0) {
          const lawnBox = new THREE.Box3();
          wenjiaoLawnMeshes.forEach((lm) => {
            lawnBox.expandByObject(lm);
            const lmMats = Array.isArray(lm.material) ? lm.material : [lm.material];
            lmMats.forEach((m) => {
              if (m) m.side = THREE.DoubleSide;
            });
          });

          const wenjiaoBuildingBoxes = [];
          westCommercialMeshes.forEach((m) => {
            tmpBox.setFromObject(m);
            if (tmpBox.max.y > 1.2 && tmpBox.intersectsBox(lawnBox)) {
              wenjiaoBuildingBoxes.push(tmpBox.clone().expandByScalar(7.5));
            }
          });

          const raycaster = new THREE.Raycaster();
          const rayOrigin = new THREE.Vector3();
          const rayDir = new THREE.Vector3(0, -1, 0);
          const origTreeCount = treeBillboards.length;

          // Deterministic seeded PRNG for natural SASAKI park groves
          let seed = 20261230;
          const rand = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
          };

          const tryPlaceWenjiaoTree = (x, z, minSpacing) => {
            if (x < lawnBox.min.x + 6 || x > lawnBox.max.x - 6) return false;
            if (z < lawnBox.min.z + 6 || z > lawnBox.max.z - 6) return false;
            const blocked = wenjiaoBuildingBoxes.some(
              (b) => x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z
            );
            if (blocked) return false;
            const tooClose = existingTreePts.some(
              (p) => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < minSpacing * minSpacing
            );
            if (tooClose) return false;

            rayOrigin.set(x, 60, z);
            raycaster.set(rayOrigin, rayDir);
            const hits = raycaster.intersectObjects(wenjiaoLawnMeshes, false);
            if (!hits.length) return false;

            const idx = wenjiaoAdded;
            const template = treeBillboards[(idx * 11 + 3) % origTreeCount];
            const clone = template.mesh.clone();
            clone.position.set(x, hits[0].point.y, z);
            const s = 0.84 + rand() * 0.38;
            clone.scale.set(s, s, s);
            clone.castShadow = false;
            clone.receiveShadow = false;
            scene.add(clone);
            treeBillboards.push({ mesh: clone, baseYaw: template.baseYaw });
            existingTreePts.push({ x, z });
            wenjiaoAdded++;
            return true;
          };

          let wenjiaoAdded = 0;
          const targetTrees = 52;
          let attempts = 0;

          // 1) Organic groves (clusters of 2-4 trees) matching Barclay Park rhythm
          while (wenjiaoAdded < targetTrees && attempts < 700) {
            attempts++;
            const cx = lawnBox.min.x + 10 + rand() * (lawnBox.max.x - lawnBox.min.x - 20);
            const cz = lawnBox.min.z + 10 + rand() * (lawnBox.max.z - lawnBox.min.z - 20);
            if (!tryPlaceWenjiaoTree(cx, cz, 18)) continue;
            const clusterSize = 1 + Math.floor(rand() * 3);
            for (let k = 0; k < clusterSize && wenjiaoAdded < targetTrees; k++) {
              const ang = rand() * Math.PI * 2;
              const dist = 13 + rand() * 18;
              tryPlaceWenjiaoTree(cx + Math.cos(ang) * dist, cz + Math.sin(ang) * dist, 12.5);
            }
          }
          window.__wenjiaoTreesAdded = wenjiaoAdded;
        }
      }

      window.__treeBillboardCount = treeBillboards.length;

      if (prog) {
        prog.style.opacity = "0";
        setTimeout(() => {
          prog.style.display = "none";
        }, 380);
      }
    },
    (xhr) => {
      if (progText && xhr && xhr.total > 0) {
        const pct = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
        progText.textContent = `載入 Sasaki 3D 基地模型中… ${pct}%`;
      }
    },
    (err) => {
      console.error("GLB load failed:", err);
      if (prog) prog.style.display = "none";
      onFallbackIso();
    }
  );

  // Render loop
  let rafId = 0;
  function animate(now) {
    rafId = requestAnimationFrame(animate);

    if (camAnim) {
      const t = Math.min(1, (now - camAnim.startTime) / camAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, ease);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, ease);
      if (t >= 1) camAnim = null;
    }

    controls.update();

    // 360-degree Y-axis cylindrical billboarding for 2D collage trees
    if (treeBillboards.length) {
      const theta = Math.atan2(
        camera.position.x - controls.target.x,
        camera.position.z - controls.target.z
      );
      for (let i = 0; i < treeBillboards.length; i++) {
        const item = treeBillboards[i];
        item.mesh.rotation.y = theta - item.baseYaw;
      }
    }

    renderer.render(scene, camera);

    // Project 3D hotspots to 2D overlay
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w > 0 && h > 0 && hotspotItems.length) {
      for (let i = 0; i < hotspotItems.length; i++) {
        const hs = hotspotItems[i];
        projVec.copy(hs.pos).project(camera);
        const visible = projVec.z >= -1 && projVec.z <= 1;
        if (!visible) {
          hs.el.style.display = "none";
          continue;
        }
        const x = (projVec.x * 0.5 + 0.5) * w;
        const y = (-projVec.y * 0.5 + 0.5) * h;
        hs.el.style.display = "flex";
        hs.el.style.left = `${x.toFixed(1)}px`;
        hs.el.style.top = `${y.toFixed(1)}px`;
      }
    }
  }
  rafId = requestAnimationFrame(animate);

  return {
    addHotspot(spot, el) {
      hotspotLayer.appendChild(el);
      hotspotItems.push({ pos: parseVec3(spot.pos3d), el });
    },
    focusSpot(spot) {
      flyTo(spot.cameraTarget, spot.cameraOrbit, 520);
    },
    resetCamera() {
      flyTo(d.model3d.cameraTarget, d.model3d.cameraOrbit, 560);
    },
    resize,
    destroy() {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
    },
  };
}

function setupExplorer(d) {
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
    if (is3d && viewerApi) {
      requestAnimationFrame(() => viewerApi.resize());
    }
  };

  tab3d.addEventListener("click", () => switchMode("3d"));
  tabIso.addEventListener("click", () => switchMode("iso"));

  viewerApi = initThreeViewer(d, () => {
    switchMode("iso");
    $("explorerHint").textContent = "3D 模型載入異常，已自動切換為 30° 等角構想圖模式";
  });

  btnResetCam.addEventListener("click", () => {
    if (viewerApi) viewerApi.resetCamera();
  });

  // Configure 30° Sasaki isometric image view
  isoImage.src = showIsoAnalysis ? d.isometric.analysisImage : d.isometric.baseImage;
  isoCaption.textContent = d.isometric.caption;

  btnIsoLayer.addEventListener("click", () => {
    showIsoAnalysis = !showIsoAnalysis;
    btnIsoLayer.setAttribute("aria-pressed", String(showIsoAnalysis));
    isoImage.src = showIsoAnalysis ? d.isometric.analysisImage : d.isometric.baseImage;
  });

  // Inject circular hotspots onto 3D model, 30° isometric map, and quick-jump strip
  d.hotspots.forEach((spot) => {
    // 1) 3D model hotspot button
    const pin3d = createHotspotPin(spot);
    pin3d.addEventListener("click", (e) => {
      e.stopPropagation();
      if (viewerApi) viewerApi.focusSpot(spot);
      clearTimeout(openTimer);
      openTimer = setTimeout(() => openGallery(spot), 420);
    });
    if (viewerApi) {
      viewerApi.addHotspot(spot, pin3d);
    }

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
      if (!panel3d.hidden && viewerApi) viewerApi.focusSpot(spot);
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
