// Dungeon farms: every researched dungeon farm in one list (not split by level) with an explanation, a station-by-station
// route through the dungeon and what to do on each run. Texts are own wording from the linked guides; times and gold/h are reported.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Castle, Clock, CopyPlus, DoorOpen, ExternalLink, Gem, ListChecks, Play, RotateCcw, Route, Shield, Skull, Users } from 'lucide-react';
import { Badge, Button, Chip, cx, Empty, ErrorBox, Panel, Spinner } from '@/components/ui';
import { ItemName, LevelRange, Rate, contextLabel } from '@/components/data';
import { CLASS_COLOR, ClassFit, FitStars, GuideList, PrepIcon, ReportedRates, SellIcon, StatusBadge } from '@/components/SpotGuide';
import { formatCopper } from '@/domain/money';
import { classLabel } from '@/components/ProfileBar';
import { api, errorText, openExternal, type DungeonFarm } from '@/services/tauri';
import { useActiveProfile, useMarketSelection } from '@/services/hooks';
import { CLASSES, type ClassId } from '@/domain/types';
import { getLang, nm, tr } from '@/i18n';

type ModeFilter = 'all' | 'solo' | 'group';
type GoalFilter = 'gold' | 'cloth' | 'skinning' | 'herbalism' | 'aoe';

const modeLabel = (m: DungeonFarm['farm']['mode']) =>
  m === 'solo' ? tr('Solo', 'Solo') : m === 'group' ? tr('Gruppe', 'Group') : tr('Solo & Gruppe', 'Solo & group');
const GOALS: { id: GoalFilter; label: () => string }[] = [
  { id: 'gold', label: () => 'Gold' },
  { id: 'cloth', label: () => tr('Stoff', 'Cloth') },
  { id: 'skinning', label: () => tr('Leder', 'Leather') },
  { id: 'herbalism', label: () => tr('Kräuter', 'Herbs') },
  { id: 'aoe', label: () => 'AoE' },
];

const text = (f: DungeonFarm) => f.farm[getLang()] ?? f.farm.en;
const guideText = (f: DungeonFarm) => (f.guide ? f.guide[getLang()] ?? f.guide.en : null);
const gph = (f: DungeonFarm) => guideText(f)?.gph ?? f.guide?.gph ?? null;
const KIND_LABEL: Record<NonNullable<DungeonFarm['farm']['kind']>, [string, string]> = {
  boss: ['Bossrun', 'Boss run'], trash: ['Trash-Farm', 'Trash farm'], stealth: ['Schleich-Route', 'Stealth route'], mixed: ['Bosse & Trash', 'Bosses & trash'],
};

export function DungeonFarmsPage() {
  const { profile } = useActiveProfile();
  const mine = (profile?.class ?? null) as ClassId | null;
  const [params, setParams] = useSearchParams();
  const q = useQuery({ queryKey: ['dungeonFarms'], queryFn: api.dungeonFarms, staleTime: Infinity });
  const [mode, setMode] = useState<ModeFilter>('all');
  const [goals, setGoals] = useState<GoalFilter[]>([]);
  const [forMe, setForMe] = useState(false);

  const list = useMemo(() => {
    let l = (q.data ?? []).filter((f) => mode === 'all' || f.farm.mode === mode || f.farm.mode === 'both');
    if (goals.length) l = l.filter((f) => goals.every((g) => f.tags.includes(g)));
    if (forMe && mine) l = [...l].sort((a, b) => (b.classFit?.[mine] ?? 0) - (a.classFit?.[mine] ?? 0));
    return l;
  }, [q.data, mode, goals, forMe, mine]);
  const selId = params.get('farm');
  const sel = list.find((f) => f.spotId === selId) ?? list[0] ?? null;

  if (q.isLoading) return <div className="p-6"><Spinner /></div>;
  if (q.error) return <div className="p-6"><ErrorBox error={q.error} /></div>;

  return (
    <div className="flex h-full">
      <aside className="flex w-[390px] shrink-0 flex-col border-r border-line">
        <div className="space-y-2 border-b border-line p-3">
          <div className="flex items-center gap-2">
            <Castle className="size-5 text-gold" />
            <h1 className="font-display text-[18px] font-semibold text-ink">{tr('Dungeonfarmen', 'Dungeon farms')}</h1>
            <span className="ml-auto num text-[12px] text-faint">{list.length}/{q.data?.length ?? 0}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'solo', 'group'] as ModeFilter[]).map((m) => (
              <Chip key={m} active={mode === m} onClick={() => setMode(m)}>{m === 'all' ? tr('Alle', 'All') : m === 'solo' ? 'Solo' : tr('Gruppe', 'Group')}</Chip>
            ))}
            {mine && <Chip tone="info" active={forMe} onClick={() => setForMe(!forMe)} title={tr('Nach Eignung deiner Klasse sortieren', 'Sort by how well your class fits')}>{tr('Für', 'For')} {classLabel(mine)}</Chip>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GOALS.map((g) => (
              <Chip key={g.id} active={goals.includes(g.id)} onClick={() => setGoals((x) => (x.includes(g.id) ? x.filter((y) => y !== g.id) : [...x, g.id]))}>{g.label()}</Chip>
            ))}
          </div>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto p-2">
          {list.length === 0 && <li className="p-3 text-[12.5px] text-faint">{tr('Keine Dungeonfarm passt zu den Filtern.', 'No dungeon farm matches the filters.')}</li>}
          {list.map((f) => {
            const t = text(f);
            const active = sel?.spotId === f.spotId;
            return (
              <li key={f.spotId}>
                <button type="button" onClick={() => setParams({ farm: f.spotId })}
                  className={cx('mb-1.5 w-full rounded-lg border px-3 py-2 text-left cursor-pointer transition-colors', active ? 'border-gold/50 bg-gold/[0.08]' : 'border-line bg-panel-2/40 hover:border-line-2 hover:bg-panel-3')}>
                  <div className={cx('text-[13px] font-semibold', active ? 'text-gold-2' : 'text-ink')}>{t.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-faint">
                    <span>{nm(f.zone)}</span>
                    {f.levelMin != null && <span>· Mobs <LevelRange min={f.levelMin} max={f.levelMax} /></span>}
                    <span>· {modeLabel(f.farm.mode)}</span>
                    {f.farm.run && <span>· {f.farm.run}</span>}
                    {f.farm.kind && <span>· {tr(...KIND_LABEL[f.farm.kind])}</span>}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    {gph(f) && <span className="truncate text-[11.5px] text-gold/90">{gph(f)}</span>}
                    {mine && f.classFit?.[mine] ? <span className="ml-auto shrink-0"><FitStars value={f.classFit[mine]!} color={CLASS_COLOR[mine]} /></span> : null}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
      <section className="min-w-0 flex-1 overflow-y-auto">
        {sel ? <FarmDetail f={sel} mine={mine} /> : <div className="p-6"><Empty>{tr('Links eine Dungeonfarm wählen.', 'Pick a dungeon farm on the left.')}</Empty></div>}
      </section>
    </div>
  );
}

function FarmDetail({ f, mine }: { f: DungeonFarm; mine: ClassId | null }) {
  const nav = useNavigate();
  const { profile } = useActiveProfile();
  const market = useMarketSelection();
  const [starting, setStarting] = useState(false);
  const t = text(f);
  const g = guideText(f);
  const todo = t.todo?.length ? t.todo : g?.steps ?? [];
  const prep = t.prep?.length ? t.prep : g?.prep;
  const sell = t.sell?.length ? t.sell : g?.sell;
  const rv = f.farm.runVendor;
  const risks = t.risks ?? g?.risks;
  const classes = CLASSES.filter((c) => g?.classes?.[c]).sort((a, b) => (a === mine ? -1 : b === mine ? 1 : (f.classFit?.[b] ?? 0) - (f.classFit?.[a] ?? 0)));
  const start = async () => {
    if (!profile) return;
    setStarting(true);
    try {
      await api.startSession(profile.id, f.spotId, market.provider, market.marketId);
      nav('/sessions');
    } catch (e) {
      alert(errorText(e));
    } finally {
      setStarting(false);
    }
  };
  const pack = g?.pack ?? f.guide?.pack;
  const levels = g?.levels ?? f.guide?.levels;

  return (
    <div className="mx-auto max-w-[1200px] space-y-4 p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[21px] font-semibold text-ink">{t.title}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge><Castle className="size-3" />{nm(f.zone)}</Badge>
            {levels && <Badge tone="info">{tr('Charakter', 'Character')} {levels}</Badge>}
            {f.levelMin != null && <Badge>Mobs <LevelRange min={f.levelMin} max={f.levelMax} /></Badge>}
            <Badge tone={f.farm.mode === 'group' ? 'warn' : 'ok'}><Users className="size-3" />{modeLabel(f.farm.mode)}</Badge>
            {f.farm.run && <Badge><Clock className="size-3" />{tr('pro Run', 'per run')} {f.farm.run}</Badge>}
            {pack && <Badge tone="warn">{tr('Pull', 'Pull')}: {pack}</Badge>}
            {gph(f) && <Badge tone="gold" title={tr('Von Guides/Spielern berichtet, nicht gemessen', 'Reported by guides/players, not measured')}>{gph(f)}</Badge>}
            {f.farm.kind && <Badge tone="info"><Skull className="size-3" />{tr(...KIND_LABEL[f.farm.kind])}</Badge>}
            <StatusBadge status={f.guide?.status} />
            {f.hasElite ? <Badge tone="bad">Elite</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => nav(`/spots/${encodeURIComponent(f.spotId)}`)}>{tr('Mobs & Beute', 'Mobs & loot')}</Button>
          <Button onClick={() => nav(`/my-spots/new?from=${encodeURIComponent(f.spotId)}`)} title={tr('Als Vorlage für einen eigenen Spot', 'Use as template for your own spot')}><CopyPlus className="size-4" /></Button>
          <Button variant="primary" busy={starting} onClick={start}><Play className="size-4" /> {tr('Session starten', 'Start session')}</Button>
        </div>
      </div>

      <Panel>
        <p className="text-[13.5px] leading-relaxed text-ink">{t.about}</p>
        {(prep?.length || sell?.length) ? (
          <div className="mt-3 grid gap-4 border-t border-line pt-3 md:grid-cols-2">
            <GuideList items={prep} title={tr('Vorbereitung (einmalig)', 'Preparation (once)')} icon={PrepIcon} />
            <GuideList items={sell} title={tr('Beute verwerten', 'What to do with the loot')} icon={SellIcon} />
          </div>
        ) : null}
        {rv && (
          <p className="mt-3 text-[12px] text-muted" title={tr('Modell: Münzen + Händlerwert aller Drops der Bosse mit Classic-Dropchancen. Auktionshaus, Entzaubern und Truhen sind nicht enthalten.', 'Model: coin + vendor value of every boss drop at Classic drop rates. Auction house, disenchanting and chests are not included.')}>
            {tr('Händlerwert der Bossbeute pro Run (Modell)', 'Vendor value of the boss loot per run (model)')}: <span className="num font-semibold text-gold-2">≈ {formatCopper(rv.copper, { compact: true })}</span>
            <span className="text-faint"> · {tr(`${rv.bosses} von ${rv.of} Bossen mit Daten`, `${rv.bosses} of ${rv.of} bosses with data`)}{rv.partial ? tr(' · unvollständig', ' · partial') : ''} · {tr('ohne Auktionshaus/Entzaubern', 'without auction house/disenchanting')}</span>
          </p>
        )}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={<span className="inline-flex items-center gap-1.5"><Route className="size-4 text-gold" />{tr('Route durch die Instanz', 'Route through the dungeon')}</span>}>
          <DungeonRoute steps={t.route} />
          <p className="mt-2 text-[11px] text-faint">{tr('Stationen nach dem Classic-Aufbau der Instanz; in Instanzen gibt es keine Spawnkoordinaten, daher keine Karte.', 'Stations follow the Classic dungeon layout; instances have no spawn coordinates, so there is no map.')}</p>
        </Panel>
        <Panel title={<span className="inline-flex items-center gap-1.5"><ListChecks className="size-4 text-gold" />{tr('Was du tun musst', 'What to do')}</span>}>
          {todo.length ? (
            <ol className="space-y-1.5 text-[12.5px] text-muted">
              {todo.map((st, i) => (
                <li key={i} className="flex gap-2"><span className="mt-[1px] grid size-[18px] shrink-0 place-items-center rounded-full bg-gold/15 text-[10.5px] font-bold text-gold-2">{i + 1}</span><span>{st}</span></li>
              ))}
            </ol>
          ) : <p className="text-[12.5px] text-faint">{tr('Keine Schrittliste vorhanden.', 'No step list available.')}</p>}
          {risks && <p className="mt-3 flex gap-1.5 text-[12.5px] text-warn"><Shield className="mt-0.5 size-3.5 shrink-0" /><span><b>{tr('Achtung: ', 'Watch out: ')}</b>{risks}</span></p>}
          {g?.forever && <p className="mt-2 rounded-lg border border-info/30 bg-info/[0.06] px-2.5 py-1.5 text-[12.5px] text-info"><b>WoW Forever: </b>{g.forever}</p>}
          {f.guide?.reports?.length ? <div className="mt-3"><ReportedRates reports={f.guide.reports} /></div> : null}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {(classes.length > 0 || Object.keys(f.classFit ?? {}).length > 0) && (
          <Panel title={tr('Welche Klasse passt?', 'Which class fits?')}>
            {Object.keys(f.classFit ?? {}).length > 0 && <ClassFit fit={f.classFit} mine={mine} />}
            {classes.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {classes.map((c) => (
                  <div key={c} className={cx('rounded-lg border px-2.5 py-1.5 text-[12.5px]', c === mine ? 'border-gold/50 bg-gold/[0.07]' : 'border-line bg-panel-2/50')}>
                    <span className="font-semibold" style={{ color: CLASS_COLOR[c] }}>{classLabel(c)}: </span><span className="text-muted">{g!.classes![c]}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        )}
        <Panel title={<span className="inline-flex items-center gap-1.5"><Gem className="size-4 text-gold" />{tr('Hauptdrops', 'Main drops')}</span>}
          actions={<Link to={`/spots/${encodeURIComponent(f.spotId)}`} className="text-[11.5px] text-gold hover:underline">{tr('alle Beute & Preise', 'all loot & prices')} →</Link>}>
          {f.items.length ? (
            <ul className="space-y-1 text-[12.5px]">
              {f.items.map((it) => (
                <li key={`${it.itemId}-${it.context}`} className="flex items-center gap-2">
                  <ItemName id={it.itemId} nameDe={it.nameDe} nameEn={it.nameEn} quality={it.quality} className="min-w-0 flex-1 truncate" />
                  <span className="text-[11px] text-faint">{contextLabel(it.context)}</span>
                  <span className="w-14 text-right"><Rate rate={it.rate} /></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[12.5px] text-faint">{tr('Keine Drops in den Daten (beschworene Mobs fehlen in den Spawndaten).', 'No drops in the data (summoned mobs are missing from the spawn data).')}</p>}
          <p className="mt-2 text-[11px] text-faint">{tr(`${f.npcCount} Mobtypen · spawn-gewichtete Classic-Dropchancen`, `${f.npcCount} mob types · spawn-weighted Classic drop rates`)}</p>
        </Panel>
      </div>

      {f.sources.length > 0 && (
        <Panel title={tr('Quellen', 'Sources')}>
          <ul className="space-y-1 text-[12px]">
            {f.sources.map((s) => (
              <li key={s.url} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-faint">{s.site} · {s.title}{s.forever ? <span className="text-ok"> · {tr('Forever-Guide', 'Forever guide')}</span> : <span> · {tr('Classic-Guide', 'Classic guide')}</span>}</span>
                <button type="button" onClick={() => openExternal(s.url)} className="inline-flex shrink-0 items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[11px] text-muted hover:text-ink cursor-pointer" title={s.url}><ExternalLink className="size-3" />{tr('Quelle', 'Source')}</button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-faint">{tr('Zusammengefasst in eigenen Worten; Zeiten und Gold/h sind Berichte, keine Messungen – Forever wird laufend gepatcht. Instanzlimit: 5 Betretungen pro Stunde.', 'Summarised in own words; times and gold/h are reports, not measurements – Forever is patched continuously. Instance cap: 5 entries per hour.')}</p>
        </Panel>
      )}
    </div>
  );
}

/** Numbered station timeline: entrance first, reset last. */
export function DungeonRoute({ steps }: { steps: string[] }) {
  return (
    <ol className="relative space-y-2.5 pl-1">
      <span aria-hidden className="absolute bottom-3 left-[13px] top-3 w-px bg-gold/25" />
      {steps.map((st, i) => {
        const first = i === 0;
        const last = i === steps.length - 1;
        return (
          <li key={i} className="relative flex gap-3 text-[12.5px]">
            <span className={cx('z-[1] grid size-[22px] shrink-0 place-items-center rounded-full border text-[10.5px] font-bold', first || last ? 'border-gold bg-panel text-gold' : 'border-gold/40 bg-panel text-gold-2')}>
              {first ? <DoorOpen className="size-3" /> : last ? <RotateCcw className="size-3" /> : i}
            </span>
            <span className={cx('pt-0.5', first || last ? 'text-ink' : 'text-muted')}>{st}</span>
          </li>
        );
      })}
    </ol>
  );
}
