import { describe, expect, it } from 'vitest';
import { kindsOf, mapDistance, nearestServices, serviceMarkers, usableBy } from './services';
import type { ZoneService } from '@/services/tauri';

const svc = (npcId: number, flags: number, friendlyTo: string | null, points: [number, number][]): ZoneService =>
  ({ npcId, nameEn: `NPC ${npcId}`, nameDe: null, subName: null, friendlyTo, flags, points });

describe('service NPCs', () => {
  it('reads the Classic flag bits', () => {
    expect(kindsOf(16388)).toEqual(['repair', 'vendor']);
    expect(kindsOf(11)).toEqual(['flight']);
    expect(kindsOf(135)).toEqual(['inn', 'vendor']);
    expect(kindsOf(2)).toEqual([]);
  });

  it('keeps only NPCs friendly to the own faction', () => {
    expect(usableBy('A', 'alliance')).toBe(true);
    expect(usableBy('AH', 'horde')).toBe(true);
    expect(usableBy('A', 'horde')).toBe(false);
    expect(usableBy(null, 'alliance')).toBe(false);
  });

  it('draws one marker per spawn with the first enabled service', () => {
    const list = [svc(1, 16388, 'A', [[10, 10], [12, 12]]), svc(2, 8, 'H', [[50, 50]])];
    const m = serviceMarkers(list, 'alliance', ['repair', 'vendor']);
    expect(m).toHaveLength(2);
    expect(m.every((x) => x.kind === 'repair')).toBe(true);
    expect(serviceMarkers(list, 'alliance', ['vendor'])[0].kind).toBe('vendor');
    expect(serviceMarkers(list, 'alliance', ['flight'])).toHaveLength(0);
  });

  it('finds the nearest service per kind on the 3:2 map', () => {
    // 10 x-% (= 15 map units) is farther than 12 y-%
    expect(mapDistance({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeGreaterThan(mapDistance({ x: 0, y: 0 }, { x: 0, y: 12 }));
    const list = [svc(1, 16384, 'AH', [[60, 50]]), svc(2, 16384, 'A', [[50, 62]]), svc(3, 4, 'A', [[90, 90]])];
    const n = nearestServices(list, 'alliance', { x: 50, y: 50 });
    expect(n.map((x) => [x.kind, x.npcId])).toEqual([['repair', 2], ['vendor', 3]]);
  });
});
