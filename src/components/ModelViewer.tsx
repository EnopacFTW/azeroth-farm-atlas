// 3D creature models read from the user's local WoW client (Rust: wowclient::model) rendered with three.js:
// an interactive viewer (drag to rotate, wheel to zoom) and small cached portraits for maps and tables.
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as THREE from 'three';
import { Box, RotateCcw } from 'lucide-react';
import { api, errorText, isDesktop, type CreatureModel } from '@/services/tauri';
import { tr } from '@/i18n';
import { cx, Spinner } from './ui';

function b64ToBuffer(s: string): ArrayBuffer {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

const texCache = new Map<string, THREE.Texture>();
const texReady = new Map<string, Promise<void>>();
function texture(url: string): THREE.Texture {
  let t = texCache.get(url);
  if (!t) {
    let done!: () => void;
    texReady.set(url, new Promise<void>((r) => { done = r; }));
    t = new THREE.TextureLoader().load(url, () => done(), undefined, () => done());
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(url, t);
  }
  return t;
}

/** three.js group of a creature model, centered on the ground at the origin, ~2 units tall. */
export function buildCreature(m: CreatureModel): { group: THREE.Group; height: number; radius: number } {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b64ToBuffer(m.positions)), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b64ToBuffer(m.normals)), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b64ToBuffer(m.uvs)), 2));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(b64ToBuffer(m.indices)), 1));
  const materials: THREE.Material[] = [];
  m.groups.forEach((g, i) => {
    geo.addGroup(g.start, g.count, i);
    const map = g.tex >= 0 && m.textures[g.tex] ? texture(m.textures[g.tex]) : null;
    const mat = new THREE.MeshLambertMaterial({ map, color: map ? 0xffffff : 0x9a8f7a, side: g.twoSided || g.blend >= 1 ? THREE.DoubleSide : THREE.FrontSide });
    if (g.blend === 1) mat.alphaTest = 0.5;
    else if (g.blend === 2) { mat.transparent = true; mat.depthWrite = false; }
    else if (g.blend >= 3) { mat.transparent = true; mat.depthWrite = false; mat.blending = THREE.AdditiveBlending; }
    materials.push(mat);
  });
  const mesh = new THREE.Mesh(geo, materials);
  const [x0, y0, z0, x1, y1, z1] = m.bounds;
  const h = Math.max(0.01, y1 - y0);
  const s = 2 / Math.max(h, (x1 - x0) * 0.7, (z1 - z0) * 0.7);
  mesh.scale.setScalar(s);
  mesh.position.set(-((x0 + x1) / 2) * s, -y0 * s, -((z0 + z1) / 2) * s);
  const group = new THREE.Group();
  group.add(mesh);
  return { group, height: h * s, radius: Math.hypot(x1 - x0, z1 - z0) * s * 0.5 };
}

export const useCreatureModel = (displayId: number | null | undefined) =>
  useQuery({
    queryKey: ['creatureModel', displayId],
    queryFn: () => api.creatureModel(displayId!),
    enabled: displayId != null && isDesktop,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
  });

function lights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x2a2f3a, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9ec5ff, 0.6);
  rim.position.set(-4, 2, -3);
  scene.add(rim);
}

/** Interactive viewer for one creature; several display IDs = selectable variants. */
export function ModelViewer({ displayIds, label, className, autoRotate = true }: { displayIds: number[]; label?: string; className?: string; autoRotate?: boolean }) {
  const [variant, setVariant] = useState(0);
  const id = displayIds[Math.min(variant, displayIds.length - 1)];
  const q = useCreatureModel(id);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef({ yaw: 0.7, pitch: 0.18, dist: 4.2, spin: autoRotate });

  useEffect(() => {
    const el = host.current;
    if (!el || !q.data) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    lights(scene);
    const { group, height } = buildCreature(q.data);
    scene.add(group);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 100);
    const v = view.current;
    let raf = 0;
    let last = performance.now();
    const size = () => {
      const w = el.clientWidth || 300, h = el.clientHeight || 300;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const frame = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      if (v.spin) v.yaw += dt * 0.45;
      const target = new THREE.Vector3(0, height * 0.48, 0);
      camera.position.set(target.x + Math.sin(v.yaw) * Math.cos(v.pitch) * v.dist, target.y + Math.sin(v.pitch) * v.dist, target.z + Math.cos(v.yaw) * Math.cos(v.pitch) * v.dist);
      camera.lookAt(target);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    size();
    raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(size);
    ro.observe(el);
    let drag: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; v.spin = false; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      v.yaw -= (e.clientX - drag.x) * 0.01;
      v.pitch = Math.max(-0.4, Math.min(1.2, v.pitch + (e.clientY - drag.y) * 0.008));
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = () => { drag = null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); v.dist = Math.max(1.6, Math.min(12, v.dist * (e.deltaY > 0 ? 1.1 : 0.9))); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('wheel', wheel);
      renderer.dispose();
      renderer.forceContextLoss();
      el.removeChild(renderer.domElement);
    };
  }, [q.data]);

  return (
    <div className={cx('relative overflow-hidden rounded-lg border border-line bg-[radial-gradient(ellipse_at_50%_35%,#2a3242_0%,#141921_70%)]', className)}>
      <div ref={host} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      {q.isLoading && <div className="absolute inset-0 grid place-items-center"><Spinner /></div>}
      {q.error && (
        <div className="absolute inset-0 grid place-items-center p-3 text-center text-[11.5px] text-faint">
          <div><Box className="mx-auto mb-1 size-6 opacity-50" />{errorText(q.error)}</div>
        </div>
      )}
      {!isDesktop && <div className="absolute inset-0 grid place-items-center text-[11.5px] text-faint">{tr('3D-Modelle nur in der Desktop-App', '3D models only in the desktop app')}</div>}
      {label && <div className="pointer-events-none absolute left-2 top-1.5 text-[12px] font-semibold text-ink drop-shadow">{label}</div>}
      <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
        {displayIds.length > 1 && displayIds.map((d, i) => (
          <button key={d} type="button" onClick={() => setVariant(i)} title={`Display ${d}`}
            className={cx('h-5 min-w-5 rounded border px-1 text-[10.5px] cursor-pointer', i === variant ? 'border-gold/70 bg-gold/20 text-gold-2' : 'border-line bg-panel-2/80 text-muted hover:text-ink')}>{i + 1}</button>
        ))}
        <button type="button" onClick={() => { view.current = { yaw: 0.7, pitch: 0.18, dist: 4.2, spin: true }; }} title={tr('Ansicht zurücksetzen', 'Reset view')}
          className="rounded border border-line bg-panel-2/80 p-0.5 text-muted hover:text-ink cursor-pointer"><RotateCcw className="size-3.5" /></button>
      </div>
      {q.data && <div className="pointer-events-none absolute bottom-1.5 left-2 text-[10px] text-faint">Display {id}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- portraits (one shared offscreen renderer)
let shared: { renderer: THREE.WebGLRenderer; size: number } | null = null;
const portraitCache = new Map<number, string>();
const failed = new Set<number>();
const jobs = new Map<number, Promise<void>>();
let queue: Promise<unknown> = Promise.resolve();

/** One render job per display, run one after another; every caller waits for its own display only. */
function portraitJob(id: number): Promise<void> {
  let job = jobs.get(id);
  if (!job) {
    job = queue.then(async () => {
      try {
        portraitCache.set(id, await renderPortrait(await api.creatureModel(id)));
      } catch {
        failed.add(id);
      }
    });
    queue = job;
    jobs.set(id, job);
  }
  return job;
}

/** Resolves once every texture of the model has loaded (or failed) – portraits are a single frame. */
function texturesLoaded(m: CreatureModel): Promise<unknown> {
  return Promise.all(m.textures.map((u) => { texture(u); return texReady.get(u); }));
}

async function renderPortrait(m: CreatureModel, size = 160): Promise<string> {
  await texturesLoaded(m);
  if (!shared) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    shared = { renderer, size };
  }
  const { renderer } = shared;
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  lights(scene);
  const { group, height, radius } = buildCreature(m);
  group.rotation.y = 0.55;
  scene.add(group);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const dist = Math.max(height, radius * 2) * 1.85 + 0.6;
  camera.position.set(Math.sin(0.25) * dist, height * 0.62, Math.cos(0.25) * dist);
  camera.lookAt(0, height * 0.5, 0);
  renderer.setClearColor(0x000000, 0);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
}

/** Small transparent PNG of a creature (rendered once per display, then cached). Null while loading/unavailable. */
export function useCreaturePortrait(displayId: number | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(displayId != null ? portraitCache.get(displayId) ?? null : null);
  useEffect(() => {
    if (displayId == null || !isDesktop) return;
    const hit = portraitCache.get(displayId);
    if (hit) { setUrl(hit); return; }
    if (failed.has(displayId)) return;
    let alive = true;
    portraitJob(displayId).then(() => { if (alive) setUrl(portraitCache.get(displayId) ?? null); });
    return () => { alive = false; };
  }, [displayId]);
  return url;
}

/** Round portrait bubble; falls back to the first letter of the name. */
export function CreaturePortrait({ displayIds, name, size = 34, className, onClick }: { displayIds?: number[] | null; name: string; size?: number; className?: string; onClick?: () => void }) {
  const url = useCreaturePortrait(displayIds?.[0]);
  const cls = cx('inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-gold/40 bg-[radial-gradient(circle_at_50%_35%,#3a4356,#161b24)] text-[11px] font-semibold text-gold-2 shadow-[0_2px_6px_rgb(0_0_0/.5)]', onClick && 'cursor-pointer hover:border-gold', className);
  const body = url ? <img src={url} alt="" className="size-full object-cover" draggable={false} /> : name.slice(0, 1);
  // without a click handler a plain span, so the portrait can sit inside other buttons and links
  return onClick
    ? <button type="button" onClick={onClick} title={name} className={cls} style={{ width: size, height: size }}>{body}</button>
    : <span title={name} className={cls} style={{ width: size, height: size }}>{body}</span>;
}

/** Portraits for several displays at once (display ID → data URL, filled as they render). */
export function useCreaturePortraits(displayIds: number[]): Map<number, string> {
  const key = displayIds.join(',');
  const [map, setMap] = useState<Map<number, string>>(() => new Map(displayIds.filter((d) => portraitCache.has(d)).map((d) => [d, portraitCache.get(d)!])));
  useEffect(() => {
    if (!isDesktop) return;
    let alive = true;
    const update = () => { if (alive) setMap(new Map(displayIds.filter((d) => portraitCache.has(d)).map((d) => [d, portraitCache.get(d)!]))); };
    for (const id of displayIds) if (!portraitCache.has(id) && !failed.has(id)) portraitJob(id).then(update);
    return () => { alive = false; };
  }, [key]);
  return map;
}
