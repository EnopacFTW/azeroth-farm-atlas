// Detailed farm guide of a community spot: how to pull it, pack size, respawn, class-by-class notes, risks and
// WoW Forever specifics. Texts are own wording summarised from the linked guides; figures are reported, not measured.
import { BookOpen, Flame, Shield, Swords, Timer, Users } from 'lucide-react';
import type { ClassId, SpotGuide } from '@/domain/types';
import { CLASSES } from '@/domain/types';
import { getLang, tr } from '@/i18n';
import { classLabel } from './ProfileBar';
import { Badge, cx, Panel } from './ui';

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
              </div>
              <p className="text-[13px] leading-relaxed text-ink">{t.how}</p>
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
              {t.risks && <p className="flex gap-1.5 text-[12.5px] text-warn"><Shield className="mt-0.5 size-3.5 shrink-0" /><span><b>{tr('Achtung: ', 'Watch out: ')}</b>{t.risks}</span></p>}
              {t.forever && <p className="rounded-lg border border-info/30 bg-info/[0.06] px-2.5 py-1.5 text-[12.5px] text-info"><b>WoW Forever: </b>{t.forever}</p>}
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
