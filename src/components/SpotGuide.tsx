// Detailed farm guide of a community spot: how to pull it, pack size, respawn, class-by-class notes, risks and
// WoW Forever specifics. Texts are own wording summarised from the linked guides; figures are reported, not measured.
import type { ReactNode } from 'react';
import { BookOpen, Coins, ExternalLink, Flame, PackageCheck, Shield, Swords, Timer, TrendingUp, Users } from 'lucide-react';
import type { ClassId, ReportedRate, ResearchStatus, SpotGuide } from '@/domain/types';
import { CLASSES } from '@/domain/types';
import { getLang, tr } from '@/i18n';
import { openExternal } from '@/services/tauri';
import { classLabel } from './ProfileBar';
import { Badge, cx, Panel } from './ui';

const STATUS: Record<ResearchStatus, { tone: 'ok' | 'warn' | 'bad' | 'info' | 'gold' | 'neutral'; de: string; en: string; tipDe: string; tipEn: string }> = {
  creator: { tone: 'gold', de: 'Creator-Bericht', en: 'Creator report', tipDe: 'Von einem Content-Creator in Forever gezeigt oder berichtet, nicht von uns nachgespielt.', tipEn: 'Shown or reported in Forever by a content creator, not reproduced by us.' },
  forever: { tone: 'ok', de: 'Forever-Guide', en: 'Forever guide', tipDe: 'Steht in einem Guide für WoW Forever.', tipEn: 'Listed in a WoW Forever guide.' },
  pre_tuning: { tone: 'warn', de: 'vor dem Tuning', en: 'pre-tuning', tipDe: 'Bericht von vor einer Forever-Anpassung – kann heute weniger bringen.', tipEn: 'Reported before a Forever tuning pass – may pay less today.' },
  conflicting: { tone: 'warn', de: 'widersprüchlich', en: 'conflicting', tipDe: 'Die Quellen widersprechen sich (z. B. hoher Wert vs. „abgeschwächt“).', tipEn: 'Sources disagree (e.g. a high rate vs. "nerfed").' },
  unconfirmed: { tone: 'neutral', de: 'unbestätigt', en: 'unconfirmed', tipDe: 'Nur ein Hinweis auf Mobs oder Ort, keine bestätigte Route.', tipEn: 'Only a mob or place lead, no confirmed route.' },
  classic: { tone: 'info', de: 'Classic-Kandidat', en: 'Classic candidate', tipDe: 'Aus Classic bekannt; in Forever noch nicht bestätigt.', tipEn: 'Known from Classic; not confirmed in Forever yet.' },
  nerfed: { tone: 'bad', de: 'abgeschwächt', en: 'nerfed', tipDe: 'Laut Quellen in Forever abgeschwächt.', tipEn: 'Reported as nerfed in Forever.' },
};

/** Who reported the farm and whether it still holds in Forever. */
export function StatusBadge({ status }: { status?: ResearchStatus | null }) {
  const s = status ? STATUS[status] : null;
  if (!s) return null;
  return <Badge tone={s.tone} title={tr(s.tipDe, s.tipEn)}>{tr(s.de, s.en)}</Badge>;
}

const KIND: Record<ReportedRate['kind'], [string, string]> = {
  measured: ['Ø eines Creators', 'creator average'],
  claim: ['Creator-Angabe', 'creator claim'],
  peak: ['beste Stunde', 'best hour'],
  guide: ['Guide-Schätzung', 'guide estimate'],
  estimate: ['Verzeichnis/Modell', 'directory/model'],
  player: ['Spielerbericht', 'player report'],
  historical: ['historisch', 'historical'],
};
const SPEC_DE: Record<string, string> = {
  'Frost Mage': 'Frost-Magier', 'Protection Paladin': 'Schutz-Paladin', 'Retribution Paladin': 'Vergeltungs-Paladin',
  'Feral Druid': 'Wilder Druide', 'Affliction/Demonology Warlock': 'Gebrechen/Dämonologie-Hexenmeister', 'Shadow Priest': 'Schattenpriester',
  'Fury Warrior': 'Furor-Krieger', 'Protection Warrior': 'Schutz-Krieger', 'Hunter MM/Survival': 'Jäger (Treffsicherheit/Überleben)',
  'Hunter BM': 'Jäger (Tierherrschaft)', 'Hunter': 'Jäger', 'Rogue': 'Schurke', 'Enhancement Shaman': 'Verstärkungs-Schamane',
};
const fmtG = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', getLang() === 'de' ? ',' : '.'));
const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Every gold/hour figure the research found, with its kind (average, claim, best hour …), specs, date and source. */
export function ReportedRates({ reports }: { reports?: ReportedRate[] }) {
  if (!reports?.length) return null;
  const order: ReportedRate['kind'][] = ['measured', 'claim', 'guide', 'player', 'peak', 'estimate', 'historical'];
  const list = [...reports].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint"><TrendingUp className="size-3.5" />{tr('Berichtete Erträge', 'Reported rates')}</div>
      <ul className="space-y-1 text-[12px]">
        {list.map((r, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border border-line bg-panel-2/40 px-2 py-1">
            <span className={cx('num font-semibold', r.kind === 'peak' || r.kind === 'historical' ? 'text-muted' : 'text-gold-2')}>{r.g.map(fmtG).join('–')} g/h</span>
            <span className="text-faint">{tr(...KIND[r.kind])}{r.hours ? ` · ${fmtG(r.hours)} h` : ''}</span>
            {r.specs.length > 0 && <span className="text-muted">{r.specs.map((s) => (getLang() === 'de' ? SPEC_DE[s] ?? s : s)).join(', ')}</span>}
            {r.date && <span className="text-faint">{fmtDate(r.date)}</span>}
            {r.url && (
              <button type="button" onClick={() => openExternal(r.url!)} title={r.url} className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink cursor-pointer">
                <ExternalLink className="size-3" />{r.site ?? tr('Quelle', 'Source')}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-faint">{tr('Angaben der Quellen, nicht von uns gemessen; beste Stunden und historische Werte zählen nicht zur Spanne oben.', 'Figures as the sources state them, not measured by us; best hours and historical figures are left out of the range above.')}</p>
    </div>
  );
}

/** Short titled bullet list (preparation, what to sell). */
export function GuideList({ items, title, icon }: { items?: string[]; title: string; icon: ReactNode }) {
  if (!items?.length) return null;
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint">{icon}{title}</div>
      <ul className="space-y-1 text-[12.5px] text-muted">
        {items.map((it, i) => <li key={i} className="flex gap-2"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-gold/60" /><span>{it}</span></li>)}
      </ul>
    </div>
  );
}
export const PrepIcon = <PackageCheck className="size-3.5" />;
export const SellIcon = <Coins className="size-3.5" />;

export const CLASS_COLOR: Record<ClassId, string> = {
  warrior: '#c69b6d', paladin: '#f48cba', hunter: '#aad372', rogue: '#fff468', priest: '#ffffff', shaman: '#0070dd',
  mage: '#3fc7eb', warlock: '#8788ee', druid: '#ff7c0a',
};

const FIT_LABEL: [string, string][] = [
  ['', ''], ['möglich', 'possible'], ['ok', 'ok'], ['gut', 'good'], ['sehr gut', 'very good'], ['ideal', 'ideal'],
];

export function FitStars({ value, color }: { value: number; color?: string }) {
  return (
    <span className="inline-flex gap-[2px]" title={`${value}/5 · ${tr(...FIT_LABEL[value] as [string, string])}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="block h-2 w-3 rounded-sm" style={{ background: i <= value ? color ?? '#e2b85c' : 'rgb(255 255 255 / .1)' }} />
      ))}
    </span>
  );
}

/** Class suitability bars, the profile's class first. */
export function ClassFit({ fit, mine, compact }: { fit: Partial<Record<ClassId, number>>; mine?: ClassId | null; compact?: boolean }) {
  const list = CLASSES.filter((c) => fit[c]).sort((a, b) => (a === mine ? -1 : b === mine ? 1 : (fit[b] ?? 0) - (fit[a] ?? 0)));
  if (!list.length) return null;
  return (
    <div className={cx('grid gap-x-4 gap-y-1', compact ? 'grid-cols-1' : 'grid-cols-2')}>
      {list.map((c) => (
        <div key={c} className={cx('flex items-center justify-between gap-2 rounded px-1.5 py-0.5 text-[12px]', c === mine && 'bg-gold/10 ring-1 ring-gold/40')}>
          <span style={{ color: CLASS_COLOR[c] }} className="font-semibold">{classLabel(c)}</span>
          <span className="flex items-center gap-1.5 text-faint">{tr(...FIT_LABEL[fit[c]!] as [string, string])} <FitStars value={fit[c]!} color={CLASS_COLOR[c]} /></span>
        </div>
      ))}
    </div>
  );
}

export function SpotGuidePanel({ guides, fit, mine }: { guides: SpotGuide[]; fit?: Partial<Record<ClassId, number>>; mine?: ClassId | null }) {
  if (!guides.length && !fit) return null;
  const lang = getLang();
  return (
    <Panel title={<span className="inline-flex items-center gap-1.5"><BookOpen className="size-4 text-gold" />{tr('Farm-Guide: so farmst du hier', 'Farm guide: how to farm here')}</span>}>
      <div className="space-y-4">
        {guides.map((g, gi) => {
          const t = g[lang] ?? g.en;
          const classes = CLASSES.filter((c) => t.classes?.[c]).sort((a, b) => (a === mine ? -1 : b === mine ? 1 : (fit?.[b] ?? 0) - (fit?.[a] ?? 0)));
          return (
            <div key={gi} className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(t.levels ?? g.levels) && <Badge tone="info"><Swords className="size-3" />{tr('Level', 'Level')} {t.levels ?? g.levels}</Badge>}
                {(t.pack ?? g.pack) && <Badge tone="warn"><Flame className="size-3" />{tr('Pull-Größe', 'Pull size')} {t.pack ?? g.pack}</Badge>}
                {(t.respawn ?? g.respawn) && <Badge><Timer className="size-3" />Respawn {t.respawn ?? g.respawn}</Badge>}
                {(t.gph ?? g.gph) && <Badge tone="gold" title={tr('Von Guides/Spielern berichtet, nicht gemessen', 'Reported by guides/players, not measured')}>{t.gph ?? g.gph}</Badge>}
                <StatusBadge status={g.status} />
              </div>
              <p className="text-[13px] leading-relaxed text-ink">{t.how}</p>
              <GuideList items={t.prep} title={tr('Vorbereitung', 'Preparation')} icon={PrepIcon} />
              {t.steps && t.steps.length > 0 && (
                <ol className="space-y-1 pl-0 text-[12.5px] text-muted">
                  {t.steps.map((st, i) => (
                    <li key={i} className="flex gap-2"><span className="mt-[1px] grid size-[18px] shrink-0 place-items-center rounded-full bg-gold/15 text-[10.5px] font-bold text-gold-2">{i + 1}</span><span>{st}</span></li>
                  ))}
                </ol>
              )}
              {classes.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint"><Users className="size-3.5" />{tr('Je Klasse', 'Per class')}</div>
                  {classes.map((c) => (
                    <div key={c} className={cx('rounded-lg border px-2.5 py-1.5 text-[12.5px]', c === mine ? 'border-gold/50 bg-gold/[0.07]' : 'border-line bg-panel-2/50')}>
                      <div className="mb-0.5 flex items-center justify-between gap-2">
                        <span className="font-semibold" style={{ color: CLASS_COLOR[c] }}>{classLabel(c)}{c === mine ? tr(' · deine Klasse', ' · your class') : ''}</span>
                        {fit?.[c] ? <FitStars value={fit[c]!} color={CLASS_COLOR[c]} /> : null}
                      </div>
                      <div className="text-muted">{t.classes![c]}</div>
                    </div>
                  ))}
                </div>
              )}
              <GuideList items={t.sell} title={tr('Beute verwerten', 'What to do with the loot')} icon={SellIcon} />
              {t.risks && <p className="flex gap-1.5 text-[12.5px] text-warn"><Shield className="mt-0.5 size-3.5 shrink-0" /><span><b>{tr('Achtung: ', 'Watch out: ')}</b>{t.risks}</span></p>}
              {t.forever && <p className="rounded-lg border border-info/30 bg-info/[0.06] px-2.5 py-1.5 text-[12.5px] text-info"><b>WoW Forever: </b>{t.forever}</p>}
              <ReportedRates reports={g.reports} />
            </div>
          );
        })}
        {fit && Object.keys(fit).length > 0 && (
          <div>
            <div className="mb-1 text-[11.5px] font-semibold uppercase tracking-wide text-faint">{tr('Klassen-Eignung laut Guides', 'Class suitability per the guides')}</div>
            <ClassFit fit={fit} mine={mine} />
          </div>
        )}
        <p className="text-[11px] text-faint">{tr('Zusammengefasst in eigenen Worten aus den verlinkten Guides; Gold/h und Respawn sind Berichte, keine Messungen – Forever wird laufend gepatcht.', 'Summarised in own words from the linked guides; gold/h and respawn are reports, not measurements – Forever is patched continuously.')}</p>
      </div>
    </Panel>
  );
}
