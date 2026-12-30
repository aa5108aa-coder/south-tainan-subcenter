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
    desc: "依基地三維量體與地盤劃分六大空間機能。點選色塊或直接點擊 3D 建物檢視機能，亦可切換「平面」檢視配置。",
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
  { key: "commercial", label: "商業消費", color: "#CFA097" },
  { key: "residential", label: "住宅生活", color: "#CFC2A3" },
  { key: "transit", label: "雙鐵交通", color: "#8EAEC2" },
  { key: "culture", label: "文教公設", color: "#ABA2BF" },
  { key: "green", label: "公園綠網", color: "#96B78D" },
  { key: "skybridge", label: "立體步行", color: "#7BC0D1" },
];

const PLAN_VIEW = {
  target: "-25m 10m -135m",
  orbit: "0deg 4deg 2340m",
};

const SKYBRIDGE_VIEW = {
  target: "-20m 96m -135m",
  orbit: "-44deg 64deg 1860m",
};

const SKYBRIDGE_ASSEMBLED_VIEW = {
  target: "-25m 14m -135m",
  orbit: "-46deg 46deg 1120m",
};

const TIER2_LIFT = 78;
const TIER3_LIFT = 196;

const EXPLODE_ANCHORS = [
  [-155, -20],   // Station Portal
  [-105, -135],  // B3 East Podium
  [-105, -250],  // B2 East Podium
  [-185, 95],    // Curved South Bridge
  [145, -185],   // Wenjiao 1 Platform
  [-275, -110],  // B1 Canopy
  [-320, -390],  // Datum corner NW
  [250, -390],   // Datum corner NE
  [250, 145],    // Datum corner SE
  [-320, 145],   // Datum corner SW
];

const DATUM_MIN_X = -320;
const DATUM_MAX_X = 250;
const DATUM_MIN_Z = -390;
const DATUM_MAX_Z = 145;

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
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const preferMobileVideo =
    window.matchMedia("(max-width: 767px)").matches ||
    Boolean(conn && (conn.saveData || /2g|3g/.test(conn.effectiveType || "")));
  const introSrc = preferMobileVideo && v.mobileSrc ? v.mobileSrc : v.src;
  const loopSrc = preferMobileVideo && v.mobileLoopSrc ? v.mobileLoopSrc : (v.loopSrc || v.src);
  window.__videoQuality = preferMobileVideo ? "720p-mobile" : "1080p-desktop";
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

const ZONE_LABELS = {
  commercial: { label: "商業消費", color: "#CFA097" },
  residential: { label: "住宅生活", color: "#CFC2A3" },
  transit: { label: "雙鐵交通", color: "#8EAEC2" },
  culture: { label: "文教公設", color: "#ABA2BF" },
  green: { label: "公園綠網", color: "#96B78D" },
  skybridge: { label: "立體步行", color: "#7BC0D1" },
};

function getSemanticNodeName(obj) {
  const selfName = obj && obj.name ? obj.name : "";
  const parentName = obj && obj.parent && obj.parent.name ? obj.parent.name : "";
  if (
    parentName &&
    !/^(Scene|RootNode|node_)/i.test(parentName) &&
    (!selfName || /^(mesh|node|primitive)/i.test(selfName) || /^.+\_\d+$/.test(selfName) || selfName.startsWith(parentName))
  ) {
    return parentName;
  }
  return selfName || parentName;
}

function describePick(obj, cls) {
  if (!cls || !ZONE_LABELS[cls.zone]) return null;
  const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  const matName = mat && mat.name ? mat.name : "";
  const nodeName = getSemanticNodeName(obj);
  const zl = ZONE_LABELS[cls.zone];
  const tierLabel = cls.tier === 3 ? "L3｜二層立體步行網" : cls.tier === 2 ? "L2｜基地建築量體" : "L1｜地面綠網與路網";
  let partName = zl.label;

  if (cls.zone === "commercial") {
    if (/^B3[NS]_/.test(nodeName)) partName = "B3 商務複合街廓";
    else if (/^B2[NS]_/.test(nodeName)) partName = "B2 商業中庭街廓";
    else if (/^B4_/.test(nodeName)) partName = "B4 商業生活街廓";
    else if (/^07_B6/.test(nodeName)) partName = "B6 南側商業街廓";
    else if (matName === "Mat_03_Massing_Costco (1)") partName = "大型商業賣場";
    else if (/^TaiSugar_/.test(nodeName)) partName = "台糖歷史建築街區";
    else if (matName === "Mat_01_East3_Podium_1F (1)") partName = "商業裙樓基座（1F）";
    else partName = "商業消費街廓";
  } else if (cls.zone === "residential") {
    partName = "鄰里住宅街廓";
  } else if (cls.zone === "transit") {
    if (/^05_B5/.test(nodeName) || matName === "Mat_03_Massing_Station_White") partName = "臺鐵南臺南站折板站體";
    else if (/^MRT_/.test(nodeName) || matName.startsWith("Mat_07_MRT_") || matName.startsWith("Mat_08_Scale_MRT_")) partName = "捷運紅線高架與轉乘站體";
    else if (matName === "Mat_Road_WhisperGrey") partName = "地面車行路網";
    else partName = "雙鐵轉乘專用區";
  } else if (cls.zone === "culture") {
    if (/^W1_/.test(nodeName)) partName = "文教一｜綜合圖書館";
    else if (/^W2_/.test(nodeName)) partName = "文教一｜藝文展演館";
    else if (/^W3_/.test(nodeName)) partName = "文教一｜公園公共涼亭";
    else if (/^W4_/.test(nodeName)) partName = "文教一｜運動休閒場館";
    else partName = "文教一公共場域";
  } else if (cls.zone === "skybridge") {
    if (/^(Bridge_|GH_)/.test(nodeName)) partName = "跨街人行天橋";
    else if (matName === "Mat_01_East3_Deck_2F (1)") partName = "東側二層人工地盤";
    else if (/^(Wenjiao1_Platform|Wenjiao1_Rail)/.test(nodeName)) partName = "文教一二層景觀平台";
    else if (/^(B1_GrandArchCanopy|B1_Pergola|B1_Canopy_)/.test(nodeName)) partName = "B1 站前弧形大天棚";
    else if (matName.startsWith("Mat_02_Stairs_")) partName = "立體串聯大階梯";
    else partName = "二層立體步行系統";
  } else if (cls.zone === "green") {
    if (nodeName.startsWith("Wenjiao1_CampusLawn")) partName = "文教一校園大草坪";
    else if (matName === "Mat_05_Landscape_RoofLawn") partName = "建築屋頂綠化花園";
    else if (matName === "Mat_05_Landscape_PodiumLawn") partName = "二層平台立體花園";
    else if (matName === "Mat_08_Ground_ParkPaths") partName = "公園與綠園道步道";
    else partName = "鐵道綠園道與公園";
  }

  return {
    zone: cls.zone,
    zoneLabel: zl.label,
    color: zl.color,
    partName,
    tier: cls.tier || 1,
    tierLabel,
  };
}

function initThreeViewer(d, onFallbackIso, pickCallbacks = {}) {
  const container = $("sasakiViewer");
  const canvas = $("threeCanvas");
  const hotspotLayer = $("threeHotspots");
  const explodeLabelsLayer = $("explodeLabels");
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
  const pickableMeshes = [];
  const projVec = new THREE.Vector3();
  const raycasterPick = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let activePick = null;
  let pointerDownInfo = null;
  let lastHoverCheck = 0;

  // Two-tier soft Sasaki watercolor / chalk palette (all-zones wash & gentle single-zone focus)
  const palette = {
    all: {
      commercial: {
        building: makePaletteMaterial(0xeed8d3, { roughness: 0.86 }),
        detail: makePaletteMaterial(0xdfc4be, { roughness: 0.88 }),
        ground: makePaletteMaterial(0xf4e5e1, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      },
      residential: {
        building: makePaletteMaterial(0xefe8d7, { roughness: 0.86 }),
        detail: makePaletteMaterial(0xdfd6c0, { roughness: 0.88 }),
        ground: makePaletteMaterial(0xf5f1e6, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      },
      transit: {
        building: makePaletteMaterial(0xcddde8, { roughness: 0.82 }),
        accent: makePaletteMaterial(0xc9827e, { roughness: 0.78 }),
        detail: makePaletteMaterial(0xb8cddc, { roughness: 0.86 }),
        ground: makePaletteMaterial(0xe1ebf2, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
        road: makePaletteMaterial(0xe3e8ec, { roughness: 0.95, polygonOffset: true, offsetFactor: 4, offsetUnits: 4 }),
      },
      culture: {
        building: makePaletteMaterial(0xdfdaeb, { roughness: 0.86 }),
        detail: makePaletteMaterial(0xccc5dc, { roughness: 0.88 }),
        ground: makePaletteMaterial(0xece9f4, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      },
      green: {
        building: makePaletteMaterial(0xb4ce9f, { roughness: 0.88 }),
        ground: makePaletteMaterial(0xc6dbbc, { roughness: 0.94, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
        path: makePaletteMaterial(0xede8db, { roughness: 0.94, polygonOffset: true, offsetFactor: -3, offsetUnits: -3 }),
      },
      skybridge: {
        solid: makePaletteMaterial(0x93cfde, { roughness: 0.7 }),
        rail: makePaletteMaterial(0xb5dfea, { roughness: 0.45, transparent: true, opacity: 0.82 }),
      },
    },
    focus: {
      commercial: {
        building: makePaletteMaterial(0xe1bcb4, { roughness: 0.82 }),
        detail: makePaletteMaterial(0xcfa39a, { roughness: 0.85 }),
        ground: makePaletteMaterial(0xf0dcd7, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      },
      residential: {
        building: makePaletteMaterial(0xe3d5b5, { roughness: 0.82 }),
        detail: makePaletteMaterial(0xd0c09b, { roughness: 0.85 }),
        ground: makePaletteMaterial(0xf1eadb, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      },
      transit: {
        building: makePaletteMaterial(0xa8c6d9, { roughness: 0.78 }),
        accent: makePaletteMaterial(0xc2726d, { roughness: 0.72 }),
        detail: makePaletteMaterial(0x8fb1c7, { roughness: 0.82 }),
        ground: makePaletteMaterial(0xd6e5ef, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
        road: makePaletteMaterial(0xcfdce4, { roughness: 0.95, polygonOffset: true, offsetFactor: 4, offsetUnits: 4 }),
      },
      culture: {
        building: makePaletteMaterial(0xc5bcdb, { roughness: 0.82 }),
        detail: makePaletteMaterial(0xafa4c9, { roughness: 0.85 }),
        ground: makePaletteMaterial(0xe5e0f0, { roughness: 0.94, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      },
      green: {
        building: makePaletteMaterial(0x9bbf8d, { roughness: 0.86 }),
        ground: makePaletteMaterial(0xb5d1a8, { roughness: 0.94, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
        path: makePaletteMaterial(0xeae4d4, { roughness: 0.94, polygonOffset: true, offsetFactor: -3, offsetUnits: -3 }),
      },
    },
    explode: {
      deck: makePaletteMaterial(0x7ec6d8, { roughness: 0.62, emissive: 0x245561, emissiveIntensity: 0.12 }),
      beamPier: makePaletteMaterial(0xd6e5ec, { roughness: 0.76 }),
      rail: makePaletteMaterial(0xa7dce9, { roughness: 0.4, transparent: true, opacity: 0.78 }),
      podiumGreen: makePaletteMaterial(0xa8cc9b, { roughness: 0.88, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
      tier2Clay: makePaletteMaterial(0xf5f4f0, { roughness: 0.88 }),
      tier2Band: makePaletteMaterial(0xe4e5e7, { roughness: 0.9 }),
      tier2RoofGreen: makePaletteMaterial(0xc9dbbe, { roughness: 0.9, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
      tier1Ground: makePaletteMaterial(0xefeee9, { roughness: 0.96, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      tier1Green: makePaletteMaterial(0xcfe0c6, { roughness: 0.95, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
      tier1Road: makePaletteMaterial(0xe3e7eb, { roughness: 0.96, polygonOffset: true, offsetFactor: 4, offsetUnits: 4 }),
      tier1Context: makePaletteMaterial(0xf4f4f1, { roughness: 0.96 }),
    },
    dim: {
      building: makePaletteMaterial(0xf5f4f1, { roughness: 0.94 }),
      vellum: makePaletteMaterial(0xefece7, { roughness: 0.95, transparent: true, opacity: 0.34, depthWrite: true }),
      context: makePaletteMaterial(0xf6f6f4, { roughness: 0.96 }),
      ground: makePaletteMaterial(0xf2f1ec, { roughness: 0.96, polygonOffset: true, offsetFactor: 1, offsetUnits: 1, doubleSide: true }),
      greenGround: makePaletteMaterial(0xe6eae3, { roughness: 0.96, polygonOffset: true, offsetFactor: -1, offsetUnits: -1, doubleSide: true }),
      road: makePaletteMaterial(0xe7ebee, { roughness: 0.96, polygonOffset: true, offsetFactor: 4, offsetUnits: 4 }),
      detail: makePaletteMaterial(0xedece7, { roughness: 0.94 }),
    },
  };

  // Cloned translucent materials for 2D collage trees so alpha cutout textures stay crisp
  const dimTreeMatCache = new Map();
  const getDimTreeMat = (origMat, opacity = 0.24) => {
    if (!origMat) return origMat;
    const key = `${origMat.uuid}_${opacity}`;
    if (dimTreeMatCache.has(key)) return dimTreeMatCache.get(key);
    const cloned = origMat.clone();
    cloned.transparent = true;
    cloned.opacity = opacity;
    cloned.depthWrite = false;
    cloned.needsUpdate = true;
    dimTreeMatCache.set(key, cloned);
    return cloned;
  };

  // Exploded axonometric guides (vertical alignment drop lines & datum frames)
  const explodeGuidesGroup = new THREE.Group();
  explodeGuidesGroup.visible = false;
  const dropLinePositions = new Float32Array(EXPLODE_ANCHORS.length * 2 * 3);
  const dropLineGeom = new THREE.BufferGeometry();
  dropLineGeom.setAttribute("position", new THREE.BufferAttribute(dropLinePositions, 3));
  const dropLineMat = new THREE.LineBasicMaterial({
    color: 0x4c7e8d,
    transparent: true,
    opacity: 0.52,
  });
  const dropLines = new THREE.LineSegments(dropLineGeom, dropLineMat);
  explodeGuidesGroup.add(dropLines);

  const makeDatumLoop = () => {
    const pts = [
      new THREE.Vector3(DATUM_MIN_X, 0, DATUM_MIN_Z),
      new THREE.Vector3(DATUM_MAX_X, 0, DATUM_MIN_Z),
      new THREE.Vector3(DATUM_MAX_X, 0, DATUM_MAX_Z),
      new THREE.Vector3(DATUM_MIN_X, 0, DATUM_MAX_Z),
    ];
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({
      color: 0x6b8794,
      transparent: true,
      opacity: 0.38,
    });
    return { loop: new THREE.LineLoop(g, m), mat: m };
  };
  const datumTier2 = makeDatumLoop();
  const datumTier3 = makeDatumLoop();
  explodeGuidesGroup.add(datumTier2.loop);
  explodeGuidesGroup.add(datumTier3.loop);
  scene.add(explodeGuidesGroup);

  // Projected 3-tier architectural labels
  const explodeTierLabelDefs = [
    { key: "l3", text: "L3｜二層立體步行網", color: "#7BC0D1", pos: new THREE.Vector3(285, 12, -120) },
    { key: "l2", text: "L2｜基地建築量體", color: "#C8C6BE", pos: new THREE.Vector3(285, 0, -120) },
    { key: "l1", text: "L1｜地面綠網與路網", color: "#96B78D", pos: new THREE.Vector3(285, 4, -120) },
  ];
  const explodeTierLabelEls = explodeTierLabelDefs.map((def) => {
    const el = document.createElement("div");
    el.className = "explode-tier-label";
    el.style.setProperty("--tier-color", def.color);
    el.textContent = def.text;
    el.style.opacity = "0";
    el.style.display = "none";
    if (explodeLabelsLayer) explodeLabelsLayer.appendChild(el);
    return { def, el };
  });

  let currentAnalysis = "tour";
  let currentZone = "all";
  let modelReady = false;
  let explodeCurrent = 0;
  let explodeTarget = 0;
  let wasExplodedMaterialState = false;

  function applyVisualMode(analysisMode, zoneFilter) {
    currentAnalysis = analysisMode;
    currentZone = zoneFilter;
    if (!modelReady) return;

    const isExplodedView = explodeTarget > 0.15;
    wasExplodedMaterialState = isExplodedView;

    for (let i = 0; i < classifiedMeshes.length; i++) {
      const item = classifiedMeshes[i];
      const { mesh, zone, role, sub, tier, origMaterial } = item;

      if (analysisMode === "tour") {
        mesh.material = origMaterial;
        mesh.renderOrder = 0;
        continue;
      }

      // 2F Skybridge Mode (supports both assembled X-Ray and 3-tier exploded diagram)
      if (analysisMode === "skybridge") {
        if (tier === 3) {
          if (role === "tree") {
            mesh.material = origMaterial;
            mesh.renderOrder = 7;
          } else {
            if (sub === "rail") mesh.material = palette.explode.rail;
            else if (sub === "struct") mesh.material = palette.explode.beamPier;
            else if (sub === "podiumGreen") mesh.material = palette.explode.podiumGreen;
            else mesh.material = palette.explode.deck;
            mesh.renderOrder = 6;
          }
        } else if (tier === 2) {
          if (role === "tree") {
            mesh.material = getDimTreeMat(origMaterial, isExplodedView ? 0.68 : 0.24);
            mesh.renderOrder = 3;
          } else if (!isExplodedView) {
            mesh.material = palette.dim.vellum;
            mesh.renderOrder = 2;
          } else if (sub === "roofGreen") {
            mesh.material = palette.explode.tier2RoofGreen;
            mesh.renderOrder = 2;
          } else if (role === "detail") {
            mesh.material = palette.explode.tier2Band;
            mesh.renderOrder = 2;
          } else {
            mesh.material = palette.explode.tier2Clay;
            mesh.renderOrder = 2;
          }
        } else {
          // Tier 1 anchored at ground level
          if (role === "tree") {
            mesh.material = getDimTreeMat(origMaterial, isExplodedView ? 0.55 : 0.24);
            mesh.renderOrder = 1;
          } else if (role === "road") {
            mesh.material = palette.explode.tier1Road;
            mesh.renderOrder = 0;
          } else if (role === "ground") {
            mesh.material = zone === "green" ? palette.explode.tier1Green : palette.explode.tier1Ground;
            mesh.renderOrder = 0;
          } else if (role === "context") {
            mesh.material = palette.explode.tier1Context;
            mesh.renderOrder = 0;
          } else {
            mesh.material = palette.dim.detail;
            mesh.renderOrder = 0;
          }
        }
        continue;
      }

      // Functional Zoning Mode (soft Sasaki palette)
      const isAll = zoneFilter === "all";
      const isMatch = isAll || zone === zoneFilter;
      const tone = isAll ? palette.all : palette.focus;

      if (role === "tree") {
        mesh.material = isAll || zoneFilter === "green" ? origMaterial : getDimTreeMat(origMaterial, 0.24);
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

      if (zone === "commercial") {
        mesh.material = role === "ground" ? tone.commercial.ground : role === "detail" ? tone.commercial.detail : tone.commercial.building;
      } else if (zone === "residential") {
        mesh.material = role === "ground" ? tone.residential.ground : role === "detail" ? tone.residential.detail : tone.residential.building;
      } else if (zone === "transit") {
        if (role === "road") mesh.material = tone.transit.road;
        else if (role === "ground") mesh.material = tone.transit.ground;
        else if (sub === "accent") mesh.material = tone.transit.accent;
        else if (role === "detail") mesh.material = tone.transit.detail;
        else mesh.material = tone.transit.building;
      } else if (zone === "culture") {
        mesh.material = role === "ground" ? tone.culture.ground : role === "detail" ? tone.culture.detail : tone.culture.building;
      } else if (zone === "green") {
        if (sub === "path") mesh.material = tone.green.path;
        else if (role === "ground") mesh.material = tone.green.ground;
        else mesh.material = tone.green.building;
      } else if (zone === "skybridge") {
        mesh.material = sub === "rail" ? palette.all.skybridge.rail : palette.all.skybridge.solid;
      } else {
        mesh.material = palette.dim.detail;
      }
      mesh.renderOrder = zone === "skybridge" ? 4 : 0;
    }
  }

  function updateExplodeGeometry() {
    const e = explodeCurrent;
    for (let i = 0; i < classifiedMeshes.length; i++) {
      const item = classifiedMeshes[i];
      if (item.liftY !== 0) {
        item.mesh.position.y = item.baseY + item.liftY * e;
      }
    }

    const showGuides = currentAnalysis === "skybridge" && e > 0.02;
    explodeGuidesGroup.visible = showGuides;
    if (showGuides) {
      const topY = 12 + TIER3_LIFT * e;
      const midY = TIER2_LIFT * e;
      const posArr = dropLineGeom.attributes.position.array;
      for (let i = 0; i < EXPLODE_ANCHORS.length; i++) {
        const [ax, az] = EXPLODE_ANCHORS[i];
        const idx = i * 6;
        posArr[idx] = ax;
        posArr[idx + 1] = 0;
        posArr[idx + 2] = az;
        posArr[idx + 3] = ax;
        posArr[idx + 4] = topY;
        posArr[idx + 5] = az;
      }
      dropLineGeom.attributes.position.needsUpdate = true;
      dropLineMat.opacity = Math.min(0.52, e * 0.52);
      datumTier2.loop.position.y = midY;
      datumTier2.mat.opacity = Math.min(0.38, e * 0.38);
      datumTier3.loop.position.y = topY;
      datumTier3.mat.opacity = Math.min(0.42, e * 0.42);
    }

    if (currentAnalysis === "skybridge" && (e > 0.15) !== wasExplodedMaterialState) {
      applyVisualMode(currentAnalysis, currentZone);
    }
  }

  function classifyMesh(obj, isTree, isWestGreenGround, isTaiSugarOpenGround) {
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const matName = mat && mat.name ? mat.name : "";
    const nodeName = getSemanticNodeName(obj);
    const col = mat && mat.color ? mat.color : null;

    if (isTree) return { zone: "green", role: "tree", tier: 1 };
    if (matName === "Mat_Context_OrigWhite") return { zone: "context", role: "context", tier: 1 };
    if (isWestGreenGround) return { zone: "green", role: "ground", tier: 1 };
    if (isTaiSugarOpenGround) return { zone: "neutral", role: "ground", tier: 1 };

    // Podium-level landscape sits ON TOP of the 2F deck -> lifts cleanly with Tier 3!
    if (
      matName === "Mat_05_Landscape_PodiumLawn" ||
      matName === "PBR_DETAIL_05_Landscape_PodiumShrub" ||
      matName === "PBR_DETAIL_05_Landscape_PodiumCurb"
    ) {
      return { zone: "green", role: "ground", sub: "podiumGreen", tier: 3 };
    }

    // 1F East podium base stays with Tier 2 building massing so 2F deck peels cleanly off the top
    if (matName === "Mat_01_East3_Podium_1F (1)") {
      return { zone: "commercial", role: "building", tier: 2 };
    }

    // 2F Skybridge & elevated pedestrian network -> Tier 3
    const skybridgeMats = new Set([
      "Mat_04_Skybridge_WhiteDeck",
      "Mat_04_Skybridge_Piers",
      "Mat_04_Skybridge_Beam",
      "PBR_DETAIL_04_Skybridge_GlassRail",
      "PBR_DETAIL_04_Wenjiao1_Platform_Rail",
      "Mat_01_East3_Deck_2F (1)",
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
      const isStruct = matName === "Mat_04_Skybridge_Piers" || matName === "Mat_04_Skybridge_Beam";
      return { zone: "skybridge", role: "skybridge", sub: isRail ? "rail" : isStruct ? "struct" : "deck", tier: 3 };
    }

    // Transit: Station, MRT viaduct/trains (Tier 2), roads (Tier 1)
    if (matName === "Mat_Road_WhisperGrey") return { zone: "transit", role: "road", tier: 1 };
    if (
      matName === "Mat_07_MRT_RedLine_Accent" ||
      matName === "Mat_08_Scale_MRT_Train_Accent"
    ) {
      return { zone: "transit", role: "building", sub: "accent", tier: 2 };
    }
    if (
      matName === "Mat_03_Massing_Station_White" ||
      matName === "Mat_07_MRT_RedLine_Viaduct" ||
      matName === "Mat_07_MRT_RedLine_Glass" ||
      matName === "Mat_08_Scale_MRT_Train_Body"
    ) {
      return { zone: "transit", role: "building", tier: 2 };
    }

    // Commercial (Tier 2)
    if (
      matName === "Mat_Commercial_OrigWhite" ||
      matName === "Mat_03_Massing_Costco (1)"
    ) {
      return { zone: "commercial", role: "building", tier: 2 };
    }

    // Residential (Tier 2)
    if (matName === "Mat_Residential_OrigWhite") {
      return { zone: "residential", role: "building", tier: 2 };
    }

    // Culture / Education (Wenjiao 1, Tier 2)
    if (matName === "Mat_Wenjiao1_OrigWhite") {
      return { zone: "culture", role: "building", tier: 2 };
    }

    // Roof lawns & shrubs sit on buildings -> Tier 2
    if (
      matName === "Mat_05_Landscape_RoofLawn" ||
      matName === "PBR_DETAIL_05_Landscape_RoofShrub" ||
      matName === "PBR_DETAIL_05_Landscape_RoofCurb"
    ) {
      return { zone: "green", role: "building", sub: "roofGreen", tier: 2 };
    }

    // Ground parks & paths -> Tier 1
    if (matName === "Mat_08_Ground_ParkPaths") {
      return { zone: "green", role: "ground", sub: "path", tier: 1 };
    }
    if (matName === "Mat_Parks_OrigPastel") {
      return { zone: "green", role: "ground", tier: 1 };
    }

    // Scale people: 2F deck pedestrians lift with Tier 3, ground people stay on Tier 1
    if (matName === "Mat_08_Scale_People") {
      obj.geometry.computeBoundingBox();
      const minY = obj.geometry.boundingBox ? obj.geometry.boundingBox.min.y : 0;
      return { zone: "neutral", role: "detail", tier: minY > 8.0 ? 3 : 1 };
    }

    // Architectural details (floor bands, parapets, skylights) -> Tier 2
    if (
      matName === "Mat_FloorBands_Soft" ||
      matName === "Mat_Parapets_Soft" ||
      matName === "Mat_06_Detail_Skylights"
    ) {
      if (/^(B2N|B2S|B3N|B3S|B4|07_B6|TaiSugar_)/.test(nodeName)) {
        return { zone: "commercial", role: "detail", tier: 2 };
      }
      if (/^Res_/.test(nodeName)) {
        return { zone: "residential", role: "detail", tier: 2 };
      }
      if (/^W[1-4]_/.test(nodeName)) {
        return { zone: "culture", role: "detail", tier: 2 };
      }
      return { zone: "neutral", role: "detail", tier: 2 };
    }

    // Sidewalks around commercial blocks (non-west-greened) -> Tier 1
    if (matName === "Mat_08_Ground_Sidewalk_Plinths") {
      if (nodeName.startsWith("Sidewalk_00_Zoning_Commercial_")) {
        return { zone: "commercial", role: "ground", tier: 1 };
      }
      return { zone: "neutral", role: "ground", tier: 1 };
    }

    // Unnamed ground zone parcels matched by GLB linear baseColorFactor -> Tier 1
    if (!matName && col) {
      if (rgbNear(col, 0.776, 0.784, 0.8)) return { zone: "commercial", role: "ground", tier: 1 };
      if (rgbNear(col, 0.804, 0.808, 0.816)) return { zone: "residential", role: "ground", tier: 1 };
      if (rgbNear(col, 0.69, 0.729, 0.776)) return { zone: "transit", role: "ground", tier: 1 };
      if (rgbNear(col, 0.722, 0.776, 0.831)) return { zone: "culture", role: "ground", tier: 1 };
      if (rgbNear(col, 0.573, 0.698, 0.533)) return { zone: "green", role: "ground", tier: 1 };
    }

    return { zone: "neutral", role: "detail", tier: 1 };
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
      const roofLawnMeshes = [];
      const podiumLawnMeshes = [];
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
          const isWenjiaoLawn =
            (obj.name && obj.name.startsWith("Wenjiao1_CampusLawn")) ||
            (obj.parent && obj.parent.name && obj.parent.name.startsWith("Wenjiao1_CampusLawn"));
          if (isWenjiaoLawn) {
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
        if (matName === "Mat_05_Landscape_RoofLawn") roofLawnMeshes.push(obj);
        if (matName === "Mat_05_Landscape_PodiumLawn") podiumLawnMeshes.push(obj);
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
          clonedTrees.push({ mesh: clone, tier: 1 });
          existingTreePts.push({ x, z });
        });

        const getTemplateHalfWidth = (mesh) => {
          if (!mesh.geometry) return 8.0;
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          const bb = mesh.geometry.boundingBox;
          if (!bb) return 8.0;
          return 0.5 * Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
        };

        const origTreeCountGlobal = treeBillboards.length;

        if (wenjiaoLawnMeshes.length > 0) {
          const lawnBox = new THREE.Box3();
          wenjiaoLawnMeshes.forEach((lm) => {
            lawnBox.expandByObject(lm);
            const lmMats = Array.isArray(lm.material) ? lm.material : [lm.material];
            lmMats.forEach((m) => {
              if (m) m.side = THREE.DoubleSide;
            });
          });

          const wenjiaoObstacles2D = [];
          westCommercialMeshes.forEach((m) => {
            tmpBox.setFromObject(m);
            if (tmpBox.max.y <= 0.5) return;
            const overlapsXZ =
              tmpBox.max.x >= lawnBox.min.x - 20 &&
              tmpBox.min.x <= lawnBox.max.x + 20 &&
              tmpBox.max.z >= lawnBox.min.z - 20 &&
              tmpBox.min.z <= lawnBox.max.z + 20;
            if (overlapsXZ) {
              wenjiaoObstacles2D.push({
                minX: tmpBox.min.x,
                maxX: tmpBox.max.x,
                minZ: tmpBox.min.z,
                maxZ: tmpBox.max.z,
              });
            }
          });

          const raycaster = new THREE.Raycaster();
          const rayOrigin = new THREE.Vector3();
          const rayDir = new THREE.Vector3(0, -1, 0);
          const origTreeCount = origTreeCountGlobal;

          let seed = 20261230;
          const rand = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
          };

          let wenjiaoAdded = 0;

          const tryPlaceWenjiaoTree = (x, z, minSpacing) => {
            if (x < lawnBox.min.x + 6 || x > lawnBox.max.x - 6) return false;
            if (z < lawnBox.min.z + 6 || z > lawnBox.max.z - 6) return false;

            const template = treeBillboards[(wenjiaoAdded * 11 + 3) % origTreeCount];
            const halfW = getTemplateHalfWidth(template.mesh);
            let s = 0.68 + rand() * 0.34;
            if (halfW * s > 9.0) s = 9.0 / halfW;
            const clearPad = Math.max(9.0, halfW * s + 3.5);

            const blocked = wenjiaoObstacles2D.some(
              (b) =>
                x >= b.minX - clearPad &&
                x <= b.maxX + clearPad &&
                z >= b.minZ - clearPad &&
                z <= b.maxZ + clearPad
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

            const clone = template.mesh.clone();
            clone.position.set(x, Math.max(0.14, hits[0].point.y), z);
            clone.scale.set(s, s, s);
            clone.castShadow = false;
            clone.receiveShadow = false;
            scene.add(clone);
            treeBillboards.push({ mesh: clone, baseYaw: template.baseYaw });
            clonedTrees.push({ mesh: clone, tier: 1 });
            existingTreePts.push({ x, z });
            wenjiaoAdded++;
            return true;
          };

          // Pass 1: Light single staggered perimeter park edge around Wenjiao 1
          for (let z = -224; z <= -32; z += 26) {
            tryPlaceWenjiaoTree(34 + rand() * 14, z + (rand() - 0.5) * 6, 18);
          }
          for (let x = 236; x <= 492; x += 26) {
            tryPlaceWenjiaoTree(x + (rand() - 0.5) * 6, -264 + rand() * 16, 18);
          }
          for (let z = -254; z <= -98; z += 26) {
            tryPlaceWenjiaoTree(482 + rand() * 20, z + (rand() - 0.5) * 6, 18);
          }
          for (let x = 240; x <= 434; x += 26) {
            tryPlaceWenjiaoTree(x + (rand() - 0.5) * 6, 70 + rand() * 18, 18);
          }

          // Pass 2: Breathable organic campus groves (balanced ~85 trees total)
          const targetTrees = 85;
          let attempts = 0;
          while (wenjiaoAdded < targetTrees && attempts < 2400) {
            attempts++;
            const cx = lawnBox.min.x + 10 + rand() * (lawnBox.max.x - lawnBox.min.x - 20);
            const cz = lawnBox.min.z + 10 + rand() * (lawnBox.max.z - lawnBox.min.z - 20);
            if (!tryPlaceWenjiaoTree(cx, cz, 20)) continue;
            const clusterSize = 1 + Math.floor(rand() * 3);
            for (let k = 0; k < clusterSize && wenjiaoAdded < targetTrees; k++) {
              const ang = rand() * Math.PI * 2;
              const dist = 13.5 + rand() * 14;
              tryPlaceWenjiaoTree(cx + Math.cos(ang) * dist, cz + Math.sin(ang) * dist, 13.5);
            }
          }
          window.__wenjiaoObstacleCount = wenjiaoObstacles2D.length;
          window.__wenjiaoTreesAdded = wenjiaoAdded;
        }

        // Populate delicate small plantings on rooftop lawns (L2) and 2F podium lawns (L3)
        let roofTreesAdded = 0;
        const populateElevatedLawn = (lawnMeshes, tier, seedOffset) => {
          if (!lawnMeshes.length) return;
          const raycaster = new THREE.Raycaster();
          const rayOrigin = new THREE.Vector3();
          const rayDir = new THREE.Vector3(0, -1, 0);

          let seed = 20261230 + seedOffset * 997;
          const rand = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
          };

          // Deduplicate coplanar top/bottom primitives, keeping only the highest top face
          const deduped = [];
          lawnMeshes.forEach((lm) => {
            const lmMats = Array.isArray(lm.material) ? lm.material : [lm.material];
            lmMats.forEach((m) => {
              if (m) m.side = THREE.DoubleSide;
            });
            const lbb = new THREE.Box3().setFromObject(lm);
            const dx = lbb.max.x - lbb.min.x;
            const dz = lbb.max.z - lbb.min.z;
            if (dx <= 3.5 || dz <= 3.5) return;
            const matchIdx = deduped.findIndex(
              (d) =>
                Math.abs(d.box.min.x - lbb.min.x) < 1.2 &&
                Math.abs(d.box.max.x - lbb.max.x) < 1.2 &&
                Math.abs(d.box.min.z - lbb.min.z) < 1.2 &&
                Math.abs(d.box.max.z - lbb.max.z) < 1.2
            );
            if (matchIdx >= 0) {
              if (lbb.max.y > deduped[matchIdx].box.max.y) {
                deduped[matchIdx] = { mesh: lm, box: lbb };
              }
            } else {
              deduped.push({ mesh: lm, box: lbb });
            }
          });

          deduped.forEach(({ mesh: lm, box: lbb }, lawnIdx) => {
            const topY = lbb.max.y;
            const upperObstacles2D = [];
            westCommercialMeshes.forEach((m) => {
              if (m === lm) return;
              tmpBox.setFromObject(m);
              if (tmpBox.max.y <= topY + 1.5) return;
              const overlapsXZ =
                tmpBox.max.x >= lbb.min.x - 8 &&
                tmpBox.min.x <= lbb.max.x + 8 &&
                tmpBox.max.z >= lbb.min.z - 8 &&
                tmpBox.min.z <= lbb.max.z + 8;
              if (overlapsXZ) {
                upperObstacles2D.push({
                  minX: tmpBox.min.x,
                  maxX: tmpBox.max.x,
                  minZ: tmpBox.min.z,
                  maxZ: tmpBox.max.z,
                });
              }
            });

            const area = (lbb.max.x - lbb.min.x) * (lbb.max.z - lbb.min.z);
            const targetCount = Math.max(2, Math.min(8, Math.round(area / 120)));
            const placedOnLawn = [];
            let placed = 0;

            for (let att = 0; att < targetCount * 28 && placed < targetCount; att++) {
              const x = lbb.min.x + 1.8 + rand() * Math.max(0.1, lbb.max.x - lbb.min.x - 3.6);
              const z = lbb.min.z + 1.8 + rand() * Math.max(0.1, lbb.max.z - lbb.min.z - 3.6);

              if (placedOnLawn.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 6.5 * 6.5)) continue;

              const template = treeBillboards[(lawnIdx * 5 + placed * 13 + seedOffset) % origTreeCountGlobal];
              const halfW = getTemplateHalfWidth(template.mesh);
              const desiredHalfW = 2.0 + rand() * 1.1;
              const s = Math.max(0.22, Math.min(0.45, desiredHalfW / halfW));
              const clearPad = Math.max(3.2, halfW * s + 1.4);

              const blocked = upperObstacles2D.some(
                (b) =>
                  x >= b.minX - clearPad &&
                  x <= b.maxX + clearPad &&
                  z >= b.minZ - clearPad &&
                  z <= b.maxZ + clearPad
              );
              if (blocked) continue;

              rayOrigin.set(x, topY + 6, z);
              raycaster.set(rayOrigin, rayDir);
              const hits = raycaster.intersectObjects([lm], false);
              if (!hits.length || Math.abs(hits[0].point.y - topY) > 0.8) continue;

              // Inset probe check so angled lawns never spawn plants outside polygon edges
              let inside = true;
              const probes = [
                [x + 1.4, z],
                [x - 1.4, z],
                [x, z + 1.4],
                [x, z - 1.4],
              ];
              let hitCount = 0;
              for (const [px, pz] of probes) {
                rayOrigin.set(px, topY + 6, pz);
                raycaster.set(rayOrigin, rayDir);
                if (raycaster.intersectObjects([lm], false).length) hitCount++;
              }
              if (hitCount < 2) inside = false;
              if (!inside) continue;

              const clone = template.mesh.clone();
              clone.position.set(x, hits[0].point.y, z);
              clone.scale.set(s, s, s);
              clone.castShadow = false;
              clone.receiveShadow = false;
              scene.add(clone);
              treeBillboards.push({ mesh: clone, baseYaw: template.baseYaw });
              clonedTrees.push({ mesh: clone, tier });
              placedOnLawn.push({ x, z });
              placed++;
              roofTreesAdded++;
            }
          });
        };

        populateElevatedLawn(roofLawnMeshes, 2, 101);
        populateElevatedLawn(podiumLawnMeshes, 3, 202);
        window.__roofTreesAdded = roofTreesAdded;
      }

      // Finalize classification table after all material overrides & tree clones exist
      const zoneCounts = {};
      pendingClassify.forEach(({ obj, isTree, isWestGreenGround, isTaiSugarOpenGround }) => {
        const cls = classifyMesh(obj, isTree, isWestGreenGround, isTaiSugarOpenGround);
        const tier = cls.tier || 1;
        const liftY = tier === 3 ? TIER3_LIFT : tier === 2 ? TIER2_LIFT : 0;
        const pickMeta = cls.role !== "context" && cls.role !== "tree" ? describePick(obj, cls) : null;
        if (pickMeta) {
          obj.userData._pickMeta = pickMeta;
          pickableMeshes.push(obj);
        }
        classifiedMeshes.push({
          mesh: obj,
          zone: cls.zone,
          role: cls.role,
          sub: cls.sub || null,
          tier,
          baseY: obj.position.y,
          liftY,
          origMaterial: obj.material,
        });
        zoneCounts[cls.zone] = (zoneCounts[cls.zone] || 0) + 1;
      });
      clonedTrees.forEach(({ mesh: clone, tier }) => {
        const liftY = tier === 3 ? TIER3_LIFT : tier === 2 ? TIER2_LIFT : 0;
        classifiedMeshes.push({
          mesh: clone,
          zone: "green",
          role: "tree",
          sub: tier === 3 ? "podiumTree" : tier === 2 ? "roofTree" : null,
          tier,
          baseY: clone.position.y,
          liftY,
          origMaterial: clone.material,
        });
        zoneCounts.green = (zoneCounts.green || 0) + 1;
      });

      window.__zoneCounts = zoneCounts;
      window.__modelReady = true;
      modelReady = true;

      // Wire clean click-vs-drag raycasting onto site meshes
      const updatePointerNdc = (e) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        return true;
      };

      const findPickedHit = (e) => {
        if (!modelReady || !pickableMeshes.length || !updatePointerNdc(e)) return null;
        raycasterPick.setFromCamera(pointerNdc, camera);
        const hits = raycasterPick.intersectObjects(pickableMeshes, false);
        for (let i = 0; i < hits.length; i++) {
          const hit = hits[i];
          if (hit.object.visible && hit.object.userData && hit.object.userData._pickMeta) {
            return hit;
          }
        }
        return null;
      };

      canvas.addEventListener("pointerdown", (e) => {
        pointerDownInfo = { x: e.clientX, y: e.clientY, time: performance.now(), button: e.button };
      });

      canvas.addEventListener("pointerup", (e) => {
        if (!pointerDownInfo) return;
        const dx = e.clientX - pointerDownInfo.x;
        const dy = e.clientY - pointerDownInfo.y;
        const dt = performance.now() - pointerDownInfo.time;
        const btn = pointerDownInfo.button;
        pointerDownInfo = null;
        if (btn !== 0 || Math.hypot(dx, dy) >= 6 || dt >= 450) return;

        const hit = findPickedHit(e);
        if (!hit) {
          activePick = null;
          if (pickCallbacks.onPickEmpty) pickCallbacks.onPickEmpty();
          return;
        }
        const meta = hit.object.userData._pickMeta;
        const tierLift = meta.tier === 3 ? TIER3_LIFT : meta.tier === 2 ? TIER2_LIFT : 0;
        activePick = {
          meta,
          basePoint: new THREE.Vector3(hit.point.x, hit.point.y - tierLift * explodeCurrent, hit.point.z),
          tierLift,
        };
        if (pickCallbacks.onPickMesh) pickCallbacks.onPickMesh(meta, hit.point.clone());
      });

      canvas.addEventListener("pointermove", (e) => {
        if (pointerDownInfo) return;
        const now = performance.now();
        if (now - lastHoverCheck < 90) return;
        lastHoverCheck = now;
        const hit = findPickedHit(e);
        canvas.style.cursor = hit ? "pointer" : "grab";
      });

      // Apply any pending mode & explosion state requested via UI or URL params
      updateExplodeGeometry();
      applyVisualMode(currentAnalysis, currentZone);
      if (pickCallbacks.onReady) pickCallbacks.onReady();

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

    if (Math.abs(explodeTarget - explodeCurrent) > 0.002) {
      explodeCurrent += (explodeTarget - explodeCurrent) * 0.14;
      if (Math.abs(explodeTarget - explodeCurrent) <= 0.002) {
        explodeCurrent = explodeTarget;
      }
      if (modelReady) updateExplodeGeometry();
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

    // Project 3-tier exploded diagram labels
    if (w > 0 && h > 0 && explodeTierLabelEls.length) {
      const showTierLabels = modelReady && currentAnalysis === "skybridge" && explodeCurrent > 0.25;
      const tierAlpha = showTierLabels ? Math.min(1, (explodeCurrent - 0.25) / 0.35) : 0;
      const yOffsets = [12 + TIER3_LIFT * explodeCurrent, TIER2_LIFT * explodeCurrent + 16, 4];
      for (let i = 0; i < explodeTierLabelEls.length; i++) {
        const { def, el } = explodeTierLabelEls[i];
        if (!showTierLabels) {
          el.style.display = "none";
          continue;
        }
        projVec.set(def.pos.x, yOffsets[i], def.pos.z).project(camera);
        if (projVec.z < -1 || projVec.z > 1) {
          el.style.display = "none";
          continue;
        }
        const lx = Math.min(w - 148, Math.max(12, (projVec.x * 0.5 + 0.5) * w));
        const ly = Math.min(h - 68, Math.max(58, (-projVec.y * 0.5 + 0.5) * h));
        el.style.display = "inline-flex";
        el.style.opacity = tierAlpha.toFixed(2);
        el.style.left = `${lx.toFixed(1)}px`;
        el.style.top = `${ly.toFixed(1)}px`;
      }
    }

    // Project active 3D building inspection tooltip
    if (w > 0 && h > 0 && activePick && pickCallbacks.tooltipEl && !pickCallbacks.tooltipEl.hidden) {
      projVec.set(
        activePick.basePoint.x,
        activePick.basePoint.y + activePick.tierLift * explodeCurrent + 4,
        activePick.basePoint.z
      ).project(camera);
      if (projVec.z < -1 || projVec.z > 1) {
        pickCallbacks.tooltipEl.style.opacity = "0";
      } else {
        const px = Math.min(w - 134, Math.max(134, (projVec.x * 0.5 + 0.5) * w));
        const py = Math.min(h - 72, Math.max(118, (-projVec.y * 0.5 + 0.5) * h));
        pickCallbacks.tooltipEl.style.opacity = "1";
        pickCallbacks.tooltipEl.style.left = `${px.toFixed(1)}px`;
        pickCallbacks.tooltipEl.style.top = `${py.toFixed(1)}px`;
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
    flySkybridge(instant = false, exploded = true) {
      const v = exploded ? SKYBRIDGE_VIEW : SKYBRIDGE_ASSEMBLED_VIEW;
      flyTo(v.target, v.orbit, instant ? 0 : 620);
    },
    flyZone(zoneKey, instant = false) {
      const m = ZONE_META[zoneKey];
      if (!m) return;
      flyTo(m.viewTarget, m.viewOrbit, instant ? 0 : 600);
    },
    setExplode(ratio, instant = false) {
      explodeTarget = Math.max(0, Math.min(1, ratio));
      if (instant) {
        explodeCurrent = explodeTarget;
        if (modelReady) updateExplodeGeometry();
      }
      if (modelReady) applyVisualMode(currentAnalysis, currentZone);
    },
    setAnalysis(mode, zone = "all") {
      applyVisualMode(mode, zone);
    },
    clearPick() {
      activePick = null;
    },
    inspectSample(key) {
      const targetMesh = pickableMeshes.find((m) => {
        const nm = getSemanticNodeName(m);
        const pm = m.userData._pickMeta;
        if (!pm) return false;
        if (key === "station") return /^05_B5/.test(nm) || pm.partName === "臺鐵南臺南站折板站體";
        if (key === "b3") return /^B3[NS]_/.test(nm) || pm.partName === "B3 商務複合街廓";
        if (key === "w1") return /^W1_/.test(nm) || pm.partName === "文教一｜綜合圖書館";
        return false;
      });
      if (!targetMesh) return;
      const bb = new THREE.Box3().setFromObject(targetMesh);
      const center = bb.getCenter(new THREE.Vector3());
      center.y = bb.max.y;
      const meta = targetMesh.userData._pickMeta;
      const tierLift = meta.tier === 3 ? TIER3_LIFT : meta.tier === 2 ? TIER2_LIFT : 0;
      activePick = {
        meta,
        basePoint: new THREE.Vector3(center.x, center.y - tierLift * explodeCurrent, center.z),
        tierLift,
      };
      if (pickCallbacks.onPickMesh) pickCallbacks.onPickMesh(meta, center);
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
  const explodeDock = $("explodeDock");
  const btnExplodeCollapse = $("btnExplodeCollapse");
  const btnExplodeExpand = $("btnExplodeExpand");
  const explodeSlider = $("explodeSlider");
  const explodePct = $("explodePct");
  const btnViewIso = $("btnViewIso");
  const btnViewPlan = $("btnViewPlan");
  const btnTogglePins = $("btnTogglePins");
  const btnResetCam = $("btnResetCam");
  const hudLegend = $("hudLegend");
  const hudLegendTitle = $("hudLegendTitle");
  const hudLegendDesc = $("hudLegendDesc");
  const hudLegendGrid = $("hudLegendGrid");
  const btnLegendToggle = $("btnLegendToggle");
  const pickTooltip = $("pickTooltip");

  const hidePickTooltip = () => {
    if (pickTooltip) pickTooltip.hidden = true;
    if (viewerApi && viewerApi.clearPick) viewerApi.clearPick();
  };

  const showPickTooltip = (meta) => {
    if (!pickTooltip || !meta) return;
    const isSky = meta.zone === "skybridge";
    const badgeLabel = analysisMode === "skybridge" ? meta.tierLabel : meta.zoneLabel;
    const badgeColor =
      analysisMode === "skybridge"
        ? meta.tier === 3 ? "#7BC0D1" : meta.tier === 2 ? "#C8C6BE" : "#96B78D"
        : meta.color;

    let actionHtml = "";
    if (analysisMode === "tour") {
      actionHtml = `<button class="pick-action" type="button" id="pickActionBtn">${isSky ? "檢視爆炸圖" : "檢視此分區"}</button>`;
    } else if (analysisMode === "zoning" && isSky) {
      actionHtml = `<button class="pick-action" type="button" id="pickActionBtn">切換爆炸圖</button>`;
    }

    pickTooltip.innerHTML =
      `<div class="pick-head">` +
        `<span class="pick-badge"><span class="pick-swatch" style="--sw:${badgeColor}"></span><span>${badgeLabel}</span></span>` +
        `<button class="pick-close" type="button" id="pickCloseBtn" aria-label="關閉建築說明">×</button>` +
      `</div>` +
      `<p class="pick-title">${meta.partName}</p>` +
      actionHtml;
    pickTooltip.hidden = false;

    const closeBtn = $("pickCloseBtn");
    if (closeBtn) closeBtn.addEventListener("click", (e) => { e.stopPropagation(); hidePickTooltip(); });
    const actBtn = $("pickActionBtn");
    if (actBtn) {
      actBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        hidePickTooltip();
        if (isSky) setAnalysis("skybridge");
        else setAnalysis("zoning", { zone: meta.zone });
      });
    }
  };

  let analysisMode = "tour";
  let activeZone = "all";
  let cameraView = "iso"; // "iso" | "plan"
  let pinsVisible = true;
  let explodeRatio = 1;

  const syncExplodeUI = (ratio) => {
    explodeRatio = Math.max(0, Math.min(1, ratio));
    const pct = Math.round(explodeRatio * 100);
    if (explodeSlider) explodeSlider.value = String(pct);
    if (explodePct) explodePct.textContent = `${pct}%`;
    if (btnExplodeCollapse) btnExplodeCollapse.classList.toggle("is-active", pct <= 10);
    if (btnExplodeExpand) btnExplodeExpand.classList.toggle("is-active", pct >= 90);
  };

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
      hudLegendTitle.textContent = "二層立體步行爆炸圖";
      hudLegendDesc.textContent =
        "將基地拆解為「地面綠網、建築量體、二層步行網」三層結構，拖曳底部滑桿檢視垂直對應。";
      hudLegendGrid.hidden = false;
      hudLegendGrid.classList.add("is-single");
      hudLegendGrid.innerHTML =
        `<div class="legend-item is-active" style="cursor:default"><span class="legend-item-dot" style="--sw:#7BC0D1"></span><span>L3｜天橋・二層平台・階梯</span></div>` +
        `<div class="legend-item" style="cursor:default"><span class="legend-item-dot" style="--sw:#EAE9E4"></span><span>L2｜退景基地建築量體</span></div>` +
        `<div class="legend-item" style="cursor:default"><span class="legend-item-dot" style="--sw:#96B78D"></span><span>L1｜地面綠網與路網</span></div>`;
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
    hidePickTooltip();
    analysisMode = mode;
    modeTabs.forEach((t) => {
      const active = t.dataset.analysis === mode;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", String(active));
    });

    zoningDock.hidden = mode !== "zoning";
    explodeDock.hidden = mode !== "skybridge";

    if (opts.pins !== undefined) {
      pinsVisible = opts.pins;
    } else {
      pinsVisible = mode === "tour";
    }
    updatePinButton();

    if (mode === "tour") {
      if (viewerApi) {
        viewerApi.setExplode(0, Boolean(opts.instant));
        viewerApi.setAnalysis("tour", "all");
        if (!opts.skipCamera) {
          if (cameraView === "plan") viewerApi.flyPlan(Boolean(opts.instant));
          else viewerApi.resetCamera(Boolean(opts.instant));
        }
      }
    } else if (mode === "zoning") {
      if (viewerApi) viewerApi.setExplode(0, Boolean(opts.instant));
      const targetZone = opts.zone || activeZone || "all";
      setZone(targetZone, opts);
      return;
    } else if (mode === "skybridge") {
      const targetExplode = opts.explode !== undefined ? opts.explode : 1;
      syncExplodeUI(targetExplode);
      if (viewerApi) {
        viewerApi.setExplode(targetExplode, Boolean(opts.instant));
        viewerApi.setAnalysis("skybridge", "all");
        if (!opts.skipCamera && cameraView !== "plan") {
          viewerApi.flySkybridge(Boolean(opts.instant), targetExplode > 0.15);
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
      viewerApi.flySkybridge(instant, explodeRatio > 0.15);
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
    } else {
      hidePickTooltip();
    }
  };

  tab3d.addEventListener("click", () => switchMode("3d"));
  tabIso.addEventListener("click", () => switchMode("iso"));

  const qInspect = urlParams.get("inspect");
  viewerApi = initThreeViewer(
    d,
    () => {
      switchMode("iso");
      $("explorerHint").textContent = "3D 模型載入異常，已自動切換為 30° 等角構想圖模式";
    },
    {
      tooltipEl: pickTooltip,
      onPickMesh(meta) {
        if (analysisMode === "zoning" && ZONE_META[meta.zone]) {
          setZone(meta.zone, { skipCamera: true });
        }
        showPickTooltip(meta);
      },
      onPickEmpty() {
        hidePickTooltip();
        if (analysisMode === "zoning" && activeZone !== "all") {
          setZone("all", { skipCamera: true });
        }
      },
      onReady() {
        if (qInspect && viewerApi && viewerApi.inspectSample) {
          viewerApi.inspectSample(qInspect);
        }
      },
    }
  );

  // Wire HUD controls
  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setAnalysis(tab.dataset.analysis));
  });

  zoneChips.forEach((chip) => {
    chip.addEventListener("click", () => setZone(chip.dataset.zone));
  });

  btnExplodeCollapse.addEventListener("click", () => {
    syncExplodeUI(0);
    if (viewerApi) {
      viewerApi.setExplode(0);
      if (cameraView !== "plan") viewerApi.flySkybridge(false, false);
    }
  });

  btnExplodeExpand.addEventListener("click", () => {
    syncExplodeUI(1);
    if (viewerApi) {
      viewerApi.setExplode(1);
      if (cameraView !== "plan") viewerApi.flySkybridge(false, true);
    }
  });

  explodeSlider.addEventListener("input", () => {
    const r = Math.max(0, Math.min(1, Number(explodeSlider.value) / 100));
    syncExplodeUI(r);
    if (viewerApi) viewerApi.setExplode(r, true);
  });

  btnViewIso.addEventListener("click", () => setCameraView("iso"));
  btnViewPlan.addEventListener("click", () => setCameraView("plan"));

  btnTogglePins.addEventListener("click", () => {
    pinsVisible = !pinsVisible;
    updatePinButton();
  });

  btnResetCam.addEventListener("click", () => {
    hidePickTooltip();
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
  const qExplode = urlParams.get("explode");
  if (qView === "plan") {
    cameraView = "plan";
    updateViewButtons();
    if (viewerApi) viewerApi.flyPlan(true);
  }
  if (qMode === "zoning" || qMode === "skybridge" || qMode === "tour") {
    setAnalysis(qMode, {
      zone: qZone || "all",
      explode: qExplode !== null ? Math.max(0, Math.min(1, parseFloat(qExplode))) : 1,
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
