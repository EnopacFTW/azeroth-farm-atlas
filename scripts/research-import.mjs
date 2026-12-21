// Research import: turns the external research export (FarmForever_Research_*.json: sources + farm records with class
// viability and reported gold) plus the hand-curated overlay (scripts/data/research-overlay.json: which app spot a
// record belongs to, resolvable mob names, EN/DE guide texts) into scripts/data/research-farms.json, which
// data-build merges like spot-guides.json. Re-running it with a newer export refreshes rates, statuses and sources
// while the curated texts stay in the overlay. Every research record must be imported or explicitly skipped.
//
//   node scripts/research-import.mjs [path/to/research.json]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const DATA = path.join(ROOT, 'scripts', 'data');
const findExport = () => {
  const dir = path.join(ROOT, 'Research');
  const f = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /^FarmForever_Research.*\.json$/i.test(n)).sort().pop() : null;
  if (!f) throw new Error('no research export found: pass the path or put FarmForever_Research_*.json into Research/');
  return path.join(dir, f);
};
const exportPath = process.argv[2] ?? findExport();
const R = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
// overlay: every JSON file in scripts/data/research-overlay/ ({ sources?, entries?, skip? }), merged in file name order
const OVERLAY_DIR = path.join(DATA, 'research-overlay');
const O = { sources: {}, entries: [], skip: {} };
for (const f of fs.readdirSync(OVERLAY_DIR).filter((n) => n.endsWith('.json')).sort()) {
  const part = JSON.parse(fs.readFileSync(path.join(OVERLAY_DIR, f), 'utf8'));
  for (const [k, v] of Object.entries(part.sources ?? {})) { if (O.sources[k]) throw new Error(`overlay ${f}: duplicate source ${k}`); O.sources[k] = v; }
  for (const e of part.entries ?? []) {
    // a later file may add to an entry of an earlier one (more research ids, reports, sources, class ratings, texts)
    const prev = O.entries.find((x) => x.id === e.id);
    if (!prev) { O.entries.push({ ...e, _file: f }); continue; }
    if (e.new && prev.new) throw new Error(`overlay ${f}: ${e.id} defined as new twice`);
    const lang = (a = {}, b = {}) => ({ ...a, ...b, ...(a.classes || b.classes ? { classes: { ...a.classes, ...b.classes } } : {}) });
    Object.assign(prev, {
      ...e, _file: `${prev._file}+${f}`, new: prev.new ?? e.new,
      rids: [...(prev.rids ?? []), ...(e.rids ?? [])], src: [...(prev.src ?? []), ...(e.src ?? [])],
      reports: [...(prev.reports ?? []), ...(e.reports ?? [])], classes: { ...prev.classes, ...e.classes },
      en: lang(prev.en, e.en), de: lang(prev.de, e.de),
    });
  }
  for (const [k, v] of Object.entries(part.skip ?? {})) { if (O.skip[k]) throw new Error(`overlay ${f}: duplicate skip ${k}`); O.skip[k] = v; }
}
const C = JSON.parse(fs.readFileSync(path.join(DATA, 'community-spots.json'), 'utf8'));
const G = JSON.parse(fs.readFileSync(path.join(DATA, 'spot-guides.json'), 'utf8'));

const errors = [];
const fail = (m) => errors.push(m);
const farms = new Map(R.farms.map((f) => [f.id, f]));
const existing = new Map([...C.spots, ...G.spots].map((s) => [s.id, s]));
const guided = new Set([...Object.entries(G.guides).filter(([, g]) => g.guide).map(([k]) => k), ...G.spots.filter((s) => s.guide).map((s) => s.id)]);

// ---------------------------------------------------------------- sources: reuse existing keys for the same URL
const norm = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').toLowerCase();
const knownByUrl = new Map(Object.entries({ ...C.sources, ...G.sources }).map(([k, s]) => [norm(s.url), k]));
const SITE = (url) => {
  const h = new URL(url).hostname.replace(/^www\./, '');
  const names = {
    'conquestcapped.com': 'Conquest Capped', 'mobalytics.gg': 'Mobalytics', 'wowcalc.net': 'wowcalc', 'goldroute.net': 'GoldRoute',
    'foreverstacks.com': 'ForeverStacks', 'wowforever.vi.ki': 'wowforever.vi.ki', 'wowforevercompass.com': 'WoW Forever Compass',
    'youtube.com': 'YouTube', 'tubesum.app': 'TubeSum', 'gridvids.com': 'GridVids', 'wowhead.com': 'Wowhead', 'battlepost.net': 'BattlePost',
    'worldofwarcraft.blizzard.com': 'Blizzard', 'reddit.com': 'Reddit', 'bytetavern.com': 'ByteTavern', 'almostgaming.com': 'AlmostGaming',
    'mmorpgtips.com': 'MMORPGTips', 'method.gg': 'Method', 'wowgoldscout.com': 'GoldScout', 'metabot.gg': 'MetaBot',
    'blizzardguides.com': 'BlizzardGuides', 'iggm.com': 'IGGM', 'theforeverguides.com': 'The Forever Guides',
  };
  return names[h] ?? h;
};
const CLASSIC_TYPES = new Set(['classic_reference', 'classic_guide']);
const srcKey = new Map(); // research source id -> app source key
const outSources = {};
// extra sources found during curation (creator videos, threads named in the research brief)
for (const [k, s] of Object.entries(O.sources)) {
  if (knownByUrl.has(norm(s.url))) { fail(`overlay source ${k}: URL already known as ${knownByUrl.get(norm(s.url))}`); continue; }
  outSources[k] = { site: s.site ?? SITE(s.url), title: s.title, url: s.url, forever: s.forever !== false, date: s.date ?? null, kind: s.kind ?? 'curated_lead' };
  knownByUrl.set(norm(s.url), k);
}
for (const [rk, s] of Object.entries(R.sources)) {
  const known = knownByUrl.get(norm(s.url));
  if (known) { srcKey.set(rk, known); continue; }
  const key = `r_${rk}`;
  srcKey.set(rk, key);
  outSources[key] = { site: SITE(s.url), title: s.title, url: s.url, forever: !CLASSIC_TYPES.has(s.type), date: s.published_or_test_date ?? null, kind: s.type };
}

// ---------------------------------------------------------------- mapping helpers
const SPEC_CLASS = {
  'Protection Paladin': 'paladin', 'Retribution Paladin': 'paladin', 'Frost Mage': 'mage', 'Hunter MM/Survival': 'hunter', 'Hunter BM': 'hunter',
  'Feral Druid': 'druid', 'Balance Druid': 'druid', 'Fury Warrior': 'warrior', 'Protection Warrior': 'warrior', Rogue: 'rogue',
  'Affliction/Demonology Warlock': 'warlock', 'Shadow Priest': 'priest', 'Enhancement Shaman': 'shaman', 'Elemental Shaman': 'shaman',
};
const STATUS = { forever_guide: 'forever', creator_report: 'creator', pre_tuning_report: 'pre_tuning', classic_candidate: 'classic', unconfirmed: 'unconfirmed', nerfed: 'nerfed', conflicting: 'conflicting' };
const STATUS_RANK = ['creator', 'forever', 'pre_tuning', 'conflicting', 'unconfirmed', 'classic', 'nerfed'];
// class rating 1-5 from the research class viability (unknown = no rating, gathering skill notes are not class ratings)
const rate = (v, aoe) => {
  const e = v.evidence ?? '';
  switch (v.rating) {
    case 'recommended': return aoe ? 5 : 4;
    case 'poor_fit': return 1;
    case 'candidate_only':
      if (/source-specific/.test(e)) return 4;
      if (/Historical AoE route/.test(e)) return 3;
      if (/Analyst hypothesis/.test(e)) return 1;
      return 2;
    case 'conditional':
      if (/gathering skill/.test(e)) return null;
      if (/analyst inference unless|Analyst single-target fit|Small melee packs may work/.test(e)) return 3;
      return 2;
    default: return null;
  }
};
// kind of a gold observation: how much it can be trusted (UI label)
const reportKind = (b) => {
  if (/lucky|best_hour|single_hour|upper_claim|headline/.test(b)) return 'peak';
  if (/historical|pre_tuning|pre_nerf|older_directory|conflicting/.test(b)) return 'historical';
  if (/directory|model|calculation/.test(b)) return 'estimate';
  if (/anecdote|player_report/.test(b)) return 'player';
  if (/guide/.test(b)) return 'guide';
  if (/average|observed|typical/.test(b)) return 'measured';
  return 'claim';
};
const fmtG = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function fromRecords(rids, isAoe, extra = []) {
  const recs = rids.map((id) => farms.get(id));
  const classes = {};
  const reports = [];
  const src = new Set();
  let status = null;
  let lmin = null; let lmax = null;
  for (const f of recs) {
    for (const s of f.source_ids) { if (!srcKey.has(s)) fail(`${f.id}: unknown source ${s}`); else src.add(srcKey.get(s)); }
    const st = STATUS[f.status];
    if (!st) fail(`${f.id}: unknown status ${f.status}`);
    if (!status || STATUS_RANK.indexOf(st) < STATUS_RANK.indexOf(status)) status = st;
    if (f.category !== 'gathering') {
      const aoe = isAoe ?? /^aoe_/.test(f.category);
      for (const [spec, v] of Object.entries(f.class_viability)) {
        const cls = SPEC_CLASS[spec];
        if (!cls) { fail(`${f.id}: unknown spec ${spec}`); continue; }
        const r = rate(v, aoe && (f.primary_specs ?? []).includes(spec));
        if (r != null) classes[cls] = Math.max(classes[cls] ?? 0, r);
      }
    }
    for (const g of f.reported_gold ?? []) {
      if (g.unit !== 'gold/hour' || g.low == null) continue;
      reports.push({
        g: g.low === g.high || g.high == null ? [g.low] : [g.low, g.high], kind: reportKind(g.basis), basis: g.basis,
        date: g.observation_date ?? null, specs: g.character_specs ?? [], src: srcKey.get(g.source_id) ?? null,
        ...(g.session_hours ? { hours: g.session_hours } : {}), rid: f.id,
      });
    }
    if (f.player_level_min != null) { lmin = Math.min(lmin ?? 99, f.player_level_min); lmax = Math.max(lmax ?? 0, f.player_level_max ?? f.player_level_min); }
  }
  for (const r of extra) {
    if (!outSources[r.src] && !C.sources[r.src] && !G.sources[r.src]) fail(`extra report: unknown source ${r.src}`);
    if (!Array.isArray(r.g) || !r.kind || !r.basis) fail(`extra report needs g, kind, basis (${r.src})`);
    reports.push(r);
    src.add(r.src);
  }
  // the UI links each report to its source
  for (const r of reports) {
    const s = outSources[r.src] ?? C.sources[r.src] ?? G.sources[r.src];
    if (s) Object.assign(r, { site: s.site, url: s.url });
  }
  // badge: typical rate range from timed, claimed, guide and player figures (peaks and historical figures stay in the list only)
  const typical = reports.filter((r) => ['measured', 'claim', 'guide', 'player'].includes(r.kind));
  const pool = typical.length ? typical : reports.filter((r) => r.kind === 'estimate');
  let gph = null;
  if (pool.length) {
    const lo = Math.min(...pool.map((r) => r.g[0]));
    const hi = Math.max(...pool.map((r) => r.g[r.g.length - 1]));
    gph = `${lo === hi ? '~' + fmtG(lo) : fmtG(lo) + '–' + fmtG(hi)} g/h`;
  }
  const levels = lmin == null ? null : lmin === lmax ? String(lmin) : `${lmin}–${lmax}`;
  return { classes, reports, src: [...src], status, gph, levels };
}

// ---------------------------------------------------------------- entries
const assigned = new Map();
const out = { guides: {}, spots: [] };
const TEXT_KEYS = ['how', 'steps', 'classes', 'risks', 'forever', 'prep', 'sell'];
for (const e of O.entries) {
  if (!e.id) { fail('overlay entry without id'); continue; }
  for (const rid of e.rids ?? []) {
    if (!farms.has(rid)) fail(`${e.id}: unknown research id ${rid}`);
    else if (assigned.has(rid)) fail(`${rid}: assigned twice (${assigned.get(rid)}, ${e.id})`);
    else assigned.set(rid, e.id);
  }
  const rids = (e.rids ?? []).filter((r) => farms.has(r));
  const d = fromRecords(rids, e.aoe ?? e.new?.aoe, e.reports ?? []);
  const isNew = !existing.has(e.id);
  if (isNew && !e.new) fail(`${e.id}: not an existing community spot and no "new" definition`);
  if (!isNew && e.new) fail(`${e.id}: exists already, drop "new"`);
  const needsText = isNew || !guided.has(e.id);
  for (const lang of ['en', 'de']) {
    if (needsText && typeof e[lang]?.how !== 'string') fail(`${e.id}: ${lang}.how required (no guide yet)`);
    for (const k of Object.keys(e[lang] ?? {})) if (!TEXT_KEYS.includes(k)) fail(`${e.id}.${lang}: unknown key ${k}`);
  }
  for (const k of Object.keys(e)) if (!['id', 'rids', 'new', 'aoe', 'classes', 'levels', 'pack', 'respawn', 'gph', 'status', 'src', 'reports', 'en', 'de', '_file'].includes(k)) fail(`${e.id}: unknown key ${k}`);
  for (const k of ['steps', 'prep', 'sell']) {
    if ((e.en?.[k]?.length ?? 0) !== (e.de?.[k]?.length ?? 0)) fail(`${e.id}: EN/DE ${k} counts differ`);
  }
  const guide = {
    ...(e.levels ?? d.levels ? { levels: e.levels ?? d.levels } : {}),
    ...(e.pack ? { pack: e.pack } : {}),
    ...(e.respawn ? { respawn: e.respawn } : {}),
    ...(e.gph ?? d.gph ? { gph: e.gph ?? d.gph } : {}),
    status: e.status ?? d.status ?? 'forever',
    ...(d.reports.length ? { reports: d.reports } : {}),
    research: rids,
    ...(e.en ? { en: e.en } : {}),
    ...(e.de ? { de: e.de } : {}),
  };
  const classes = { ...d.classes, ...(e.classes ?? {}) };
  for (const [c, v] of Object.entries(classes)) if (v == null) delete classes[c];
  const src = [...new Set([...(e.src ?? []), ...d.src])];
  if (isNew) {
    out.spots.push({ id: e.id, ...e.new, src, en: e.new.note_en ?? e.en?.how, de: e.new.note_de ?? e.de?.how, classes, guide });
    delete out.spots.at(-1).note_en; delete out.spots.at(-1).note_de;
  } else {
    out.guides[e.id] = { src, classes, guide };
  }
}
const skipped = O.skip ?? {};
for (const [rid, why] of Object.entries(skipped)) {
  if (!farms.has(rid)) fail(`skip: unknown research id ${rid}`);
  if (assigned.has(rid)) fail(`skip: ${rid} is also assigned to ${assigned.get(rid)}`);
  if (!why) fail(`skip: ${rid} needs a reason`);
}
const missing = R.farms.filter((f) => !assigned.has(f.id) && !skipped[f.id]).map((f) => f.id);
if (missing.length) fail(`research records neither imported nor skipped (${missing.length}): ${missing.join(', ')}`);

if (errors.length) {
  console.error(`research-import: ${errors.length} problem(s)`);
  for (const m of errors) console.error('  ' + m);
  process.exit(1);
}
const result = {
  _doc: 'GENERATED by scripts/research-import.mjs from the research export and scripts/data/research-overlay.json - do not edit by hand. Same format as spot-guides.json; guides carry the research status, reported gold observations (static, as reported by the source) and the research ids they came from.',
  export: { file: path.basename(exportPath), schema: R.metadata?.schema_version ?? null, researchAsOf: R.metadata?.research_as_of ?? null, records: R.farms.length },
  stats: { imported: assigned.size, skipped: Object.keys(skipped).length, newSpots: out.spots.length, updatedSpots: Object.keys(out.guides).length },
  sources: outSources,
  guides: out.guides,
  spots: out.spots,
};
fs.writeFileSync(path.join(DATA, 'research-farms.json'), JSON.stringify(result, null, 1) + '\n');
console.log(`research-import: ${assigned.size} records imported into ${out.spots.length} new and ${Object.keys(out.guides).length} existing spots, ${Object.keys(skipped).length} skipped, ${Object.keys(outSources).length} new sources`);
