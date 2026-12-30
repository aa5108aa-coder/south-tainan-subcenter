import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const CAMERA_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>' +
  '<circle cx="12" cy="13" r="4"/></svg>';

const ZONE_META = {
  all: {
    title: "全區機能分區總覽",
    desc: "依基地三維量體與地盤劃分六大空間機能。點選下方色塊或圖例可單獨聚焦特定機能，亦可切換右上「平面」檢視都市配置圖。",
    viewTarget: "-20m 14m -155m",
    viewOrbit: "-38deg 52deg 1480m",
  },
  commercial: {
    title: "商業消費軸帶",
    desc: "包含站前 B2／B3 商務複合量體、B6 商業街廓、大型商場及台糖歷史建築周邊，串聯日常消費與商務機能。",
    viewTarget: "-95m 20m -145m",
    viewOrbit: "-42deg 54deg 1080m",
  },
  residential: {
    title: "住宅生活街廓",
    desc: "圍繞商業核心與綠園道配置的中高層住宅群，退縮留設中庭與人行綠帶，形塑靜謐的日常居住環境。",
    viewTarget: "5m 18m -275m",
    viewOrbit: "-30deg 52deg 1180m",
  },
  transit: {
    title: "雙鐵交通轉乘核心",
    desc: "以臺鐵南臺南站折板站體為門戶，串聯捷運紅線高架、出入口與地面道路系統，構成南區核心轉乘節點。",
    viewTarget: "-135m 14m -25m",
    viewOrbit: "-52deg 54deg 920m",
  },
  culture: {
    title: "文教與公共場域",
    desc: "文教一區整合圖書館、藝文場館與開闊校園草坪，維持較低建築高度並以綠化與天橋銜接鐵道綠園道。",
    viewTarget: "220m 16m -125m",
    viewOrbit: "-24deg 52deg 1040m",
  },
  green: {
    title: "公園與立體綠網",
    desc: "串聯鐵道綠園道、街廓退縮植栽帶、公園步道、屋頂與二層平台綠化，建構連續的都市生態與遮蔭系統。",
    viewTarget: "-35m 12m -160m",
    viewOrbit: "-35deg 48deg 1460m",
  },
};

const LEGEND_SWATCHES = [
  { key: "commercial", label: "商業消費", color: "#C9785D" },
  { key: "residential", label: "住宅生活", color: "#D7A652" },
  { key: "transit", label: "雙鐵交通", color: "#3D7699" },
  { key: "culture", label: "文教公設", color: "#7B6D9A" },
  { key: "green", label: "公園綠網", color: "#5D8F68" },
  { key: "skybridge", label: "立體步行", color: "#2B8A8E" },
];

const PLAN_VIEW = {
  target: "-25m 10m -135m",
  orbit: "0deg 4deg 2340m",
};

const SKYBRIDGE_VIEW = {
  target: "-25m 14m -135m",
  orbit: "-46deg 46deg 1120m",
};

let appData = null;
let activeSpot = null;
let activePhotoIdx = 0;
let showIsoAnalysis = true;
let touchStartX = null;
let lastFocusedEl = null;
let openTimer = null;
let viewerApi = null;

const urlParams = new URLSearchParams(window.location.search);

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
  const forceSkipIntro = urlParams.get("skipIntro") === "1";
  const introSrc = v.src;
  const loopSrc = v.loopSrc || v.src;
  let inIntro = !forceSkipIntro && !sessionStorage.getItem(INTRO_SEEN_KEY);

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
    if (inIntro) enterHeroHeaderMode(false);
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

function rgbNear(color, r, g, b, tol = 0.032) {
  if (!color) return false;
  return (
    Math.abs(color.r - r) <= tol &&
    Math.abs(color.g - g) <= tol &&
    Math.abs(color.b - b) <= tol
  );
}

function makePaletteMaterial(hex, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.86,
    metalness: opts.metalness ?? 0.02,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (opts.emissive !== undefined) {
    mat.emissive.setHex(opts.emissive);
    mat.emissiveIntensity = opts.emissiveIntensity ?? 0.14;
  }
  if (opts.polygonOffset) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = opts.offsetFactor ?? 1;
    mat.polygonOffsetUnits = opts.offsetUnits ?? 1;
  }
  return mat;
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
  renderer.toneMappingExposure = 1.24;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  const fovDeg = parseFloat(d.model3d.fieldOfView) || 28;
  const camera = new THREE.PerspectiveCamera(fovDeg, 16 / 9, 4, 12000);

  const defaultTarget = parseVec3(d.model3d.cameraTarget, [-20, 16, -150]);
  const defaultOrbit = parseOrbit(d.model3d.cameraOrbit);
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
  // Allow near-vertical top-down Plan View
  controls.minPolarAngle = 0.04;
  controls.maxPolarAngle = maxOrbit.phi;
  controls.minDistance = 240;
  controls.maxDistance = maxOrbit.radius;
  controls.update();

  // High-key architectural daylight rig
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xf0f3f7, 1.44);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffffff, 2.02);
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

  const treeBillboards = [];
  const hotspotItems = [];
  const classifiedMeshes = [];
  const projVec = new THREE.Vector3();

  // Pre-allocated architectural diagram materials (zero per-mesh mutation, matching polygonOffset)
  const palette = {
    commercial: {
      building: makePaletteMaterial(0xc9785d, { roughness: 0.78 }),
      detail: makePaletteMaterial(0xaa6047, { roughness: 0.82 }),
      ground: makePaletteMaterial(0xeed7ce, { roughness: 0.92, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
    },
    residential: {
      building: makePaletteMaterial(0xd7a652, { roughness: 0.78 }),
      detail: makePaletteMaterial(0xb8893c, { roughness: 0.82 }),
      ground: makePaletteMaterial(0xf3e5ca, { roughness: 0.92, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
    },
    transit: {
      building: makePaletteMaterial(0x3d7699, { roughness: 0.74 }),
      accent: makePaletteMaterial(0xb94b47, { roughness: 0.68 }),
      detail: makePaletteMaterial(0x2f5f7c, { roughness: 0.80 }),
      ground: makePaletteMaterial(0xd4e2ec, { roughness: 0.92, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      road: makePaletteMaterial(0x9fb2bf, { roughness: 0.94, polygonOffset: true, offsetFactor: 4, offsetUnits: 4 }),
    },
    culture: {
      building: makePaletteMaterial(0x7b6d9a, { roughness: 0.78 }),
      detail: makePaletteMaterial(0x61557c, { roughness: 0.82 }),
      ground: makePaletteMaterial(0xe2dde9, { roughness: 0.92, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
    },
    green: {
      building: makePaletteMaterial(0x5d8f68, { roughness: 0.84 }),
      ground: makePaletteMaterial(0x7eae84, { roughness: 0.92, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
      path: makePaletteMaterial(0xe6e0cf, { roughness: 0.92, polygonOffset: true, offsetFactor: -3, offsetUnits: -3 }),
    },
    skybridge: {
      solid: makePaletteMaterial(0x2b8a8e, { roughness: 0.56, emissive: 0x0e3b3e, emissiveIntensity: 0.16 }),
      xray: makePaletteMaterial(0x1f7f85, { roughness: 0.5, emissive: 0x0e4246, emissiveIntensity: 0.24 }),
      rail: makePaletteMaterial(0x47aeb2, { roughness: 0.35, transparent: true, opacity: 0.88 }),
    },
    dim: {
      building: makePaletteMaterial(0xebeae4, { roughness: 0.94 }),
      vellum: makePaletteMaterial(0xecebe5, { roughness: 0.95, transparent: true, opacity: 0.26, depthWrite: true }),
      context: makePaletteMaterial(0xefeee9, { roughness: 0.96 }),
      ground: makePaletteMaterial(0xeae9e3, { roughness: 0.96, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      greenGround: makePaletteMaterial(0xdfe3db, { roughness: 0.96, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
      road: makePaletteMaterial(0xdfe3e7, { roughness: 0.96, polygonOffset: true, offsetFactor: 4, offsetUnits: 4 }),
      detail: makePaletteMaterial(0xe2e1db, { roughness: 0.94 }),
    },
  };

  // Cloned translucent materials for 2D collage trees so alpha cutout textures stay crisp
  const dimTreeMatCache = new Map();
  const getDimTreeMat = (origMat) => {
    if (!origMat) return origMat;
    if (dimTreeMatCache.has(origMat)) return dimTreeMatCache.get(origMat);
    const cloned = origMat.clone();
    cloned.transparent = true;
    cloned.opacity = 0.22;
    cloned.depthWrite = false;
    cloned.needsUpdate = true;
    dimTreeMatCache.set(origMat, cloned);
    return cloned;
  };

  let currentAnalysis = "tour";
  let currentZone = "all";
  let modelReady = false;

  function applyVisualMode(analysisMode, zoneFilter) {
    currentAnalysis = analysisMode;
    currentZone = zoneFilter;
    if (!modelReady) return;

    for (let i = 0; i < classifiedMeshes.length; i++) {
      const item = classifiedMeshes[i];
      const { mesh, zone, role, sub, origMaterial } = item;

      // Reset default tour appearance
      if (analysisMode === "tour") {
        mesh.material = origMaterial;
        mesh.renderOrder = 0;
        continue;
      }

      // 2F Elevated Skybridge X-Ray mode
      if (analysisMode === "skybridge") {
        if (zone === "skybridge") {
          mesh.material = sub === "rail" ? palette.skybridge.rail : palette.skybridge.xray;
          mesh.renderOrder = 6;
        } else if (role === "tree") {
          mesh.material = getDimTreeMat(origMaterial);
          mesh.renderOrder = 1;
        } else if (role === "road") {
          mesh.material = palette.dim.road;
          mesh.renderOrder = 0;
        } else if (role === "ground") {
          mesh.material = zone === "green" ? palette.dim.greenGround : palette.dim.ground;
          mesh.renderOrder = 0;
        } else if (role === "context") {
          mesh.material = palette.dim.context;
          mesh.renderOrder = 0;
        } else if (role === "building" || role === "detail") {
          mesh.material = palette.dim.vellum;
          mesh.renderOrder = 2;
        } else {
          mesh.material = palette.dim.detail;
          mesh.renderOrder = 0;
        }
        continue;
      }

      // Functional Zoning mode (all or single-zone isolation)
      const isAll = zoneFilter === "all";
      const isMatch = isAll || zone === zoneFilter;

      if (role === "tree") {
        mesh.material = isAll || zoneFilter === "green" ? origMaterial : getDimTreeMat(origMaterial);
        mesh.renderOrder = 1;
        continue;
      }

      if (role === "context") {
        mesh.material = palette.dim.context;
        mesh.renderOrder = 0;
        continue;
      }

      if (!isMatch) {
        if (role === "road") mesh.material = palette.dim.road;
        else if (role === "ground") mesh.material = zone === "green" ? palette.dim.greenGround : palette.dim.ground;
        else if (role === "building") mesh.material = palette.dim.building;
        else mesh.material = palette.dim.detail;
        mesh.renderOrder = 0;
        continue;
      }

      // Highlighted zone material
      if (zone === "commercial") {
        mesh.material = role === "ground" ? palette.commercial.ground : role === "detail" ? palette.commercial.detail : palette.commercial.building;
      } else if (zone === "residential") {
        mesh.material = role === "ground" ? palette.residential.ground : role === "detail" ? palette.residential.detail : palette.residential.building;
      } else if (zone === "transit") {
        if (role === "road") mesh.material = palette.transit.road;
        else if (role === "ground") mesh.material = palette.transit.ground;
        else if (sub === "accent") mesh.material = palette.transit.accent;
        else if (role === "detail") mesh.material = palette.transit.detail;
        else mesh.material = palette.transit.building;
      } else if (zone === "culture") {
        mesh.material = role === "ground" ? palette.culture.ground : role === "detail" ? palette.culture.detail : palette.culture.building;
      } else if (zone === "green") {
        if (sub === "path") mesh.material = palette.green.path;
        else if (role === "ground") mesh.material = palette.green.ground;
        else mesh.material = palette.green.building;
      } else if (zone === "skybridge") {
        mesh.material = sub === "rail" ? palette.skybridge.rail : palette.skybridge.solid;
      } else {
        mesh.material = palette.dim.detail;
      }
      mesh.renderOrder = zone === "skybridge" ? 4 : 0;
    }
  }

  function classifyMesh(obj, isTree, isWestGreenGround, isTaiSugarOpenGround) {
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const matName = mat && mat.name ? mat.name : "";
    const nodeName = obj.name || (obj.parent && obj.parent.name) || "";
    const col = mat && mat.color ? mat.color : null;

    if (isTree) return { zone: "green", role: "tree" };
    if (matName === "Mat_Context_OrigWhite") return { zone: "context", role: "context" };
    if (isWestGreenGround) return { zone: "green", role: "ground" };
    if (isTaiSugarOpenGround) return { zone: "neutral", role: "ground" };

    // 2F Skybridge & elevated podium pedestrian network
    const skybridgeMats = new Set([
      "Mat_04_Skybridge_WhiteDeck",
      "Mat_04_Skybridge_Piers",
      "Mat_04_Skybridge_Beam",
      "PBR_DETAIL_04_Skybridge_GlassRail",
      "PBR_DETAIL_04_Wenjiao1_Platform_Rail",
      "Mat_01_East3_Deck_2F (1)",
      "Mat_01_East3_Podium_1F (1)",
      "Mat_02_Stairs_Podium_2F (1)",
      "Mat_02_Stairs_Podium_Base",
      "Mat_02_Stairs_Wenjiao1 (1)",
      "Mat_02_Stairs_Commercial (1)",
    ]);
    if (
      skybridgeMats.has(matName) ||
      /^(Bridge_|GH_|Wenjiao1_Platform|B1_GrandArchCanopy|B1_Pergola|B1_Canopy_)/.test(nodeName)
    ) {
      const isRail = matName.includes("GlassRail") || matName.includes("Platform_Rail");
      return { zone: "skybridge", role: "skybridge", sub: isRail ? "rail" : "deck" };
    }

    // Transit: Station, MRT viaduct/trains, roads
    if (matName === "Mat_Road_WhisperGrey") return { zone: "transit", role: "road" };
    if (
      matName === "Mat_07_MRT_RedLine_Accent" ||
      matName === "Mat_08_Scale_MRT_Train_Accent"
    ) {
      return { zone: "transit", role: "building", sub: "accent" };
    }
    if (
      matName === "Mat_03_Massing_Station_White" ||
      matName === "Mat_07_MRT_RedLine_Viaduct" ||
      matName === "Mat_07_MRT_RedLine_Glass" ||
      matName === "Mat_08_Scale_MRT_Train_Body"
    ) {
      return { zone: "transit", role: "building" };
    }

    // Commercial
    if (
      matName === "Mat_Commercial_OrigWhite" ||
      matName === "Mat_03_Massing_Costco (1)"
    ) {
      return { zone: "commercial", role: "building" };
    }

    // Residential
    if (matName === "Mat_Residential_OrigWhite") {
      return { zone: "residential", role: "building" };
    }

    // Culture / Education (Wenjiao 1)
    if (matName === "Mat_Wenjiao1_OrigWhite") {
      return { zone: "culture", role: "building" };
    }

    // Parks, greenways, podium & roof lawns/shrubs
    if (matName === "Mat_08_Ground_ParkPaths") {
      return { zone: "green", role: "ground", sub: "path" };
    }
    if (
      matName === "Mat_Parks_OrigPastel" ||
      matName === "Mat_05_Landscape_RoofLawn" ||
      matName === "Mat_05_Landscape_PodiumLawn" ||
      matName === "PBR_DETAIL_05_Landscape_PodiumShrub" ||
      matName === "PBR_DETAIL_05_Landscape_RoofShrub"
    ) {
      return { zone: "green", role: "ground" };
    }

    // Architectural details (floor bands, parapets, skylights) mapped by node prefix
    if (
      matName === "Mat_FloorBands_Soft" ||
      matName === "Mat_Parapets_Soft" ||
      matName === "Mat_06_Detail_Skylights"
    ) {
      if (/^(B2N|B2S|B3N|B3S|B4|07_B6|TaiSugar_)/.test(nodeName)) {
        return { zone: "commercial", role: "detail" };
      }
      if (/^Res_/.test(nodeName)) {
        return { zone: "residential", role: "detail" };
      }
      if (/^W[1-4]_/.test(nodeName)) {
        return { zone: "culture", role: "detail" };
      }
      return { zone: "neutral", role: "detail" };
    }

    // Sidewalks around commercial blocks (non-west-greened)
    if (matName === "Mat_08_Ground_Sidewalk_Plinths") {
      if (nodeName.startsWith("Sidewalk_00_Zoning_Commercial_")) {
        return { zone: "commercial", role: "ground" };
      }
      return { zone: "neutral", role: "ground" };
    }

    // Unnamed ground zone parcels matched by GLB linear baseColorFactor
    if (!matName && col) {
      if (rgbNear(col, 0.776, 0.784, 0.8)) return { zone: "commercial", role: "ground" };
      if (rgbNear(col, 0.804, 0.808, 0.816)) return { zone: "residential", role: "ground" };
      if (rgbNear(col, 0.69, 0.729, 0.776)) return { zone: "transit", role: "ground" };
      if (rgbNear(col, 0.722, 0.776, 0.831)) return { zone: "culture", role: "ground" };
      if (rgbNear(col, 0.573, 0.698, 0.533)) return { zone: "green", role: "ground" };
    }

    return { zone: "neutral", role: "detail" };
  }

  // Smooth camera fly-to animation
  let camAnim = null;
  controls.addEventListener("start", () => {
    camAnim = null;
  });

  function flyTo(targetStr, orbitStr, durationMs = 560) {
    const endTarget = targetStr ? parseVec3(targetStr) : defaultTarget.clone();
    const endOrbit = orbitStr ? parseOrbit(orbitStr) : defaultOrbit;
    const endPos = orbitToPosition(endTarget, endOrbit);
    if (durationMs <= 0) {
      camera.position.copy(endPos);
      controls.target.copy(endTarget);
      controls.update();
      camAnim = null;
      return;
    }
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
      const pendingClassify = [];

      root.traverse((obj) => {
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
          pendingClassify.push({ obj, isTree: true, isWestGreenGround: false, isTaiSugarOpenGround: false });
          return;
        }

        if (matName === "Mat_Context_OrigWhite") {
          obj.castShadow = false;
          obj.receiveShadow = false;
          pendingClassify.push({ obj, isTree: false, isWestGreenGround: false, isTaiSugarOpenGround: false });
          return;
        }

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
          pendingClassify.push({ obj, isTree: false, isWestGreenGround: false, isTaiSugarOpenGround: false });
          return;
        }

        if (matName === "Mat_08_Ground_Sidewalk_Plinths") {
          obj.castShadow = false;
          obj.receiveShadow = true;
          const nodeName = obj.name || (obj.parent && obj.parent.name) || "";
          const isWestGreen = /^Sidewalk_00_Zoning_Commercial_0[56789]$/.test(nodeName);
          if (isWestGreen) {
            westCommercialGrounds.push(obj);
          }
          mats.forEach((m) => {
            if (!m) return;
            m.polygonOffset = true;
            m.polygonOffsetFactor = 2;
            m.polygonOffsetUnits = 2;
            m.needsUpdate = true;
          });
          pendingClassify.push({ obj, isTree: false, isWestGreenGround: isWestGreen, isTaiSugarOpenGround: false });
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
            whiteMat.roughness = 0.9;
            whiteMat.metalness = 0.0;
            whiteMat.polygonOffset = true;
            whiteMat.polygonOffsetFactor = 1;
            whiteMat.polygonOffsetUnits = 1;
            whiteMat.needsUpdate = true;
            obj.material = whiteMat;
            pendingClassify.push({ obj, isTree: false, isWestGreenGround: false, isTaiSugarOpenGround: true });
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
          pendingClassify.push({ obj, isTree: false, isWestGreenGround: false, isTaiSugarOpenGround: false });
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
          pendingClassify.push({ obj, isTree: false, isWestGreenGround: false, isTaiSugarOpenGround: false });
          return;
        }

        // Site buildings, decks, skybridges, station, Costco & Wenjiao 1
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
        pendingClassify.push({ obj, isTree: false, isWestGreenGround: false, isTaiSugarOpenGround: false });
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

      // Add collision-free perimeter trees around the two west-of-parkway commercial blocks & Wenjiao 1
      const clonedTrees = [];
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
          [-372, -502], [-348, -508], [-322, -510], [-294, -508], [-266, -502],
          [-365, -472], [-358, -442], [-348, -412], [-338, -382], [-326, -352],
          [-252, -482], [-242, -450], [-234, -416], [-228, -382],
          [-322, -168], [-318, -142], [-314, -114], [-310, -86], [-304, -58],
          [-286, -172], [-260, -174], [-246, -148], [-244, -116], [-242, -84], [-256, -52],
        ];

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
          clonedTrees.push(clone);
          existingTreePts.push({ x, z });
        });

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

          let seed = 20261230;
          const rand = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
          };

          let wenjiaoAdded = 0;
          const targetTrees = 52;
          let attempts = 0;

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

            const template = treeBillboards[(wenjiaoAdded * 11 + 3) % origTreeCount];
            const clone = template.mesh.clone();
            clone.position.set(x, hits[0].point.y, z);
            const s = 0.84 + rand() * 0.38;
            clone.scale.set(s, s, s);
            clone.castShadow = false;
            clone.receiveShadow = false;
            scene.add(clone);
            treeBillboards.push({ mesh: clone, baseYaw: template.baseYaw });
            clonedTrees.push(clone);
            existingTreePts.push({ x, z });
            wenjiaoAdded++;
            return true;
          };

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
        }
      }

      // Finalize classification table after all material overrides & tree clones exist
      const zoneCounts = {};
      pendingClassify.forEach(({ obj, isTree, isWestGreenGround, isTaiSugarOpenGround }) => {
        const cls = classifyMesh(obj, isTree, isWestGreenGround, isTaiSugarOpenGround);
        classifiedMeshes.push({
          mesh: obj,
          zone: cls.zone,
          role: cls.role,
          sub: cls.sub || null,
          origMaterial: obj.material,
        });
        zoneCounts[cls.zone] = (zoneCounts[cls.zone] || 0) + 1;
      });
      clonedTrees.forEach((clone) => {
        classifiedMeshes.push({
          mesh: clone,
          zone: "green",
          role: "tree",
          sub: null,
          origMaterial: clone.material,
        });
        zoneCounts.green = (zoneCounts.green || 0) + 1;
      });

      window.__zoneCounts = zoneCounts;
      window.__modelReady = true;
      modelReady = true;

      // Apply any pending mode requested via UI or URL params
      applyVisualMode(currentAnalysis, currentZone);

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
        progText.textContent = `載入基地三維模型中… ${pct}%`;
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
    resetCamera(instant = false) {
      flyTo(d.model3d.cameraTarget, d.model3d.cameraOrbit, instant ? 0 : 560);
    },
    flyPlan(instant = false) {
      flyTo(PLAN_VIEW.target, PLAN_VIEW.orbit, instant ? 0 : 620);
    },
    flySkybridge(instant = false) {
      flyTo(SKYBRIDGE_VIEW.target, SKYBRIDGE_VIEW.orbit, instant ? 0 : 620);
    },
    flyZone(zoneKey, instant = false) {
      const m = ZONE_META[zoneKey];
      if (!m) return;
      flyTo(m.viewTarget, m.viewOrbit, instant ? 0 : 600);
    },
    setAnalysis(mode, zone = "all") {
      applyVisualMode(mode, zone);
    },
    setPinsVisible(visible) {
      hotspotLayer.classList.toggle("is-hidden", !visible);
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

  const modeTabs = document.querySelectorAll(".hud-tab");
  const zoningDock = $("zoningDock");
  const zoneChips = document.querySelectorAll(".zone-chip");
  const btnViewIso = $("btnViewIso");
  const btnViewPlan = $("btnViewPlan");
  const btnTogglePins = $("btnTogglePins");
  const btnResetCam = $("btnResetCam");
  const hudLegend = $("hudLegend");
  const hudLegendTitle = $("hudLegendTitle");
  const hudLegendDesc = $("hudLegendDesc");
  const hudLegendGrid = $("hudLegendGrid");
  const btnLegendToggle = $("btnLegendToggle");

  let analysisMode = "tour";
  let activeZone = "all";
  let cameraView = "iso"; // "iso" | "plan"
  let pinsVisible = true;

  const updateViewButtons = () => {
    const isPlan = cameraView === "plan";
    btnViewIso.classList.toggle("is-active", !isPlan);
    btnViewIso.setAttribute("aria-pressed", String(!isPlan));
    btnViewPlan.classList.toggle("is-active", isPlan);
    btnViewPlan.setAttribute("aria-pressed", String(isPlan));
  };

  const updatePinButton = () => {
    btnTogglePins.classList.toggle("is-active", pinsVisible);
    btnTogglePins.setAttribute("aria-pressed", String(pinsVisible));
    if (viewerApi) viewerApi.setPinsVisible(pinsVisible);
  };

  const renderLegend = () => {
    if (analysisMode === "tour") {
      hudLegendTitle.textContent = "實景白模導覽";
      hudLegendDesc.textContent =
        "點擊圖上圓形測點可檢視各街廓渲染圖；切換上方「機能分區」或「立體步行」可深入檢視空間結構。";
      hudLegendGrid.hidden = true;
      hudLegendGrid.classList.remove("is-single");
      hudLegendGrid.innerHTML = "";
      return;
    }

    if (analysisMode === "skybridge") {
      hudLegendTitle.textContent = "二層立體步行系統";
      hudLegendDesc.textContent =
        "高亮顯示跨街天橋、東側二層人工地盤、大階梯與站前天棚；其餘量體轉為半透明素白以利辨識人車分流動線。";
      hudLegendGrid.hidden = false;
      hudLegendGrid.classList.add("is-single");
      hudLegendGrid.innerHTML =
        `<div class="legend-item is-active" style="cursor:default"><span class="legend-item-dot" style="--sw:#2B8A8E"></span><span>天橋・二層平台・階梯</span></div>` +
        `<div class="legend-item" style="cursor:default"><span class="legend-item-dot" style="--sw:#E6E5DE"></span><span>退景建築量體</span></div>`;
      return;
    }

    // Zoning mode
    const meta = ZONE_META[activeZone] || ZONE_META.all;
    hudLegendTitle.textContent = meta.title;
    hudLegendDesc.textContent = meta.desc;
    hudLegendGrid.hidden = false;
    hudLegendGrid.classList.remove("is-single");
    hudLegendGrid.innerHTML = "";

    LEGEND_SWATCHES.forEach((sw) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "legend-item" + (activeZone === sw.key ? " is-active" : "");
      btn.innerHTML = `<span class="legend-item-dot" style="--sw:${sw.color}"></span><span>${sw.label}</span>`;
      btn.addEventListener("click", () => {
        if (sw.key === "skybridge") {
          setAnalysis("skybridge");
        } else {
          setZone(activeZone === sw.key ? "all" : sw.key);
        }
      });
      hudLegendGrid.appendChild(btn);
    });
  };

  const setZone = (zoneKey, opts = {}) => {
    activeZone = ZONE_META[zoneKey] ? zoneKey : "all";
    zoneChips.forEach((chip) => {
      chip.classList.toggle("is-active", chip.dataset.zone === activeZone);
    });
    if (viewerApi) {
      viewerApi.setAnalysis("zoning", activeZone);
      if (!opts.skipCamera && cameraView !== "plan") {
        viewerApi.flyZone(activeZone, Boolean(opts.instant));
      }
    }
    renderLegend();
  };

  const setAnalysis = (mode, opts = {}) => {
    analysisMode = mode;
    modeTabs.forEach((t) => {
      const active = t.dataset.analysis === mode;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", String(active));
    });

    zoningDock.hidden = mode !== "zoning";

    if (opts.pins !== undefined) {
      pinsVisible = opts.pins;
    } else {
      pinsVisible = mode === "tour";
    }
    updatePinButton();

    if (mode === "tour") {
      if (viewerApi) {
        viewerApi.setAnalysis("tour", "all");
        if (!opts.skipCamera) {
          if (cameraView === "plan") viewerApi.flyPlan(Boolean(opts.instant));
          else viewerApi.resetCamera(Boolean(opts.instant));
        }
      }
    } else if (mode === "zoning") {
      const targetZone = opts.zone || activeZone || "all";
      setZone(targetZone, opts);
      return;
    } else if (mode === "skybridge") {
      if (viewerApi) {
        viewerApi.setAnalysis("skybridge", "all");
        if (!opts.skipCamera && cameraView !== "plan") {
          viewerApi.flySkybridge(Boolean(opts.instant));
        }
      }
    }
    renderLegend();
  };

  const setCameraView = (view, instant = false) => {
    cameraView = view === "plan" ? "plan" : "iso";
    updateViewButtons();
    if (!viewerApi) return;
    if (cameraView === "plan") {
      viewerApi.flyPlan(instant);
    } else if (analysisMode === "skybridge") {
      viewerApi.flySkybridge(instant);
    } else if (analysisMode === "zoning") {
      viewerApi.flyZone(activeZone, instant);
    } else {
      viewerApi.resetCamera(instant);
    }
  };

  // Mode tabs (3D / 30° Iso)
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
      ? "拖曳旋轉、雙指縮放，點擊圖上標記或切換上方模式探索機能配置"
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

  // Wire HUD controls
  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setAnalysis(tab.dataset.analysis));
  });

  zoneChips.forEach((chip) => {
    chip.addEventListener("click", () => setZone(chip.dataset.zone));
  });

  btnViewIso.addEventListener("click", () => setCameraView("iso"));
  btnViewPlan.addEventListener("click", () => setCameraView("plan"));

  btnTogglePins.addEventListener("click", () => {
    pinsVisible = !pinsVisible;
    updatePinButton();
  });

  btnResetCam.addEventListener("click", () => {
    cameraView = "iso";
    updateViewButtons();
    if (viewerApi) viewerApi.resetCamera();
  });

  btnLegendToggle.addEventListener("click", () => {
    const collapsed = hudLegend.classList.toggle("is-collapsed");
    btnLegendToggle.setAttribute("aria-expanded", String(!collapsed));
    btnLegendToggle.textContent = collapsed ? "展開" : "收合";
  });

  // Configure 30° isometric image view
  isoImage.src = showIsoAnalysis ? d.isometric.analysisImage : d.isometric.baseImage;
  isoCaption.textContent = d.isometric.caption;

  btnIsoLayer.addEventListener("click", () => {
    showIsoAnalysis = !showIsoAnalysis;
    btnIsoLayer.setAttribute("aria-pressed", String(showIsoAnalysis));
    isoImage.src = showIsoAnalysis ? d.isometric.analysisImage : d.isometric.baseImage;
  });

  // Inject circular survey markers & district quick-jump strip
  d.hotspots.forEach((spot) => {
    const pin3d = createHotspotPin(spot);
    pin3d.addEventListener("click", (e) => {
      e.stopPropagation();
      if (viewerApi) viewerApi.focusSpot(spot);
      clearTimeout(openTimer);
      openTimer = setTimeout(() => openGallery(spot), 420);
    });
    if (viewerApi) viewerApi.addHotspot(spot, pin3d);

    const pinIso = createHotspotPin(spot);
    pinIso.style.left = `${spot.isoX}%`;
    pinIso.style.top = `${spot.isoY}%`;
    pinIso.addEventListener("click", () => openGallery(spot));
    isoHotspots.appendChild(pinIso);

    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "district-pill";
    pill.dataset.spotId = spot.id;
    pill.innerHTML =
      `<span class="pill-text">${spot.label}</span>` +
      `<span class="pill-count">${spot.photos.length} 張</span>`;
    pill.addEventListener("click", () => {
      if (!panel3d.hidden && viewerApi) {
        cameraView = "iso";
        updateViewButtons();
        viewerApi.focusSpot(spot);
      }
      openGallery(spot);
    });
    districtStrip.appendChild(pill);
  });

  // Optional URL query params for direct deep-linking & automated QA
  const qMode = urlParams.get("mode");
  const qZone = urlParams.get("zone");
  const qView = urlParams.get("view");
  if (qView === "plan") {
    cameraView = "plan";
    updateViewButtons();
    if (viewerApi) viewerApi.flyPlan(true);
  }
  if (qMode === "zoning" || qMode === "skybridge" || qMode === "tour") {
    setAnalysis(qMode, {
      zone: qZone || "all",
      instant: true,
      skipCamera: qView === "plan",
    });
  } else {
    renderLegend();
  }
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
