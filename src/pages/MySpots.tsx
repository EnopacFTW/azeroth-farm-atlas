import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CircleDashed, MapPin, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { WorldMap, type MapMarker } from '@/components/WorldMap';
import { Badge, Button, Chip, cx, Empty, ErrorBox, inputCls, Panel, Spinner } from '@/components/ui';
import { LevelRange } from '@/components/data';
import { api, errorText, type SpotArea, type UserSpot, type UserSpotDef, type ZoneNpc } from '@/services/tauri';
import { useActiveProfile } from '@/services/hooks';
import { mapDistance, usableBy } from '@/domain/services';
import { dateTime, nm, num, title as titleOf, tr } from '@/i18n';

const MAX_NPCS = 25;
const inArea = (a: SpotArea, x: number, y: number) => mapDistance({ x, y }, a) <= a.r;
/** Circle around points (same metric as the backend), a little padding so edge spawns stay inside. */
function areaAround(points: [number, number][]): SpotArea | null {
  if (!points.length) return null;
  const x = points.reduce((s, p) => s + p[0], 0) / points.length;
  const y = points.reduce((s, p) => s + p[1], 0) / points.length;
  const r = Math.max(...points.map(([px, py]) => mapDistance({ x, y }, { x: px, y: py })));
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: Math.min(100, Math.ceil(r + 1.5)) };
}

const tagLabel = (t: string) => ({ xp: 'XP', skinning: tr('Kürschnern', 'Skinning'), cloth: tr('Stoff', 'Cloth'), gold: 'Gold', rare: 'Rare', materials: tr('Material', 'Materials'), aoe: 'AoE' } as Record<string, string>)[t] ?? t;

// ------------------------------------------------------------------ list

export function MySpotsPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const spots = useQuery({ queryKey: ['userSpots'], queryFn: api.listUserSpots });
  const zones = useQuery({ queryKey: ['zones'], queryFn: api.listZones, staleTime: Infinity });
  const zoneName = (id: number) => { const z = zones.data?.find((x) => x.id === id); return z ? nm(z) : `Zone ${id}`; };
  const [err, setErr] = useState<unknown>(null);
  const remove = async (s: UserSpot) => {
    if (!confirm(tr(`Eigenen Spot „${s.title}“ löschen? Sessions bleiben erhalten.`, `Delete own spot “${s.title}”? Sessions are kept.`))) return;
    try {
      await api.deleteUserSpot(s.id);
      await qc.invalidateQueries();
    } catch (e) {
      setErr(e);
    }
  };
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1100px] space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <h1 className="font-display text-[20px] font-semibold text-ink">{tr('Eigene Spots', 'Own spots')}</h1>
            <p className="text-[12.5px] text-faint">{tr('Spots aus Mobs der Datenbank zusammenstellen. Sie erscheinen im Farmfinder, im Weltatlas, im Vergleich und im Farmtracker wie alle anderen Spots; Level, Beute und Ertragsmodell werden aus den Spieldaten berechnet.', 'Build spots from mobs in the database. They show up in the farm finder, world atlas, compare view and farm tracker like every other spot; level, loot and yield model are computed from the game data.')}</p>
          </div>
          <Button variant="primary" onClick={() => nav('/my-spots/new')}><Plus className="size-4" /> {tr('Neuer Spot', 'New spot')}</Button>
        </div>
        {err != null && <ErrorBox error={err} />}
        {spots.isLoading && <Spinner />}
        {spots.error && <ErrorBox error={spots.error} />}
        {spots.data?.length === 0 && (
          <Empty>{tr('Noch keine eigenen Spots. Lege einen neuen an – oder öffne einen vorhandenen Spot bzw. Mob und wähle „Als eigenen Spot anpassen“.', 'No own spots yet. Create one – or open an existing spot or mob and choose “Adapt as own spot”.')}</Empty>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {spots.data?.map((s) => (
            <Panel key={s.id} title={<Link to={`/spots/${encodeURIComponent(s.id)}`} className="text-ink hover:text-gold">{s.title}</Link>}
              actions={<span className="flex gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => nav(`/my-spots/${encodeURIComponent(s.id)}/edit`)} title={tr('Bearbeiten', 'Edit')}><Pencil className="size-3.5" /></Button>
                <Button size="sm" variant="ghost" onClick={() => remove(s)} title={tr('Löschen', 'Delete')}><Trash2 className="size-3.5" /></Button>
              </span>}>
              <div className="flex flex-wrap gap-1.5 text-[12px]">
                <Badge>{zoneName(s.zoneId)}</Badge>
                {s.levelMin != null && <Badge><LevelRange min={s.levelMin} max={s.levelMax} /></Badge>}
                <Badge>{num(s.spawnCount ?? 0)} Spawns</Badge>
                <Badge>{s.def.npcIds.length} Mobs</Badge>
                {s.def.area && <Badge tone="info"><CircleDashed className="size-3" /> {tr('Bereich', 'Area')}</Badge>}
                {(s.tags ?? []).filter((t) => t !== 'xp').map((t) => <Badge key={t} tone="gold">{tagLabel(t)}</Badge>)}
              </div>
              {s.note && <p className="mt-2 line-clamp-3 whitespace-pre-line text-[12.5px] text-muted">{s.note}</p>}
              <p className="mt-2 text-[11px] text-faint">{tr('Geändert', 'Changed')} {dateTime(s.updatedAt)}</p>
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ editor

export function SpotEditorPage() {
  const { id: editId } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { profile } = useActiveProfile();
  const faction = profile?.faction ?? 'alliance';
  const zones = useQuery({ queryKey: ['zones'], queryFn: api.listZones, staleTime: Infinity });
  const existing = useQuery({ queryKey: ['userSpot', editId], queryFn: () => api.getUserSpot(editId!), enabled: !!editId });
  const fromId = params.get('from');
  const from = useQuery({ queryKey: ['spot', fromId], queryFn: () => api.getSpot(fromId!), enabled: !!fromId && !editId });

  const [ready, setReady] = useState(false);
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [npcIds, setNpcIds] = useState<number[]>([]);
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [area, setArea] = useState<SpotArea | null>(null);
  const [note, setNote] = useState('');
  const [aoe, setAoe] = useState(false);
  const [filter, setFilter] = useState('');
  const [attackableOnly, setAttackableOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);

  // initial values: edit → stored definition; from=spot → its mobs and a circle around its spawns; ?zone=&npcs= → prefill
  useEffect(() => {
    if (ready) return;
    if (editId) {
      if (!existing.data) return;
      const d = existing.data.def;
      setZoneId(d.zoneId); setNpcIds(d.npcIds); setTitle(d.title); setTitleTouched(true); setArea(d.area ?? null); setNote(d.note ?? ''); setAoe(!!d.aoe);
    } else if (fromId) {
      if (!from.data) return;
      const d = from.data;
      setZoneId(d.spot.zoneId);
      setNpcIds(d.npcs.map((n) => n.id).slice(0, MAX_NPCS));
      setArea(areaAround(d.points.filter((p) => p[0] === 'npc').map((p) => [p[2], p[3]])));
      setAoe((d.spot.tags as string[]).includes('aoe'));
    } else {
      const z = Number(params.get('zone'));
      if (z) setZoneId(z);
      const n = (params.get('npcs') ?? '').split(',').map(Number).filter((v) => v > 0);
      if (n.length) setNpcIds(n.slice(0, MAX_NPCS));
    }
    setReady(true);
  }, [ready, editId, existing.data, fromId, from.data, params]);

  const npcs = useQuery({ queryKey: ['zoneNpcs', zoneId], queryFn: () => api.zoneNpcs(zoneId!), enabled: zoneId != null, staleTime: Infinity });
  const zone = zones.data?.find((z) => z.id === zoneId);
  const byId = useMemo(() => new Map((npcs.data ?? []).map((n) => [n.id, n])), [npcs.data]);
  const selected = npcIds.map((i) => byId.get(i)).filter((n): n is ZoneNpc => !!n);
  const attackable = (n: ZoneNpc) => n.hostile === 1 || (!!n.friendlyTo && !usableBy(n.friendlyTo, faction));
  const pointsIn = (n: ZoneNpc) => (area ? n.points.filter(([x, y]) => inArea(area, x, y)) : n.points);
  const instance = zone && ['dungeon', 'raid', 'battleground'].includes(zone.kind);

  const autoTitle = useMemo(() => {
    if (!selected.length) return '';
    const names = selected.slice(0, 2).map((n) => nm(n)).join(', ') + (selected.length > 2 ? ` +${selected.length - 2}` : '');
    return zone ? `${names} · ${nm(zone)}` : names;
  }, [selected, zone]);
  // only after the initial values are in – otherwise the empty auto title would overwrite a stored title
  useEffect(() => { if (ready && !titleTouched) setTitle(autoTitle); }, [autoTitle, titleTouched, ready]);

  const list = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const shown = (npcs.data ?? []).filter((n) => npcIds.includes(n.id) || ((!attackableOnly || attackable(n)) && (!q || nm(n).toLowerCase().includes(q) || (n.nameEn ?? '').toLowerCase().includes(q) || String(n.id) === q)));
    // picked mobs first, the rest by level
    return [...shown.filter((n) => npcIds.includes(n.id)), ...shown.filter((n) => !npcIds.includes(n.id))];
  }, [npcs.data, filter, attackableOnly, npcIds, faction]);

  const markers: MapMarker[] = useMemo(() => selected.flatMap((n) => n.points.map(([x, y], i) => ({
    key: `${n.id}-${i}`, x, y, kind: n.rank && [1, 2, 3].includes(n.rank) ? 'elite' as const : n.rank === 4 ? 'rare' as const : 'npc' as const,
    label: nm(n), lines: [`Level ${n.levelMin ?? '?'}–${n.levelMax ?? '?'}`, area && !inArea(area, x, y) ? tr('außerhalb des Bereichs', 'outside the area') : ''].filter(Boolean),
    dimmed: !!area && !inArea(area, x, y),
  }))), [selected, area]);
  const counted = selected.reduce((s, n) => s + pointsIn(n).length, 0);
  const levels = selected.flatMap((n) => [n.levelMin, n.levelMax]).filter((v): v is number => v != null);
  const missing = selected.filter((n) => pointsIn(n).length === 0 && !instance);
  const focus = useMemo(() => {
    if (area) return { x: area.x, y: area.y, r: area.r };
    const a = areaAround(selected.flatMap((n) => n.points));
    return a ? { x: a.x, y: a.y, r: Math.max(6, a.r) } : null;
  }, [area?.x, area?.y, area?.r, selected.length]);

  const toggle = (id: number) => setNpcIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX_NPCS ? ids : [...ids, id]));
  const changeZone = (z: number) => { setZoneId(z); setNpcIds([]); setArea(null); };

  const save = async () => {
    if (zoneId == null) return;
    setBusy(true);
    setErr(null);
    try {
      const def: UserSpotDef = { id: editId ?? null, title: title.trim() || autoTitle, zoneId, npcIds, area, note: note.trim() || null, aoe };
      const id = await api.saveUserSpot(def);
      await qc.invalidateQueries();
      nav(`/spots/${encodeURIComponent(id)}`, { replace: true });
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };

  if ((editId && existing.isLoading) || (fromId && from.isLoading)) return <div className="p-6"><Spinner /></div>;
  if (editId && existing.data === null) return <div className="p-6"><ErrorBox error={{ message: tr('Eigener Spot nicht gefunden', 'Own spot not found') }} /></div>;

  const grouped = new Map<string, any[]>();
  for (const z of zones.data ?? []) {
    const k = `${z.continent === 'kalimdor' ? 'Kalimdor' : tr('Östliche Königreiche', 'Eastern Kingdoms')} · ${z.kind === 'zone' ? tr('Zonen', 'Zones') : z.kind === 'city' ? tr('Städte', 'Cities') : tr('Instanzen', 'Instances')}`;
    grouped.set(k, [...(grouped.get(k) ?? []), z]);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <button type="button" onClick={() => nav(-1)} className="text-muted hover:text-ink cursor-pointer" aria-label={tr('Zurück', 'Back')}><ArrowLeft className="size-5" /></button>
        <h1 className="font-display text-[18px] font-semibold text-ink">{editId ? tr('Eigenen Spot bearbeiten', 'Edit own spot') : tr('Neuer eigener Spot', 'New own spot')}</h1>
        {fromId && from.data && <Badge tone="info">{tr('Vorlage', 'Template')}: {titleOf(from.data.spot)}</Badge>}
        <div className="ml-auto flex gap-2">
          <Button onClick={() => nav(-1)}>{tr('Abbrechen', 'Cancel')}</Button>
          <Button variant="primary" busy={busy} disabled={zoneId == null || npcIds.length === 0 || missing.length > 0} onClick={save}><Save className="size-4" /> {tr('Speichern', 'Save')}</Button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[430px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-line p-4 text-[12.5px]">
          {err != null && <ErrorBox error={{ message: errorText(err) }} />}
          <label className="flex flex-col gap-1 text-muted">{tr('Zone', 'Zone')}
            <select className={inputCls} value={zoneId ?? ''} onChange={(e) => changeZone(Number(e.target.value))}>
              <option value="" disabled>{tr('Zone wählen …', 'Choose a zone …')}</option>
              {[...grouped].map(([g, zs]) => (
                <optgroup key={g} label={g}>
                  {zs.slice().sort((a, b) => nm(a).localeCompare(nm(b))).map((z) => <option key={z.id} value={z.id}>{nm(z)}{z.levelMin != null ? ` (${z.levelMin}–${z.levelMax})` : ''}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-muted">{tr('Titel', 'Title')}
            <input className={inputCls} value={title} maxLength={80} placeholder={autoTitle || tr('z. B. Raptoren am See', 'e.g. Raptors by the lake')}
              onChange={(e) => { setTitle(e.target.value); setTitleTouched(e.target.value.trim() !== ''); }} />
          </label>

          <div className="rounded-md border border-line bg-panel-2/50 p-2.5">
            <div className="mb-1.5 flex items-center gap-2">
              <CircleDashed className="size-4 text-[#4fc1b0]" />
              <span className="font-semibold text-ink">{tr('Bereich', 'Area')}</span>
              {area ? <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setArea(null)}>{tr('Ganze Zone', 'Whole zone')}</Button>
                : <span className="ml-auto text-faint">{tr('ganze Zone', 'whole zone')}</span>}
            </div>
            {area ? (
              <>
                <label className="flex items-center gap-2 text-muted">{tr('Radius', 'Radius')}
                  <input type="range" min={1} max={50} step={0.5} value={area.r} onChange={(e) => setArea({ ...area, r: Number(e.target.value) })} className="flex-1 accent-[var(--color-gold)]" />
                  <span className="num w-10 text-right text-ink">{area.r}</span>
                </label>
                <p className="mt-1 text-[11.5px] text-faint">{tr(`Mitte ${area.x} / ${area.y}. Klick auf die Karte verschiebt den Kreis; nur Spawns im Kreis zählen.`, `Centre ${area.x} / ${area.y}. Click the map to move the circle; only spawns inside count.`)}</p>
              </>
            ) : (
              <p className="text-[11.5px] text-faint">{tr('Alle Spawns der gewählten Mobs in der Zone zählen. Klick auf die Karte, um den Spot auf einen Kreis zu begrenzen.', 'All spawns of the chosen mobs in the zone count. Click the map to limit the spot to a circle.')}</p>
            )}
          </div>

          <div className="flex min-h-0 flex-col rounded-md border border-line">
            <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
              <span className="font-semibold text-ink">Mobs</span>
              <span className={cx('num', npcIds.length >= MAX_NPCS ? 'text-warn' : 'text-faint')}>{npcIds.length}/{MAX_NPCS}</span>
              <input className={cx(inputCls, 'h-7 flex-1 min-w-32')} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={tr('Name oder ID filtern', 'Filter name or ID')} />
              <label className="flex items-center gap-1.5 text-muted cursor-pointer">
                <input type="checkbox" checked={attackableOnly} onChange={(e) => setAttackableOnly(e.target.checked)} className="accent-[var(--color-gold)]" /> {tr('nur angreifbare', 'attackable only')}
              </label>
            </div>
            {zoneId == null ? <div className="p-3 text-faint">{tr('Zuerst eine Zone wählen.', 'Choose a zone first.')}</div>
              : npcs.isLoading ? <div className="p-3"><Spinner /></div>
              : npcs.error ? <div className="p-3"><ErrorBox error={npcs.error} /></div>
              : list.length === 0 ? <div className="p-3 text-faint">{tr('Keine passenden NPCs in dieser Zone.', 'No matching NPCs in this zone.')}</div>
              : (
                <ul className="max-h-[48vh] overflow-y-auto">
                  {list.map((n) => {
                    const on = npcIds.includes(n.id);
                    const inside = pointsIn(n).length;
                    return (
                      <li key={n.id}>
                        <label className={cx('flex cursor-pointer items-center gap-2 border-b border-line/40 px-2 py-1.5 hover:bg-panel-3', on && 'bg-gold/8')}>
                          <input type="checkbox" checked={on} onChange={() => toggle(n.id)} className="accent-[var(--color-gold)]" />
                          <span className="min-w-0 flex-1">
                            <span className={cx('block truncate', on ? 'text-gold-2' : 'text-ink')}>{nm(n)}</span>
                            <span className="block truncate text-[11px] text-faint">
                              {n.subName ? `${n.subName} · ` : ''}{n.creatureType ?? ''}{n.canSkin === 1 ? ` · ${tr('kürschnerbar', 'skinnable')}` : ''}{!attackable(n) ? ` · ${tr('freundlich', 'friendly')}` : ''}
                            </span>
                          </span>
                          {n.rank != null && [1, 2, 3].includes(n.rank) && <Badge tone="bad">Elite</Badge>}
                          {n.rank === 4 && <Badge tone="gold">Rare</Badge>}
                          <span className="num w-12 text-right text-muted">{n.levelMin ?? '?'}{n.levelMax != null && n.levelMax !== n.levelMin ? `–${n.levelMax}` : ''}</span>
                          <span className={cx('num w-14 text-right', area && inside === 0 ? 'text-warn' : 'text-faint')} title={tr('Spawns (im Bereich / gesamt)', 'Spawns (in area / total)')}>
                            {area ? `${inside}/${n.points.length}` : n.points.length}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
          </div>

          <label className="flex items-center gap-2 text-muted cursor-pointer">
            <input type="checkbox" checked={aoe} onChange={(e) => setAoe(e.target.checked)} className="accent-[var(--color-gold)]" /> {tr('AoE-Spot (Filter „Nur AoE-Spots“ im Farmfinder)', 'AoE spot (farm finder filter “AoE spots only”)')}
          </label>
          <label className="flex flex-col gap-1 text-muted">{tr('Notiz (Pull-Technik, Route, Respawn …)', 'Note (pull technique, route, respawn …)')}
            <textarea className={cx(inputCls, 'h-24 py-1.5')} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 text-[12.5px]">
            <MapPin className="size-4 text-gold" />
            <span className="text-ink">{zone ? nm(zone) : tr('keine Zone', 'no zone')}</span>
            <Badge>{num(counted)} Spawns</Badge>
            {levels.length > 0 && <Badge><LevelRange min={Math.min(...levels)} max={Math.max(...levels)} /></Badge>}
            {missing.length > 0 && <Badge tone="warn">{tr('Ohne Spawns im Bereich', 'No spawns in the area')}: {missing.map((n) => nm(n)).join(', ')}</Badge>}
            {instance && <Badge tone="warn">{tr('Instanz: keine Spawnkoordinaten', 'Instance: no spawn coordinates')}</Badge>}
            <Chip tone="info" active={!!area} onClick={() => setArea(area ? null : areaAround(selected.flatMap((n) => n.points)) ?? { x: 50, y: 50, r: 10 })}>
              <CircleDashed className="size-3.5" /> {area ? tr('Bereich aktiv', 'Area on') : tr('Bereich setzen', 'Set area')}
            </Chip>
          </div>
          {zoneId != null ? (
            <WorldMap className="min-h-0 flex-1" zoneId={zoneId} zoneName={zone ? nm(zone) : ''} uiMapId={zone?.uiMapId} markers={markers} circle={area} focus={focus}
              onMapClick={(p) => setArea((a) => ({ x: p.x, y: p.y, r: a?.r ?? 10 }))} />
          ) : (
            <div className="grid flex-1 place-items-center text-faint">{tr('Zone wählen, um die Spawns zu sehen.', 'Choose a zone to see the spawns.')}</div>
          )}
          <div className="border-t border-line px-4 py-1.5 text-[11.5px] text-faint">
            {tr('Spawns QuestieDB Forever · Level, Beute und Ertragsmodell werden beim Speichern aus den Spieldaten berechnet und nach Daten-Updates neu berechnet.', 'Spawns QuestieDB Forever · level, loot and yield model are computed from the game data on save and recomputed after data updates.')}
          </div>
        </section>
      </div>
    </div>
  );
}
