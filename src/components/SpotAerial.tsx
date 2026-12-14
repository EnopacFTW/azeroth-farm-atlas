// Aerial view of a farm spot (minimap textures from the local WoW client) with the spawn points and the 3D portraits
// of the mobs placed where they spawn, plus an interactive model viewer for the selected mob.
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Camera, Info } from 'lucide-react';
import { aerialImageUrl, api, errorText, isDesktop } from '@/services/tauri';
import type { SpotDetail } from '@/domain/types';
import { nm, num, tr } from '@/i18n';
import { CreaturePortrait, ModelViewer } from './ModelViewer';
import { cx, Panel, Spinner } from './ui';

export const NPC_COLORS = ['#f1d58a', '#ff8a65', '#7fd3ff', '#b48cff', '#7be3a1', '#ff6f91', '#ffd166', '#9ad0ec'];

type Npc = SpotDetail['npcs'][number];

/** Centroids of the densest spawn group of each NPC (simple grid clustering, 4 % cells). */
export function npcAnchors(points: SpotDetail['points'], npcs: Npc[]) {
  const out: { npc: Npc; x: number; y: number; n: number; color: string }[] = [];
  npcs.forEach((n, i) => {
    const pts = points.filter((p) => p[0] === 'npc' && p[1] === n.id).map((p) => [p[2], p[3]] as const);
    if (!pts.length) return;
    const cells = new Map<string, [number, number][]>();
    for (const [x, y] of pts) {
      const k = `${Math.floor(x / 4)}|${Math.floor(y / 4)}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k)!.push([x, y]);
    }
    const best = [...cells.values()].sort((a, b) => b.length - a.length)[0];
    out.push({ npc: n, x: best.reduce((s, p) => s + p[0], 0) / best.length, y: best.reduce((s, p) => s + p[1], 0) / best.length, n: pts.length, color: NPC_COLORS[i % NPC_COLORS.length] });
  });
  return out;
}

export function SpotAerial({ d }: { d: SpotDetail }) {
  const s = d.spot;
  const hasCoords = s.centerX != null && d.points.length > 0 && !!d.zone.uiMapId;
  const q = useQuery({ queryKey: ['aerial', s.id], queryFn: () => api.spotAerial(s.id), enabled: isDesktop && hasCoords, staleTime: Infinity, retry: false });
  const npcs = d.npcs.filter((n) => (n.displayIds?.length ?? 0) > 0);
  const [sel, setSel] = useState<number | null>(null);
  const current = npcs.find((n) => n.id === sel) ?? npcs[0] ?? null;
  const anchors = useMemo(() => npcAnchors(d.points, d.npcs.slice(0, 8)), [d]);
  const colorOf = new Map(anchors.map((a) => [a.npc.id, a.color]));

  if (!hasCoords && !npcs.length) return null;
  const a = q.data;
  const box = a?.zoneBox;
  const toPct = (x: number, y: number) => (box ? { left: ((x - box[0]) / (box[2] - box[0])) * 100, top: ((y - box[1]) / (box[3] - box[1])) * 100 } : null);
  const inside = (p: { left: number; top: number } | null) => !!p && p.left >= -1 && p.left <= 101 && p.top >= -1 && p.top <= 101;
  // scale bar: 100 yards
  const barPct = a ? (100 / a.yardsPerPx / a.width) * 100 : 0;

  return (
    <Panel title={<span className="inline-flex items-center gap-1.5"><Camera className="size-4 text-gold" />{tr('Vor Ort: Luftbild & Mobs', 'On site: aerial view & mobs')}</span>}
      actions={a && <span className="text-[11px] text-faint">{tr('Minimap-Draufsicht aus deinem WoW-Client', 'Minimap top-down view from your WoW client')}</span>}>
      <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <div className="relative overflow-hidden rounded-lg border border-line bg-[#10151d]" style={{ aspectRatio: a ? `${a.width} / ${a.height}` : '16 / 10' }}>
          {!hasCoords && <div className="absolute inset-0 grid place-items-center p-4 text-center text-[12px] text-faint">{tr('Instanz bzw. keine Spawnkoordinaten – kein Luftbild.', 'Instance or no spawn coordinates – no aerial view.')}</div>}
          {q.isLoading && <div className="absolute inset-0 grid place-items-center"><div className="text-center text-[11.5px] text-faint"><Spinner /><div className="mt-1">{tr('Lese Minimap-Kacheln…', 'Reading minimap tiles…')}</div></div></div>}
          {q.error && <div className="absolute inset-0 grid place-items-center p-4 text-center text-[12px] text-faint">{errorText(q.error)}</div>}
          {a && (
            <>
              <img src={`${aerialImageUrl(a)}?v=${a.width}x${a.height}`} alt="" className="absolute inset-0 size-full select-none" draggable={false} />
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(0_0_0/.35))]" />
              {d.points.map(([t, id, x, y], i) => {
                const p = toPct(x, y);
                if (!inside(p)) return null;
                const c = t === 'npc' ? colorOf.get(id) ?? '#e7c873' : '#c9cdd6';
                return <span key={i} className="pointer-events-none absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/70" style={{ left: `${p!.left}%`, top: `${p!.top}%`, background: c, boxShadow: `0 0 6px ${c}` }} />;
              })}
              {anchors.map((an) => {
                const p = toPct(an.x, an.y);
                if (!inside(p)) return null;
                return (
                  <div key={an.npc.id} className="absolute -translate-x-1/2 -translate-y-[85%]" style={{ left: `${p!.left}%`, top: `${p!.top}%` }}>
                    <div className="flex flex-col items-center">
                      <CreaturePortrait displayIds={an.npc.displayIds} name={nm(an.npc)} size={46} onClick={() => setSel(an.npc.id)}
                        className={cx('border-2', current?.id === an.npc.id && 'ring-2 ring-gold')} />
                      <span className="mt-0.5 max-w-[120px] truncate rounded bg-black/70 px-1 text-[10.5px] font-semibold" style={{ color: an.color }}>{nm(an.npc)}</span>
                    </div>
                  </div>
                );
              })}
              <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10.5px] text-ink">
                <span className="block h-[3px] bg-ink" style={{ width: `${barPct}%`, minWidth: 20 }} /> 100 yd
              </div>
              <div className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-faint">© Blizzard Entertainment · {tr('lokaler Client', 'local client')}</div>
            </>
          )}
        </div>
        <div className="flex min-h-[260px] flex-col gap-2">
          {current ? (
            <>
              <ModelViewer key={current.id} displayIds={current.displayIds!} label={nm(current)} className="min-h-[240px] flex-1" />
              <div className="flex flex-wrap gap-1.5">
                {npcs.slice(0, 10).map((n) => (
                  <button key={n.id} type="button" onClick={() => setSel(n.id)}
                    className={cx('flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 text-[11.5px] cursor-pointer', current.id === n.id ? 'border-gold/70 bg-gold/15 text-gold-2' : 'border-line bg-panel-2 text-muted hover:text-ink')}>
                    <CreaturePortrait displayIds={n.displayIds} name={nm(n)} size={22} />
                    {nm(n)} <span className="text-faint">{n.levelMin}–{n.levelMax} · {num(n.spawns)}×</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center rounded-lg border border-line p-4 text-center text-[12px] text-faint">{tr('Für diese Mobs sind keine Modell-IDs bekannt (Forever-neue NPCs).', 'No model IDs are known for these mobs (new Forever NPCs).')}</div>
          )}
          <p className="flex gap-1 text-[11px] leading-snug text-faint"><Info className="mt-0.5 size-3 shrink-0" />{tr('Modelle und Luftbild stammen aus deiner lokalen WoW-Installation; fehlende Dateien lädt die App (abschaltbar in den Einstellungen) vom Blizzard-CDN wie der Spielclient. Ziehen = drehen, Mausrad = zoomen.', 'Models and aerial view come from your local WoW installation; missing files are loaded from the Blizzard CDN like the game client does (can be turned off in Settings). Drag = rotate, wheel = zoom.')}</p>
        </div>
      </div>
    </Panel>
  );
}
