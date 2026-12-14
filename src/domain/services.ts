// Service NPCs (flight master, repair, vendor, innkeeper) from the Forever NPC flags – faction filter, map markers, nearest one.
import type { MapMarker } from '@/components/WorldMap';
import { SERVICE_FLAGS, type ServiceKind, type ZoneService } from '@/services/tauri';
import { nm, tr } from '@/i18n';

/** Display and marker priority: an NPC with several services is drawn as the first one that is switched on. */
export const SERVICE_KINDS: ServiceKind[] = ['flight', 'repair', 'inn', 'vendor'];

export function serviceLabel(k: ServiceKind, plural = false): string {
  switch (k) {
    case 'flight': return plural ? tr('Flugmeister', 'Flight masters') : tr('Flugmeister', 'Flight master');
    case 'repair': return plural ? tr('Reparatur', 'Repair') : tr('Reparieren', 'Repair');
    case 'inn': return plural ? tr('Gasthäuser', 'Inns') : tr('Gastwirt', 'Innkeeper');
    case 'vendor': return plural ? tr('Händler', 'Vendors') : tr('Händler', 'Vendor');
  }
}

/** QuestieDB friendlyTo: 'A', 'H', 'AH' or null (hostile to both). */
export function usableBy(friendlyTo: string | null, faction: 'alliance' | 'horde'): boolean {
  return !!friendlyTo && friendlyTo.includes(faction === 'alliance' ? 'A' : 'H');
}

export function kindsOf(flags: number): ServiceKind[] {
  return SERVICE_KINDS.filter((k) => (flags & SERVICE_FLAGS[k]) !== 0);
}

/** Distance on the 3:2 zone map (x-% are 1.5× as long as y-%), in y-% units. */
export function mapDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot((a.x - b.x) * 1.5, a.y - b.y);
}

export function serviceMarkers(services: ZoneService[], faction: 'alliance' | 'horde', enabled: ServiceKind[]): MapMarker[] {
  const out: MapMarker[] = [];
  for (const s of services) {
    if (!usableBy(s.friendlyTo, faction)) continue;
    const kinds = kindsOf(s.flags);
    const kind = SERVICE_KINDS.find((k) => enabled.includes(k) && kinds.includes(k));
    if (!kind) continue;
    const lines = [s.subName ?? '', kinds.map((k) => serviceLabel(k)).join(' · '), 'QuestieDB Forever'].filter(Boolean);
    s.points.forEach(([x, y], i) => out.push({ key: `svc${s.npcId}-${i}`, x, y, kind, label: nm(s), lines }));
  }
  return out;
}

export interface NearestService { kind: ServiceKind; npcId: number; name: string; subName: string | null; x: number; y: number; distance: number }

/** Nearest NPC of each service kind (own faction, same zone) to a point. */
export function nearestServices(services: ZoneService[], faction: 'alliance' | 'horde', from: { x: number; y: number }): NearestService[] {
  const best = new Map<ServiceKind, NearestService>();
  for (const s of services) {
    if (!usableBy(s.friendlyTo, faction)) continue;
    for (const kind of kindsOf(s.flags)) {
      for (const [x, y] of s.points) {
        const distance = mapDistance(from, { x, y });
        const cur = best.get(kind);
        if (!cur || distance < cur.distance) best.set(kind, { kind, npcId: s.npcId, name: nm(s), subName: s.subName, x, y, distance });
      }
    }
  }
  return SERVICE_KINDS.flatMap((k) => (best.has(k) ? [best.get(k)!] : []));
}
