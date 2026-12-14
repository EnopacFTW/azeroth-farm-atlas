// Class farming guides: per class AoE strength, key spells, spec, Forever changes and the best researched spots.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookOpen, Flame, MapPin, Shield, Sparkles, User } from 'lucide-react';
import { CLASSES, type ClassId } from '@/domain/types';
import { AOE_MECHANICS, CLASS_GUIDES, type FarmRef, type T } from '@/data/classGuides';
import { CLASS_COLOR, FitStars } from '@/components/SpotGuide';
import { classLabel } from '@/components/ProfileBar';
import { Badge, cx, Panel } from '@/components/ui';
import { useActiveProfile } from '@/services/hooks';
import { tr } from '@/i18n';

const t = (x: T) => tr(x[0], x[1]);

function FarmList({ list }: { list: FarmRef[] }) {
  return (
    <ul className="divide-y divide-line/60">
      {list.map((f) => (
        <li key={f.spot} className="flex items-center gap-3 py-1.5 text-[12.5px]">
          <MapPin className="size-3.5 shrink-0 text-gold/70" />
          <Link to={`/spots/${encodeURIComponent(`community:${f.spot}`)}`} className="min-w-0 flex-1 truncate text-ink hover:text-gold">{t(f.label)}</Link>
          {f.note && <span className="hidden text-faint lg:inline">{t(f.note)}</span>}
          <Badge>{tr('Stufe', 'Level')} {f.levels}</Badge>
          {f.gph && <Badge tone="gold" title={tr('Von Guides/Spielern gemeldet, nicht gemessen', 'Reported by guides/players, not measured')}>{f.gph} g/h</Badge>}
        </li>
      ))}
    </ul>
  );
}

export function ClassGuidesPage() {
  const { profile } = useActiveProfile();
  const [cls, setCls] = useState<ClassId>((profile?.class as ClassId) ?? 'mage');
  const g = CLASS_GUIDES[cls];
  const color = CLASS_COLOR[cls];
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1300px] space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-[20px] font-semibold">{tr('Klassen-Farmguides', 'Class farming guides')}</h1>
            <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">
              {tr(
                'Wie jede Klasse in WoW Forever farmt – mit Fokus auf AoE. Zusammengefasst aus den verlinkten Forever-Guides und Spielerberichten; Gold/h-Werte sind gemeldet, nicht gemessen.',
                'How each class farms in WoW Forever – with a focus on AoE. Summarised from the linked Forever guides and player reports; gold/h figures are reported, not measured.',
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={tr('Klasse wählen', 'Choose class')}>
          {[...CLASSES].sort((a, b) => CLASS_GUIDES[b].aoe - CLASS_GUIDES[a].aoe).map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={c === cls}
              onClick={() => setCls(c)}
              className={cx('flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12.5px] transition-colors', c === cls ? 'bg-white/[0.06]' : 'border-line/70 hover:bg-white/[0.03]')}
              style={c === cls ? { borderColor: `${CLASS_COLOR[c]}aa` } : undefined}
            >
              <span className="font-semibold" style={{ color: CLASS_COLOR[c] }}>{classLabel(c)}</span>
              {c === profile?.class && <User className="size-3 text-gold" aria-label={tr('deine Klasse', 'your class')} />}
              <span className="flex items-center gap-1 text-faint"><Flame className="size-3" />{CLASS_GUIDES[c].aoe}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <Panel title={<span className="flex items-center gap-2"><span style={{ color }}>{classLabel(cls)}</span><span className="text-faint">·</span>{t(g.role)}</span>}>
              <div className="mb-3 flex flex-wrap gap-4 text-[12px] text-muted">
                <span className="flex items-center gap-2"><Flame className="size-3.5 text-warn" /> AoE <FitStars value={g.aoe} color={color} /></span>
                <span className="flex items-center gap-2"><Shield className="size-3.5 text-info" /> Solo <FitStars value={g.solo} color={color} /></span>
              </div>
              <p className="text-[13px] leading-relaxed text-ink/90">{t(g.summary)}</p>
            </Panel>

            <Panel title={tr('Gold-Farmen mit 60', 'Gold farming at 60')}><FarmList list={g.endgame} /></Panel>
            <Panel title={tr('AoE- und Level-Spots nach Stufe', 'AoE and leveling spots by level')}><FarmList list={g.leveling} /></Panel>
            {g.avoid && (
              <div className="flex gap-2 rounded-lg border border-bad/40 bg-bad/[0.06] p-3 text-[12.5px] text-ink/90">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" />
                <span>{t(g.avoid)}</span>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <Panel title={tr('Wichtige Zauber', 'Key spells')}>
              <ul className="space-y-1 text-[12.5px]">
                {g.spells.map((s, i) => (
                  <li key={i} className="flex items-baseline gap-2">
                    <span className="w-8 shrink-0 text-right font-mono text-faint">{s.level}</span>
                    <span className="text-ink">{t(s.name)}</span>
                    {s.note && <span className="text-faint">– {t(s.note)}</span>}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title={tr('Skillung', 'Spec')}><p className="text-[12.5px] leading-relaxed text-ink/90">{t(g.spec)}</p></Panel>
            <Panel title={tr('Ausrüstung', 'Gear')}><p className="text-[12.5px] leading-relaxed text-ink/90">{t(g.gear)}</p></Panel>
            <Panel title={<span className="flex items-center gap-1.5"><Sparkles className="size-3.5 text-gold" />{tr('Forever-Besonderheiten', 'Forever specifics')}</span>}>
              <p className="text-[12.5px] leading-relaxed text-ink/90">{t(g.forever)}</p>
            </Panel>
          </div>
        </div>

        <Panel title={<span className="flex items-center gap-1.5"><BookOpen className="size-3.5 text-gold" />{tr('AoE in WoW Forever – was anders ist als in Classic', 'AoE in WoW Forever – what differs from Classic')}</span>}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {AOE_MECHANICS.map((m, i) => (
              <div key={i} className="rounded-lg border border-line/70 bg-panel-2/40 p-3">
                <div className="mb-1 text-[12.5px] font-semibold text-gold-2">{t(m.title)}</div>
                <p className="text-[12px] leading-relaxed text-muted">{t(m.text)}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
