import { useEffect, useRef } from "react";

// The portrait as a field of separate square tiles, drawn with WebGL (three.js).
// Tiles sit at different depths, drift apart near the pointer and fly outwards on scroll.

const COLS = 150;
const ROWS = 200;
const CELL = 2 / ROWS; // the portrait is 1.5 x 2 world units
const STAR_COUNT = 900;
const FOV = 30;

// Blue, purple, teal, pink, yellow.
const PALETTE: readonly (readonly [number, number, number])[] = [
  [0.2, 0.36, 1.0],
  [0.56, 0.3, 1.0],
  [0.16, 0.86, 0.8],
  [1.0, 0.36, 0.72],
  [1.0, 0.86, 0.3],
  [0.3, 0.2, 0.9],
];

type TileData = {
  count: number;
  offsets: Float32Array;
  colors: Float32Array;
  tints: Float32Array;
  params: Float32Array;
};

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function buildTiles(pixels: Uint8ClampedArray): TileData {
  const rand = mulberry(574);
  const max = COLS * ROWS + STAR_COUNT;
  const offsets = new Float32Array(max * 3);
  const colors = new Float32Array(max * 3);
  const tints = new Float32Array(max * 3);
  const params = new Float32Array(max * 4);
  let n = 0;

  const push = (
    x: number,
    y: number,
    z: number,
    size: number,
    brightness: number,
    kind: number,
  ) => {
    const base = PALETTE[Math.floor(rand() * PALETTE.length)] ?? [1, 1, 1];
    const tint = PALETTE[Math.floor(rand() * PALETTE.length)] ?? [1, 1, 1];
    // Most tiles are white or grey; the rest carry an iridescent tint.
    const tinted = rand() < 0.3 ? 0.35 + rand() * 0.55 : rand() * 0.08;
    const tintAmount = rand() < 0.28 ? 0.5 + rand() * 0.5 : 0;
    offsets.set([x, y, z], n * 3);
    colors.set(
      [
        (1 + (base[0] - 1) * tinted) * brightness,
        (1 + (base[1] - 1) * tinted) * brightness,
        (1 + (base[2] - 1) * tinted) * brightness,
      ],
      n * 3,
    );
    tints.set([tint[0] * brightness, tint[1] * brightness, tint[2] * brightness], n * 3);
    params.set([size, rand(), kind, tintAmount], n * 4);
    n += 1;
  };

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const i = (row * COLS + col) * 4;
      const alpha = (pixels[i + 3] ?? 0) / 255;
      if (alpha < 0.02) continue;
      const v = row / ROWS;
      // Sparser at the silhouette's edge and where the shoulders fade out.
      const shoulderFade = 1 - 0.55 * smooth(0.8, 1, v);
      if (rand() > Math.pow(alpha, 0.7) * shoulderFade + 0.04) continue;

      const lum = Math.max(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0) / 255;
      const lit = smooth(0.1, 0.97, lum);
      const edge = 1 - alpha;
      const size = (0.2 + 0.74 * Math.pow(lit, 1.25)) * (0.82 + rand() * 0.22) * (1 - edge * 0.3);
      const brightness = (0.24 + 0.87 * Math.pow(lit, 1.9)) * shoulderFade * (0.8 + rand() * 0.3);
      const scatter = edge * edge * 0.09;
      push(
        (col + 0.5) * CELL - 0.75 + (rand() - 0.5) * scatter,
        1 - (row + 0.5) * CELL + (rand() - 0.5) * scatter,
        (lit - 0.35) * 0.2 + (rand() - 0.5) * 0.035,
        Math.min(0.94, size),
        Math.min(1.15, brightness),
        0,
      );
    }
  }

  // Stray squares around the figure and faint dots across the background.
  for (let s = 0; s < STAR_COUNT; s += 1) {
    const near = s < STAR_COUNT * 0.3;
    const x = near ? (rand() - 0.5) * 2.6 : (rand() - 0.5) * 7.5;
    const y = near ? (rand() - 0.5) * 2.6 : -2.2 + rand() * 3.8;
    const z = near ? (rand() - 0.5) * 0.7 : -1.4 + rand() * 1.5;
    push(x, y, z, 0.18 + rand() * (near ? 0.55 : 0.3), 0.25 + rand() * (near ? 0.75 : 0.45), 1);
  }

  return { count: n, offsets, colors, tints, params };
}

const VERTEX = /* glsl */ `
attribute vec3 aOffset;
attribute vec3 aColor;
attribute vec3 aTint;
attribute vec4 aParams;
uniform float uTime;
uniform float uIntro;
uniform float uScroll;
uniform float uCell;
uniform vec3 uPointer;
varying vec3 vColor;
varying vec3 vTint;
varying vec2 vUv;
varying vec3 vInfo;

float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }

void main() {
  float size = aParams.x;
  float seed = aParams.y;
  vec3 p = aOffset;

  p.z += sin(uTime * 0.8 + seed * 40.0) * 0.012 * (0.4 + size);

  vec2 away = p.xy - uPointer.xy;
  float push = smoothstep(0.42, 0.0, length(away)) * uPointer.z;
  p.xy += normalize(away + 0.0001) * push * 0.06 * (0.3 + seed);
  p.z += push * 0.2 * (0.25 + seed);

  vec3 dir = normalize(vec3(p.xy + (vec2(hash(seed), hash(seed + 0.37)) - 0.5) * 1.4, 0.5 + hash(seed + 0.71)));
  float fly = uScroll * uScroll;
  p += dir * fly * (0.6 + seed * 4.5);

  float arrive = clamp(uIntro * 1.7 - seed * 0.7, 0.0, 1.0);
  float settle = 1.0 - pow(1.0 - arrive, 3.0);
  p += dir * (1.0 - settle) * (0.5 + seed * 1.6);

  float s = uCell * size * (1.0 + push * 0.45) * settle;
  vec3 local = position * vec3(s, s, s * 0.9);

  vColor = aColor;
  vTint = aTint;
  vUv = uv;
  vInfo = vec3(abs(normal.z) > 0.5 ? 1.0 : 0.42, aParams.w, (1.0 - smoothstep(0.35, 1.0, uScroll)) * settle);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p + local, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision mediump float;
varying vec3 vColor;
varying vec3 vTint;
varying vec2 vUv;
varying vec3 vInfo;

void main() {
  // Some tiles carry a second colour in part of the square, like a tiny picture.
  float region = step(0.45, vUv.y) * step(vUv.x, 0.8);
  vec3 color = mix(vColor, vTint, vInfo.y * region);
  // Fully faded tiles are dropped so they never hide what lies behind the scene.
  if (vInfo.z < 0.02) discard;
  gl_FragColor = vec4(color * vInfo.x * vInfo.z, 1.0);
}
`;

// A dark copy of the portrait's silhouette just behind the tiles, so whatever is drawn
// behind the scene (the signature lines) never shows through the face.
const SHADE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHADE_FRAGMENT = /* glsl */ `
precision mediump float;
uniform sampler2D uMap;
uniform float uIntro;
uniform float uScroll;
varying vec2 vUv;

void main() {
  float cover = smoothstep(0.08, 0.45, texture2D(uMap, vec2(vUv.x, 1.0 - vUv.y)).a);
  float shown = smoothstep(0.25, 0.9, uIntro) * (1.0 - smoothstep(0.05, 0.4, uScroll));
  gl_FragColor = vec4(0.0, 0.0, 0.0, cover * shown);
}
`;

function loadPixels(src: string): Promise<Uint8ClampedArray> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = COLS;
      canvas.height = ROWS;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        reject(new Error("2D canvas is not available"));
        return;
      }
      context.drawImage(image, 0, 0, COLS, ROWS);
      resolve(context.getImageData(0, 0, COLS, ROWS).data);
    };
    image.onerror = () => reject(new Error("The portrait could not be loaded"));
    image.src = src;
  });
}

// Where the portrait's drawn content starts and ends, as fractions of its height.
const CONTENT_TOP = 0.04;
const CONTENT_BOTTOM = 0.96;

// The lowest point the portrait may reach, as a fraction of the hero's height:
// a clear gap above the nearest visible [data-face-limit] element (the name, or the intro on phones).
function bottomLimit(host: HTMLElement): number {
  const rect = host.getBoundingClientRect();
  if (rect.height === 0) return 1;
  let limit = rect.bottom;
  for (const el of host.parentElement?.querySelectorAll<HTMLElement>("[data-face-limit]") ?? []) {
    if (el.getClientRects().length === 0) continue;
    limit = Math.min(limit, el.getBoundingClientRect().top);
  }
  const gap = Math.max(28, rect.height * 0.045);
  return Math.min(1, Math.max(0.3, (limit - gap - rect.top) / rect.height));
}

// Fits the portrait (1.5 x 2 world units) between the top bar and the bottom limit.
function frame(width: number, height: number, bottom: number): { viewHeight: number; offsetY: number } {
  const aspect = width / Math.max(1, height);
  const top = aspect < 0.8 ? 0.08 : 0.06;
  const available = Math.max(0.2, bottom - top);
  const viewHeight = Math.max((2 * (CONTENT_BOTTOM - CONTENT_TOP)) / available, 1.3 / aspect);
  const portrait = 2 / viewHeight;
  const content = portrait * (CONTENT_BOTTOM - CONTENT_TOP);
  const start = top + (available - content) / 2 - portrait * CONTENT_TOP;
  return { viewHeight, offsetY: viewHeight / 2 - start * viewHeight - 1 };
}

// Without WebGL the same tiles are drawn once, flat.
function drawFlat(canvas: HTMLCanvasElement, host: HTMLElement, tiles: TileData): void {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = host.clientWidth * ratio;
  canvas.height = host.clientHeight * ratio;
  const context = canvas.getContext("2d");
  if (!context) return;
  const { viewHeight, offsetY } = frame(canvas.width, canvas.height, bottomLimit(host));
  const scale = canvas.height / viewHeight;
  for (let i = 0; i < tiles.count; i += 1) {
    const size = (tiles.params[i * 4] ?? 0) * CELL * scale;
    const x = canvas.width / 2 + (tiles.offsets[i * 3] ?? 0) * scale;
    const y = canvas.height / 2 - ((tiles.offsets[i * 3 + 1] ?? 0) + offsetY) * scale;
    const channel = (k: number) => Math.round(Math.min(1, tiles.colors[i * 3 + k] ?? 0) * 255);
    context.fillStyle = `rgb(${channel(0)},${channel(1)},${channel(2)})`;
    context.fillRect(x - size / 2, y - size / 2, size, size);
  }
}

export function TileFace({ src, className = "" }: { src: string; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    let disposed = false;
    let cleanup = () => {};

    const start = async () => {
      const [THREE, pixels] = await Promise.all([import("three"), loadPixels(src)]);
      if (disposed) return;
      const tiles = buildTiles(pixels);

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
      } catch {
        drawFlat(canvas, host, tiles);
        host.dataset["sceneReady"] = "flat";
        return;
      }
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      const box = new THREE.BoxGeometry(1, 1, 1);
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.index = box.index;
      geometry.setAttribute("position", box.getAttribute("position"));
      geometry.setAttribute("normal", box.getAttribute("normal"));
      geometry.setAttribute("uv", box.getAttribute("uv"));
      const instanced = (data: Float32Array, itemSize: number) =>
        new THREE.InstancedBufferAttribute(data.subarray(0, tiles.count * itemSize), itemSize);
      geometry.setAttribute("aOffset", instanced(tiles.offsets, 3));
      geometry.setAttribute("aColor", instanced(tiles.colors, 3));
      geometry.setAttribute("aTint", instanced(tiles.tints, 3));
      geometry.setAttribute("aParams", instanced(tiles.params, 4));
      geometry.instanceCount = tiles.count;

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const uniforms = {
        uTime: { value: 0 },
        uIntro: { value: reducedMotion ? 1 : 0 },
        uScroll: { value: 0 },
        uCell: { value: CELL },
        uPointer: { value: new THREE.Vector3(0, 0, 0) },
      };
      const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;

      const silhouette = new THREE.DataTexture(
        new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength),
        COLS,
        ROWS,
        THREE.RGBAFormat,
      );
      silhouette.magFilter = THREE.LinearFilter;
      silhouette.minFilter = THREE.LinearFilter;
      silhouette.needsUpdate = true;
      const shadeGeometry = new THREE.PlaneGeometry(1.5, 2);
      const shadeMaterial = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: silhouette }, uIntro: uniforms.uIntro, uScroll: uniforms.uScroll },
        vertexShader: SHADE_VERTEX,
        fragmentShader: SHADE_FRAGMENT,
        transparent: true,
        depthWrite: false,
      });
      const shade = new THREE.Mesh(shadeGeometry, shadeMaterial);
      shade.position.z = -0.14;

      const group = new THREE.Group();
      group.add(shade);
      group.add(mesh);
      const scene = new THREE.Scene();
      scene.add(group);
      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 40);

      let viewHeight = 1.85;
      let distance = 1;
      const resize = () => {
        const width = host.clientWidth;
        const height = host.clientHeight;
        if (width === 0 || height === 0) return;
        renderer.setSize(width, height, false);
        const bottom = bottomLimit(host);
        const layout = frame(width, height, bottom);
        host.dataset["faceBottom"] = String(Math.round(bottom * height));
        viewHeight = layout.viewHeight;
        distance = viewHeight / 2 / Math.tan((FOV * Math.PI) / 360);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        group.position.y = layout.offsetY;
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(host);
      for (const el of host.parentElement?.querySelectorAll("[data-face-limit]") ?? []) observer.observe(el);

      // Pointer position as -1..1 across the hero; strength fades when it leaves.
      const pointer = { x: 0, y: 0, active: 0 };
      const eased = { x: 0, y: 0, strength: 0, scroll: 0 };
      const onMove = (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        const rect = host.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
        pointer.active = Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1 ? 1 : 0;
      };
      const onLeave = () => {
        pointer.active = 0;
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);

      const startedAt = performance.now();
      let raf = 0;
      let visible = true;
      const visibility = new IntersectionObserver((entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      });
      visibility.observe(host);

      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        if (!visible) return;
        const time = (now - startedAt) / 1000;
        const scroll = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.6)));
        eased.x += (pointer.x - eased.x) * 0.06;
        eased.y += (pointer.y - eased.y) * 0.06;
        eased.strength += (pointer.active - eased.strength) * 0.08;
        eased.scroll += (scroll - eased.scroll) * 0.12;

        uniforms.uTime.value = reducedMotion ? 0 : time;
        if (!reducedMotion) uniforms.uIntro.value = Math.min(1, time / 2.4);
        uniforms.uScroll.value = eased.scroll;
        uniforms.uPointer.value.set(
          (eased.x * viewHeight * camera.aspect) / 2,
          (eased.y * viewHeight) / 2 - group.position.y,
          reducedMotion ? 0 : eased.strength,
        );
        group.rotation.y = eased.x * 0.24;
        group.rotation.x = -eased.y * 0.12;
        camera.position.set(eased.x * 0.05, eased.y * 0.03, distance - eased.scroll * 0.7);
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
        if (!host.dataset["sceneReady"]) host.dataset["sceneReady"] = "webgl";
      };
      raf = requestAnimationFrame(tick);

      cleanup = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        visibility.disconnect();
        window.removeEventListener("pointermove", onMove);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        geometry.dispose();
        box.dispose();
        material.dispose();
        shadeGeometry.dispose();
        shadeMaterial.dispose();
        silhouette.dispose();
        renderer.dispose();
      };
      if (disposed) cleanup();
    };

    start().catch((error: unknown) => console.error("Tile portrait failed to start", error));

    return () => {
      disposed = true;
      cleanup();
    };
  }, [src]);

  return (
    <div ref={hostRef} className={className} aria-hidden="true">
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  );
}
