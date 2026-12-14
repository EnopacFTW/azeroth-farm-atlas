import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, CopyPlus, ExternalLink, Pencil, Play, Skull, StickyNote, Trash2, Users } from 'lucide-react';
import { SERVICE_COLOR, SERVICE_GLYPH, WorldMap, type MapMarker, type MapPortrait } from '@/components/WorldMap';
import { npcAnchors, SpotAerial } from '@/components/SpotAerial';
import { SpotGuidePanel } from '@/components/SpotGuide';
import { DungeonRoute } from './DungeonFarms';
import { CreaturePortrait, useCreaturePortraits } from '@/components/ModelViewer';
import { LootTables } from '@/components/LootTable';
import { Attribution, LevelRange, NpcName, providerName, Rate, SourceBadge } from '@/components/data';
import { gatherSkillName } from '@/components/SpotCard';
import { classificationLabel } from './NpcDetail';
import { Badge, Button, ErrorBox, inputCls, Panel, Spinner, Stat } from '@/components/ui';
import { XpPanel } from '@/components/XpPanel';
import { killXpRange } from '@/domain/xp';
import { api, copyText, errorText, isUserSpot, openExternal, type ZoneService } from '@/services/tauri';
import { nearestServices, serviceLabel, type NearestService } from '@/domain/services';
import { useActiveProfile, useMarketSelection, useQuotes } from '@/services/hooks';
import { scoreSpot, pct } from '@/domain/scoring';
import { perKillModel } from '@/domain/economics';
import { formatCopper } from '@/domain/money';
import { waypoint } from '@/domain/coordinates';
import { chanceAtLeastOne, expectedKills, killsForConfidence } from '@/domain/probability';
import { measuredKillsPerHour } from '@/domain/sessionMath';
import { skillOf } from '@/domain/professionRules';
import { useUi } from '@/store/ui';
import type { LootRow, SpotCandidate, SpotItem } from '@/domain/types';
import { getLang, nm, num, title, titleAlt, tr } from '@/i18n';

export function SpotDetailPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { profile, settings } = useActiveProfile();
  const market = useMarketSelection();
  const filters = useUi((s) => s.filters);
  const q = useQuery({ queryKey: ['spot', id], queryFn: () => api.getSpot(id) });
  const qc = useQueryClient();
  const own = isUserSpot(id);
  const ownSpot = useQuery({ queryKey: ['userSpot', id], queryFn: () => api.getUserSpot(id), enabled: own });
  const zoneId = q.data?.spot.zoneId;
  const zoneLayer = useQuery({ queryKey: ['zoneLayer', zoneId], queryFn: () => api.zoneLayer(zoneId!), enabled: zoneId != null });
  const nearest: NearestService[] = useMemo(() => {
    const s = q.data?.spot;
    if (!s || s.centerX == null || !profile || !zoneLayer.data) return [];
    return nearestServices((zoneLayer.data.services ?? []) as ZoneService[], profile.faction, { x: s.centerX, y: s.centerY! });
  }, [q.data, zoneLayer.data, profile?.faction]);
  const sessions = useQuery({ queryKey: ['sessions', profile?.id], queryFn: () => api.listSessions(profile!.id), enabled: !!profile });
  const allLoot: LootRow[] = useMemo(() => (q.data ? [...q.data.npcs.flatMap((n) => n.loot), ...q.data.objects.flatMap((o) => o.loot), ...q.data.zoneLoot] : []), [q.data]);
  const itemIds = useMemo(() => [...new Set(allLoot.filter((l) => l.rate == null || l.rate >= 0.002).map((l) => l.itemId))].slice(0, 300), [allLoot]);
  const quotes = useQuotes(itemIds);
  const [pick, setPick] = useState<LootRow | null>(null);
  const [starting, setStarting] = useState(false);
  const anchors = useMemo(() => (q.data ? npcAnchors(q.data.points, q.data.npcs.slice(0, 8)) : []), [q.data]);
  const portraitUrls = useCreaturePortraits(anchors.map((a) => a.npc.displayIds?.[0]).filter((v): v is number => v != null));
  const portraits: MapPortrait[] = useMemo(
    () => anchors.flatMap((a) => { const url = a.npc.displayIds?.[0] != null ? portraitUrls.get(a.npc.displayIds[0]) : undefined; return url ? [{ key: String(a.npc.id), x: a.x, y: a.y, url, label: nm(a.npc), color: a.color }] : []; }),
    [anchors, portraitUrls],
  );

  if (q.isLoading) return <div className="p-6"><Spinner /></div>;
  if (q.error || !q.data) return <div className="p-6"><ErrorBox error={q.error ?? { message: tr('Spot nicht gefunden', 'Spot not found') }} /></div>;
  const d = q.data;
  const s = d.spot;
  const zoneName = nm(d.zone);
  // the matched main drops are what the "usable for my professions" line refers to
  const items = allLoot
    .filter((l) => l.rate != null && (l.context === 'skinning' || l.context === 'normal_kill' || l.context === 'mining_node' || l.context === 'herb_node' || l.context === 'fishing'))
    .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0))
    .map((l): SpotItem => ({ itemId: l.itemId, nameEn: l.nameEn, nameDe: l.nameDe, quality: l.quality, rate: l.rate, context: l.context, isCloth: l.isCloth, foreverConfirmed: 0, vendorSell: l.vendorSell }));
  const asCandidate: SpotCandidate = { ...s, zone: d.zone, npcs: d.npcs, objects: d.objects, items } as SpotCandidate;
  const scored = profile ? scoreSpot(profile, asCandidate, filters) : null;
  const skinSkill = profile ? skillOf(profile, 'skinning') : null;
  const model = perKillModel(d, quotes.data ?? [], {
    cutPercent: settings?.ahCutPercentFaction ?? 5, staleMinutes: settings?.staleMinutes ?? 120,
    canSkin: (min) => skinSkill != null && min != null && skinSkill >= min,
  });
  const kph = measuredKillsPerHour(sessions.data ?? [], s.id);
  const center = s.centerX != null ? waypoint(s.centerX, s.centerY!, zoneName) : null;
  const npcById = new Map(d.npcs.map((n) => [n.id, n]));
  const objById = new Map(d.objects.map((o) => [o.id, o]));
  const markers: MapMarker[] = d.points.map(([t, eid, x, y], i) => {
    if (t === 'npc') {
      const n = npcById.get(eid)!;
      return { key: String(i), x, y, kind: n.rank && [1, 2, 3].includes(n.rank) ? 'elite' : n.rank === 4 ? 'rare' : 'npc', label: nm(n), lines: [`Level ${n.levelMin}–${n.levelMax}`, 'QuestieDB Forever'] };
    }
    const o = objById.get(eid)!;
    return { key: String(i), x, y, kind: o.nodeType, label: nm(o), lines: [o.requiredSkill != null ? `Skill ${o.requiredSkill} ${tr('(Classic-Regel)', '(Classic rule)')}` : tr('Skill unbekannt', 'Skill unknown'), 'QuestieDB Forever'] };
  });
  // nearest services of the own faction as extra markers (one NPC can cover several kinds)
  for (const n of nearest) {
    if (markers.some((m) => m.key === `svc${n.npcId}`)) continue;
    markers.push({ key: `svc${n.npcId}`, x: n.x, y: n.y, kind: n.kind, label: n.name, lines: [n.subName ?? '', nearest.filter((o) => o.npcId === n.npcId).map((o) => serviceLabel(o.kind)).join(' · ')].filter(Boolean) });
  }
  const removeOwn = async () => {
    if (!confirm(tr(`Eigenen Spot „${title(s)}“ löschen? Sessions bleiben erhalten.`, `Delete own spot “${title(s)}”? Sessions are kept.`))) return;
    try {
      await api.deleteUserSpot(s.id);
      await qc.invalidateQueries();
      nav('/my-spots', { replace: true });
    } catch (e) {
      alert(errorText(e));
    }
  };

  const start = async () => {
    if (!profile) return;
    setStarting(true);
    try {
      await api.startSession(profile.id, s.id, market.provider, market.marketId);
      nav('/sessions');
    } catch (e) {
      alert(errorText(e));
    } finally {
      setStarting(false);
    }
  };

  const firstQuote = quotes.data?.[0];
  const cut = settings?.ahCutPercentFaction ?? 5;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1500px] space-y-4 p-5">
        <div className="flex flex-wrap items-start gap-3">
          <button type="button" onClick={() => nav(-1)} className="mt-1 text-muted hover:text-ink cursor-pointer" aria-label={tr('Zurück', 'Back')}><ArrowLeft className="size-5" /></button>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[20px] font-semibold text-ink">{title(s)}</h1>
            <p className="text-[12.5px] text-faint">{titleAlt(s) ? `${titleAlt(s)} · ` : ''}Spot-ID <span className="selectable">{s.id}</span></p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge>{zoneName}{d.zone.uiMapId ? ` · UiMap ${d.zone.uiMapId}` : ''}</Badge>
              {s.levelMin != null && <Badge><LevelRange min={s.levelMin} max={s.levelMax} /></Badge>}
              {s.hasElite ? <Badge tone="bad"><Skull className="size-3" /> Elite</Badge> : null}
              {s.isInstance ? <Badge tone="warn">{tr('Instanz', 'Instance')}</Badge> : null}
              {s.reqSkill != null && <Badge tone="warn" title={tr('Classic-Regel', 'Classic rule')}>Skill {s.reqSkill} ({s.reqSkillType ? gatherSkillName(s.reqSkillType) : '?'})</Badge>}
              <SourceBadge source="questiedb_forever" />
              {s.generated ? <SourceBadge source="atlas_clustering" /> : null}
              {own && <SourceBadge source="user_defined" />}
              {d.sources.length > 0 && <SourceBadge source="community_guides" />}
              {(s.tags as string[]).includes('aoe') && <Badge tone="warn" title={tr('In Forever verlangsamt Blizzard weniger als in Classic', 'In Forever, Blizzard slows less than in Classic')}>{tr('AoE-Spot', 'AoE spot')}</Badge>}
              {s.farmableBy && <Badge tone="warn">{s.farmableBy === 'horde' ? tr('Nur Horde (Mobs sind der Allianz freundlich)', 'Horde only (mobs are friendly to the Alliance)') : tr('Nur Allianz (Mobs sind der Horde freundlich)', 'Alliance only (mobs are friendly to the Horde)')}</Badge>}
              {scored && <Badge tone={scored.availability === 'ready' ? 'ok' : 'warn'}>{scored.availability === 'ready' ? tr('Sofort farmbar', 'Farmable now') : tr('Eingeschränkt – siehe „Warum nicht?“', 'Restricted – see “Why not?”')}</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {center && <Button onClick={() => copyText(center)} title={center}><Copy className="size-4" /> {center}</Button>}
            {own ? (
              <>
                <Button onClick={() => nav(`/my-spots/${encodeURIComponent(s.id)}/edit`)}><Pencil className="size-4" /> {tr('Bearbeiten', 'Edit')}</Button>
                <Button variant="danger" onClick={removeOwn} title={tr('Eigenen Spot löschen', 'Delete own spot')}><Trash2 className="size-4" /></Button>
              </>
            ) : (
              <Button onClick={() => nav(`/my-spots/new?from=${encodeURIComponent(s.id)}`)} title={tr('Mobs und Bereich dieses Spots als Vorlage für einen eigenen Spot übernehmen', 'Use the mobs and area of this spot as a template for your own spot')}>
                <CopyPlus className="size-4" /> {tr('Als eigenen Spot anpassen', 'Adapt as own spot')}
              </Button>
            )}
            <Button variant="primary" onClick={start} busy={starting}><Play className="size-4" /> {tr(`${profile?.durationMin ?? 30}-Minuten-Session starten`, `Start ${profile?.durationMin ?? 30}-minute session`)}</Button>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
          {d.points.length === 0 && s.isInstance ? (
            <Panel title={d.dungeonFarm ? (d.dungeonFarm[getLang()] ?? d.dungeonFarm.en).title : tr('Instanz', 'Instance')}
              actions={d.dungeonFarm && <Link to={`/dungeons?farm=${encodeURIComponent(s.id)}`} className="text-[11.5px] text-gold hover:underline">{tr('Dungeonfarmen', 'Dungeon farms')} →</Link>}>
              {d.dungeonFarm && (
                <div className="mb-3">
                  <p className="mb-2 text-[12.5px] text-ink">{(d.dungeonFarm[getLang()] ?? d.dungeonFarm.en).about}</p>
                  <DungeonRoute steps={(d.dungeonFarm[getLang()] ?? d.dungeonFarm.en).route} />
                </div>
              )}
              <p className="text-[12.5px] text-muted">{tr(`${zoneName} ist eine Instanz: die Forever-Daten enthalten dort keine Spawnkoordinaten, daher gibt es keine Karte. Mobs, Level und Beute unten stammen aus den Instanz-NPCs.`, `${zoneName} is an instance: the Forever data has no spawn coordinates there, so there is no map. Mobs, levels and loot below come from the instance NPCs.`)}</p>
            </Panel>
          ) : (
            <WorldMap className="h-[460px] rounded-lg border border-line" zoneId={s.zoneId} zoneName={zoneName} uiMapId={d.zone.uiMapId} markers={markers} portraits={portraits} hull={s.hull} route={s.route}
              focus={s.centerX != null ? { x: s.centerX, y: s.centerY!, r: s.radius ?? 8 } : null} />
          )}
          <div className="space-y-4">
            {own && ownSpot.data?.note && (
              <Panel title={<span className="inline-flex items-center gap-1.5"><StickyNote className="size-4 text-[#4fc1b0]" />{tr('Deine Notiz', 'Your note')}</span>}>
                <p className="whitespace-pre-line text-[12.5px] text-ink selectable">{ownSpot.data.note}</p>
              </Panel>
            )}
            {nearest.length > 0 && <NearestServicesPanel list={nearest} zoneName={zoneName} />}
            {((d.guides?.length ?? 0) > 0 || Object.keys(d.classFit ?? {}).length > 0) && <SpotGuidePanel guides={d.guides ?? []} fit={d.classFit} mine={profile?.class} />}
            {d.sources.length > 0 && (
              <Panel title={<span className="inline-flex items-center gap-1.5"><Users className="size-4 text-info" />{tr('Community-Empfehlung', 'Community recommendation')}</span>}>
                {[...new Set(d.sources.map((src) => (getLang() === 'de' ? src.noteDe : src.noteEn) ?? src.noteEn).filter(Boolean))].map((note) => (
                  <p key={note} className="mb-2 text-[12.5px] text-ink">{note}</p>
                ))}
                <ul className="space-y-1 text-[12px]">
                  {d.sources.filter((src, i, all) => all.findIndex((o) => o.url === src.url) === i).map((src) => (
                    <li key={src.url} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-faint">
                        {src.site} · {src.title}
                        {src.forever ? <span className="text-ok"> · {tr('Forever-Guide', 'Forever guide')}</span> : <span> · {tr('Classic-Guide, für Forever nicht geprüft', 'Classic guide, not checked for Forever')}</span>}
                      </span>
                      <button type="button" onClick={() => openExternal(src.url)} className="inline-flex shrink-0 items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[11px] text-muted hover:text-ink cursor-pointer" title={src.url}><ExternalLink className="size-3" />{tr('Quelle', 'Source')}</button>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11.5px] text-faint">{tr('Mobs, Koordinaten und Beute wurden beim Build gegen die Forever-Spawndaten aufgelöst; die Guide-Texte selbst sind nicht übernommen.', 'Mobs, coordinates and loot were resolved against the Forever spawn data at build time; guide texts are not copied.')}</p>
              </Panel>
            )}
            {profile && d.npcs.length > 0 && <XpPanel level={profile.level} mobs={d.npcs} />}
            {scored && (
              <Panel title={tr('Bewertung für dein Profil', 'Rating for your profile')}>
                <div className="grid gap-3 text-[12.5px]">
                  <div><div className="mb-1 font-semibold text-ok">{tr('Warum empfohlen?', 'Why recommended?')}</div><ul className="space-y-0.5 text-muted">{scored.why.map((t, i) => <li key={i}>• {t}</li>)}</ul></div>
                  {scored.whyNot.length > 0 && <div><div className="mb-1 font-semibold text-warn">{tr('Warum nicht?', 'Why not?')}</div><ul className="space-y-0.5 text-muted">{scored.whyNot.map((t, i) => <li key={i}>• {t}</li>)}</ul></div>}
                  <div><div className="mb-1 font-semibold text-info">{tr('Welche Daten fehlen?', 'What data is missing?')}</div><ul className="space-y-0.5 text-muted">{scored.missing.map((t, i) => <li key={i}>• {t}</li>)}</ul></div>
                </div>
              </Panel>
            )}
            <Panel title={tr('Ertrag (getrennte Qualitätsstufen)', 'Yield (separate quality levels)')}>
              <div className="grid grid-cols-2 gap-2">
                <Stat label={tr('A · Gemessen (Gold/h)', 'A · Measured (gold/h)')} value={kph ? tr('siehe Farmtracker', 'see farm tracker') : tr('keine Daten', 'no data')}
                  hint={kph ? `${kph.sessions} Sessions, ${Math.round(kph.minutes)} min, ${Math.round(kph.value)} Kills/h` : tr('Erst nach eigener Session mit Kills/Gold', 'Only after your own session with kills/gold')} />
                <Stat label={tr('B · Modell Händler/Kill', 'B · Model vendor/kill')} value={model ? formatCopper(model.vendorOnlyCopper) : '—'}
                  hint={model ? `${tr('Classic-Dropchancen', 'Classic drop rates')}${model.partial ? tr(' · Teilwert (unvollständig)', ' · partial value (incomplete)') : ''}` : tr('Keine Classic-Lootdaten', 'No Classic loot data')} tone={model?.partial ? 'warn' : undefined} />
                <Stat label={tr('B · Modell inkl. AH/Kill', 'B · Model incl. AH/kill')} value={model ? formatCopper(model.bestStrategyCopper) : '—'}
                  hint={tr(`max(Händler, AH-Median − ${cut} % Gebühr), nur aktuelle Preise`, `max(vendor, AH median − ${cut} % cut), current prices only`)} />
                <Stat label={tr('B · Kürschnern/Kill', 'B · Skinning/kill')} value={model && skinSkill != null ? formatCopper(model.skinningAhCopper) : '—'}
                  hint={skinSkill == null ? tr('Kein Kürschner', 'Not a skinner') : tr('nur Mobs, die du kürschnern kannst', 'only mobs you can skin')} />
              </div>
              <p className="mt-2 text-[11.5px] leading-snug text-faint">
                {tr('Gold/h wird nie aus AH-Daten allein konstruiert. Modellierte Gold/h = gemessene Kills/h × Wert/Kill', 'Gold/h is never built from AH data alone. Modeled gold/h = measured kills/h × value/kill')}
                {kph && model ? `: ≈ ${((kph.value * model.bestStrategyCopper) / 10_000).toFixed(1)} g/h ${tr('(Schätzung)', '(estimate)')}` : tr(' – benötigt eine gemessene Killrate.', ' – needs a measured kill rate.')}
                {' '}{tr('Min-Sofortkauf ist ein Angebotspreis, kein realisierter Verkauf.', 'Min buyout is an asking price, not a realised sale.')}
              </p>
              {firstQuote && <div className="mt-2 flex items-center gap-2 text-[11.5px] text-faint">{tr('Preise', 'Prices')}: {providerName(firstQuote.provider)} · {firstQuote.marketId} <Attribution quote={{ ...firstQuote, attributionUrl: firstQuote.provider === 'ahledger' ? 'https://ahledger.com' : firstQuote.attributionUrl }} /></div>}
              {quotes.error && <div className="mt-2"><ErrorBox title={tr('AH-Preise nicht verfügbar', 'AH prices unavailable')} error={quotes.error} /></div>}
              {!market.marketId && <p className="mt-2 text-[12px] text-warn">{tr('Kein AH-Markt gewählt (Einstellungen → Preisquellen).', 'No AH market selected (Settings → price sources).')}</p>}
            </Panel>
          </div>
        </div>

        <SpotAerial d={d} />

        {d.npcs.length > 0 && (
          <Panel title={`Mobs (${d.npcs.length})`} bodyClass="p-0">
            <table className="w-full text-[12.5px]">
              <thead className="text-left text-[11px] uppercase tracking-wide text-faint">
                <tr className="border-b border-line">
                  {['NPC', 'ID', 'Level', profile ? tr(`XP/Kill (L${profile.level})`, `XP/kill (L${profile.level})`) : 'XP/Kill', tr('Klasse', 'Class'), tr('Typ', 'Type'), tr('Kürschnern', 'Skinning'), tr('Münzen', 'Coins'), 'Spawns', tr('Quellen', 'Sources')].map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {d.npcs.map((n) => (
                  <tr key={n.id} className="border-b border-line/50">
                    <td className="px-3 py-1.5"><span className="flex items-center gap-2"><CreaturePortrait displayIds={n.displayIds} name={nm(n)} size={28} /><NpcName id={n.id} nameDe={n.nameDe} nameEn={n.nameEn} /></span></td>
                    <td className="px-3 py-1.5 num text-faint">{n.id}</td>
                    <td className="px-3 py-1.5 num">{n.levelMin}–{n.levelMax}</td>
                    <td className="px-3 py-1.5 num text-info">{profile && n.levelMin != null ? (() => { const [lo, hi] = killXpRange(profile.level, n.levelMin, n.levelMax ?? n.levelMin, { rank: n.rank, xpMult: n.xpMult }); return hi === 0 ? <span className="text-faint">{tr('0 (grau)', '0 (gray)')}</span> : lo === hi ? num(lo) : `${num(lo)}–${num(hi)}`; })() : '—'}</td>
                    <td className="px-3 py-1.5">{classificationLabel(n.classification) ?? '?'}</td>
                    <td className="px-3 py-1.5 text-muted">{n.creatureType ?? tr('unbekannt', 'unknown')}</td>
                    <td className="px-3 py-1.5">{n.canSkin === 1 ? <span className={skinSkill != null && n.skinMin != null && skinSkill >= n.skinMin ? 'text-ok' : 'text-warn'}>{tr('ab', 'from')} {n.skinMin}–{n.skinMax}</span> : n.canSkin === 0 ? <span className="text-faint">{tr('nein', 'no')}</span> : <span className="text-faint">{tr('unbekannt', 'unknown')}</span>}</td>
                    <td className="px-3 py-1.5 num text-muted">{n.maxCoin ? `${formatCopper(n.minCoin)}–${formatCopper(n.maxCoin)}` : n.inClassic ? '—' : '?'}</td>
                    <td className="px-3 py-1.5 num">{n.spawns}</td>
                    <td className="px-3 py-1.5"><span className="inline-flex gap-1"><SourceBadge source={n.srcCore} />{n.srcCombat && <SourceBadge source={n.srcCombat} />}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-3 py-2 text-[11.5px] text-faint">{tr('Respawnzeiten stehen – soweit Guides sie berichten – im Farm-Guide oben; Angriffstyp ist nicht belegt.', 'Respawn times – where guides report them – are in the farm guide above; attack type is not documented.')}</p>
          </Panel>
        )}

        <Panel title={tr('Beute – getrennt nach Quelle (Kill / Kürschnern / Knoten / Angeln / Quest)', 'Loot – split by source (kill / skinning / nodes / fishing / quest)')} actions={market.marketId && <span className="text-[11.5px] text-faint">AH: {providerName(market.provider)} · {market.marketId}</span>}>
          <LootTables rows={allLoot} quotes={quotes.data ?? []} quotesLoading={quotes.isLoading && quotes.fetchStatus !== 'idle'} quotesError={!!quotes.error} onPick={setPick} />
        </Panel>

        <RareCalculator pick={pick} />
        <p className="pb-4 text-[11.5px] text-faint">
          {tr('Datenstand: Spawns/NPCs QuestieDB Forever; Dropchancen, Kürschnerbarkeit, Händlerpreise cmangos classic-db (Classic-Fallback); Skillgrenzen Classic-Regeln.', 'Data: spawns/NPCs QuestieDB Forever; drop rates, skinnability, vendor prices cmangos classic-db (Classic fallback); skill thresholds Classic rules.')}
          {' '}{tr('Siehe', 'See')} <Link to="/sources" className="text-gold hover:underline">{tr('Datenquellen', 'Data sources')}</Link>.
        </p>
      </div>
    </div>
  );
}

/** Nearest flight master, repair, innkeeper and vendor of the own faction in the spot's zone (straight line from the spot centre). */
function NearestServicesPanel({ list, zoneName }: { list: NearestService[]; zoneName: string }) {
  return (
    <Panel title={tr('Nächste Dienste in der Zone', 'Nearest services in the zone')}>
      <ul className="space-y-1.5 text-[12.5px]">
        {list.map((n) => {
          const way = waypoint(n.x, n.y, zoneName);
          return (
            <li key={n.kind} className="flex items-center gap-2">
              <span className="grid size-5 shrink-0 place-items-center rounded border text-[11px] font-bold" style={{ color: SERVICE_COLOR(n.kind), borderColor: SERVICE_COLOR(n.kind) }}>{SERVICE_GLYPH[n.kind]}</span>
              <span className="w-24 shrink-0 text-faint">{serviceLabel(n.kind)}</span>
              <Link to={`/mobs/${n.npcId}`} className="min-w-0 flex-1 truncate text-ink hover:text-gold" title={n.subName ?? undefined}>{n.name}{n.subName ? <span className="text-faint"> · {n.subName}</span> : null}</Link>
              <button type="button" onClick={() => copyText(way)} title={way} className="inline-flex shrink-0 items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[11px] text-muted hover:text-ink cursor-pointer">
                <Copy className="size-3" /> {n.x.toFixed(0)}, {n.y.toFixed(0)}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11.5px] text-faint">{tr('Nur NPCs deiner Fraktion in derselben Zone, Luftlinie vom Spot-Mittelpunkt. Quelle: QuestieDB-Forever-NPC-Flags. Andere Zonen und Flugrouten sind nicht berücksichtigt.', 'Only NPCs of your faction in the same zone, straight line from the spot centre. Source: QuestieDB Forever NPC flags. Other zones and flight routes are not considered.')}</p>
    </Panel>
  );
}

function RareCalculator({ pick }: { pick: LootRow | null }) {
  const [n, setN] = useState(500);
  const [custom, setCustom] = useState('');
  const p = custom !== '' ? Number(custom.replace(',', '.')) / 100 : pick?.rate ?? null;
  const valid = p != null && Number.isFinite(p) && p >= 0 && p <= 1;
  const chance = valid ? chanceAtLeastOne(p, n) : null;
  const exp = valid ? expectedKills(p) : null;
  const k90 = valid ? killsForConfidence(p, 0.9) : null;
  return (
    <Panel title={tr('Rare-Drop-Rechner', 'Rare drop calculator')}>
      <div className="flex flex-wrap items-end gap-4 text-[12.5px]">
        <div className="text-muted">Item: {pick ? <span className="text-ink">{nm(pick)}</span> : tr('in der Loot-Tabelle anklicken', 'click one in the loot table')} {pick && <>(<Rate rate={pick.rate} />)</>}</div>
        <label className="flex flex-col gap-1 text-muted">{tr('Eigene Chance in %', 'Own chance in %')}<input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={tr('z. B. 0,1', 'e.g. 0.1')} className={`${inputCls} w-28`} /></label>
        <label className="flex flex-col gap-1 text-muted">Kills (n)<input type="number" min={0} value={n} onChange={(e) => setN(Math.max(0, Number(e.target.value)))} className={`${inputCls} w-28`} /></label>
        <div className="grid grid-cols-3 gap-2">
          <Stat label={tr('≥ 1 Drop nach n Kills', '≥ 1 drop after n kills')} value={chance != null ? pct(chance) : '—'} />
          <Stat label={tr('Erwartete Kills', 'Expected kills')} value={exp ? num(Math.round(exp)) : '—'} />
          <Stat label={tr('Kills für 90 %', 'Kills for 90 %')} value={k90 != null ? num(k90) : '—'} />
        </div>
      </div>
      <p className="mt-2 text-[11.5px] text-faint">{tr('1 − (1 − p)ⁿ. Ohne belegte Rate wird keine Zahl berechnet. Keine Garantie, besonders bei Classic-Raten und kleinen Stichproben.', '1 − (1 − p)ⁿ. No number is computed without a documented rate. No guarantee, especially with Classic rates and small samples.')}</p>
    </Panel>
  );
}
