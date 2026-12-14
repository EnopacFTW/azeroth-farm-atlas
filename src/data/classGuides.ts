// Class farming guides for WoW Forever: how each class farms, how much AoE it brings, which spec and which spots.
// Summarised in our own words from the Forever farming guides linked on each spot (Conquest Capped, Sheep Happens,
// Leprestore, 2UpSkill, WoWCalc, WarcraftMaps, Gamingcy, MMonster, Timesaver). Gold per hour figures are what the
// guides or players report, never measured by FarmForever. Texts are [German, English].
import type { ClassId } from '@/domain/types';

export type T = [de: string, en: string];

export interface FarmRef {
  /** community spot id (spot `community:<id>`) */
  spot: string;
  label: T;
  levels: string;
  gph?: string;
  note?: T;
}

export interface ClassGuide {
  aoe: 1 | 2 | 3 | 4 | 5;
  solo: 1 | 2 | 3 | 4 | 5;
  role: T;
  summary: T;
  spells: { level: number; name: T; note?: T }[];
  spec: T;
  gear: T;
  forever: T;
  leveling: FarmRef[];
  endgame: FarmRef[];
  avoid?: T;
}

export const AOE_MECHANICS: { title: T; text: T }[] = [
  {
    title: ['Blizzard verlangsamt schwächer', 'Blizzard slows less'],
    text: [
      'Verbesserter Blizzard verlangsamt in Forever höchstens um 40 % (Classic: 65 %), mit Permafrost 3/3 um 50 %. Packs holen dich schneller ein – kleinere Pulls und mehr Bewegung einplanen.',
      'Improved Blizzard slows at most 40% in Forever (Classic: 65%), 50% with Permafrost 3/3. Packs catch up faster – plan smaller pulls and more movement.',
    ],
  },
  {
    title: ['Frostnova bricht durch Blizzard', 'Frost Nova breaks on Blizzard'],
    text: [
      'Frostnova bricht durch Blizzard- und Proc-Schaden (Fix vom 13. Nov.). Die Nova schafft Abstand, hält das Pack aber nicht für den ganzen Kanal. Profis starten Blizzard erst in der letzten Sekunde der Nova.',
      'Frost Nova breaks on Blizzard and proc damage (Nov 13 fix). Nova buys distance but does not hold the pack for the whole channel. Experienced farmers start Blizzard only in the last second of the Nova.',
    ],
  },
  {
    title: ['Weihe trifft voll nur 4 Ziele', 'Consecration hits 4 targets in full'],
    text: [
      'Paladin-Weihe trifft in Forever nur 4 Ziele mit vollem Schaden, der Rest bekommt einen kleinen Festwert. Große Paladin-Pulls leben deshalb von Reflexion (Vergeltungsaura, Thoriumschildstachel, Heiliger Schild).',
      'Paladin Consecration hits only 4 targets at full damage in Forever; the rest take a small flat amount. Big paladin pulls therefore live on reflect damage (Retribution Aura, Thorium Shield Spike, Holy Shield).',
    ],
  },
  {
    title: ['Procs: ein Wurf pro AoE-Zauber', 'Procs: one roll per AoE spell'],
    text: [
      'Arkane Konzentration und Freizaubern würfeln einmal pro Flächenzauber, nicht pro getroffenem Gegner. Niedrige Ränge lösen seit 3. Nov. genauso oft aus wie der Höchstrang (außer Blizzard). Die Waffenverzauberung Offenbarung würfelt seit 24./25. Nov. einmal pro Blizzard-Welle.',
      'Arcane Concentration and Clearcasting roll once per area spell, not per enemy hit. Low ranks proc as often as the top rank since Nov 3 (except Blizzard). The Revelation weapon enchant rolls once per Blizzard wave since Nov 24/25.',
    ],
  },
  {
    title: ['Instanzlimit: 5 pro Stunde', 'Dungeon cap: 5 per hour'],
    text: [
      'Seit 20. Nov. gilt: 5 Betritte pro Instanz und Stunde. Laut Spielern zählen Düsterbruch Ost und Nord als eine Instanz. Dungeonfarmen also mit Open-World-Spots abwechseln.',
      'Since Nov 20: 5 entries per dungeon per hour. Players report Dire Maul East and North count as one dungeon. Alternate dungeon farms with open-world spots.',
    ],
  },
  {
    title: ['Respawns und Mob-Schaden', 'Respawns and mob damage'],
    text: [
      'Zum Start hat Blizzard die Respawns beschleunigt (vor allem in niedrigen Zonen) und will sie später normalisieren; Murlocs in den Düstermarschen wurden am 5. Nov. gefixt. Mobs in der offenen Welt sollen seit 1. Dez. etwa 20 % härter zuschlagen.',
      'Blizzard sped up respawns for launch (mostly in low zones) and plans to normalise them later; Dustwallow murlocs were fixed on Nov 5. Outdoor mobs reportedly hit about 20% harder since Dec 1.',
    ],
  },
  {
    title: ['Beute und Pathing', 'Loot and pathing'],
    text: [
      'Hotfix 7. Dez.: Für BoP-Beute musst du beim Kill anwesend sein. Mega-Pulls, die darauf beruhen, dass Mobs dich auf erhöhtem Gelände nicht erreichen (z. B. Oger in Krol\'dok), gelten als Pathing-Ausnutzung und können geahndet werden.',
      'Dec 7 hotfix: you must be present at the kill for BoP loot. Mega-pulls that rely on mobs being unable to reach you on high ground (e.g. Krol\'dok ogres) count as pathing abuse and risk enforcement.',
    ],
  },
];

export const CLASS_GUIDES: Record<ClassId, ClassGuide> = {
  mage: {
    aoe: 5, solo: 4,
    role: ['AoE-König der offenen Welt', 'Open-world AoE king'],
    summary: [
      'Der Frostmagier ist auch in Forever die stärkste AoE-Farmklasse: Blizzard ab 20, Frostnova, Kältekegel und Arkane Explosion. Durch die schwächeren Verlangsamungen sind 3–7 Nahkämpfer der sichere Standard – Showcase-Pulls mit 15+ Mobs sind die Ausnahme. Mit 60 farmst du Düsterbruch Nord (Doggen), den Versunkenen Tempel und das Kristalltal in Silithus.',
      'The Frost mage is still the strongest AoE farming class in Forever: Blizzard from 20, Frost Nova, Cone of Cold and Arcane Explosion. Because slows are weaker, 3–7 melee mobs are the safe default – showcase pulls of 15+ are the exception. At 60 you farm Dire Maul North (mastiffs), the Sunken Temple and Crystal Vale in Silithus.',
    ],
    spells: [
      { level: 10, name: ['Frostnova', 'Frost Nova'] },
      { level: 14, name: ['Arkane Explosion', 'Arcane Explosion'], note: ['Erstes echtes AoE', 'First real AoE'] },
      { level: 16, name: ['Flammenstoß', 'Flamestrike'] },
      { level: 20, name: ['Blizzard, Blinzeln, Manaschild', 'Blizzard, Blink, Mana Shield'], note: ['Ab hier AoE-Leveln', 'AoE leveling starts here'] },
      { level: 26, name: ['Kältekegel', 'Cone of Cold'] },
      { level: 28, name: ['Manaachat herbeizaubern', 'Conjure Mana Agate'] },
      { level: 30, name: ['Eisblock (Talent)', 'Ice Block (talent)'] },
      { level: 34, name: ['Magierrüstung', 'Mage Armor'] },
    ],
    spec: [
      'Kern laut allen Guides: Verbesserter Blizzard 3/3, Permafrost 3/3, Verbesserte Frostnova 2/2, Arktische Reichweite 2/2 – Frostbeulen weglassen (zufällige Einfrierungen zerreißen das Pack). Zertrümmern 3–5. Conquest Capped schlägt etwa 33 Frost / 18 Arkan vor. Mit 60 Eisblock und Kälteeinbruch für Doggen- und Tempel-Pulls.',
      'Core per all guides: Improved Blizzard 3/3, Permafrost 3/3, Improved Frost Nova 2/2, Arctic Reach 2/2 – skip Frostbite (random freezes split the pack). Shatter 3–5. Conquest Capped suggests about 33 Frost / 18 Arcane. At 60 take Ice Block and Cold Snap for the mastiff and temple pulls.',
    ],
    gear: [
      'Intelligenz und Ausdauer („des Adlers“). Ist Trinken der Engpass, Willenskraft („der Eule“), danach Zauberschaden. Stiefel: Geringes Tempo. Offenbarung bringt seit der Änderung wenig.',
      'Intellect and Stamina ("of the Eagle"). If drinking is your bottleneck, Spirit ("of the Owl"), then spell damage. Boots: Minor Speed. Revelation adds little since its change.',
    ],
    forever: [
      'Blizzard verlangsamt max. 40 % (50 % mit Permafrost), Frostnova bricht durch Blizzard, Procs würfeln einmal pro AoE-Zauber. Startet mit 3–4 Mobs und vergrößert erst, wenn die Rotation sitzt.',
      'Blizzard slows at most 40% (50% with Permafrost), Frost Nova breaks on Blizzard, procs roll once per AoE cast. Start with 3–4 mobs and grow the pull only once the rotation is safe.',
    ],
    leveling: [
      { spot: 'wool-hillsbrad-fields', label: ['Hillsbrad-Felder (Horde)', 'Hillsbrad Fields (Horde)'], levels: '20–30' },
      { spot: 'aoe-wetlands-mosshide', label: ['Moosfell-Gnolle (Allianz)', 'Mosshide gnolls (Alliance)'], levels: '20–30' },
      { spot: 'aoe-hillsbrad-torn-fin', label: ['Torn-Fin-Strand', 'Torn Fin beach'], levels: '29–34' },
      { spot: 'aoe-arathi-dabyrie', label: ['Dabyries Gehöft (Horde)', "Dabyrie's Farmstead (Horde)"], levels: '30–36' },
      { spot: 'aoe-arathi-goshek', label: ['Hof Go\'Shek (Allianz)', "Go'Shek Farm (Alliance)"], levels: '30–37' },
      { spot: 'xp-badlands-rock', label: ['Felselementare Ödland', 'Badlands rock elementals'], levels: '37–42' },
      { spot: 'mageweave-tanaris-wastewander', label: ['Wüstenwanderer Tanaris', 'Wastewander, Tanaris'], levels: '40–45' },
      { spot: 'mageweave-tanaris-southsea', label: ['Südmeerpiraten', 'Southsea pirates'], levels: '44–49' },
      { spot: 'leather-ungoro-ravasaur', label: ['Ravasaurier Un\'Goro', "Un'Goro ravasaurs"], levels: '48–50' },
      { spot: 'rune-wpl-sorrow-hill', label: ['Kummerhügel', 'Sorrow Hill'], levels: '50–54' },
      { spot: 'aoe-wpl-hearthglen', label: ['Scharlachrote Arbeiter', 'Scarlet Workers'], levels: '55–60' },
    ],
    endgame: [
      { spot: 'aoe-dmn-hounds', label: ['Düsterbruch Nord: Gordok-Doggen', 'Dire Maul North: Gordok Mastiffs'], levels: '60', gph: '35–50' },
      { spot: 'aoe-sunken-temple-dragonkin', label: ['Versunkener Tempel: Drachkin', 'Sunken Temple dragonkin'], levels: '52–60', gph: '35–50' },
      { spot: 'aoe-silithus-crystal-vale', label: ['Silithus: Kristalltal-Elementare', 'Silithus: Crystal Vale elementals'], levels: '58–60', gph: '25–35', note: ['Kein Instanzlimit', 'No dungeon cap'] },
      { spot: 'aoe-dme-lashers', label: ['Düsterbruch Ost: Peitscher', 'Dire Maul East: Whip Lashers'], levels: '58–60' },
      { spot: 'gold-epl-zulmashar', label: ['Zul\'Mashar-Trolle', "Zul'Mashar trolls"], levels: '57–60', gph: '50–95' },
    ],
    avoid: [
      'Krol\'dok-Mega-Pulls (50–60 Oger, bis ~100 g/h gemeldet) beruhen auf Pathing-Ausnutzung – Sperrrisiko. Die Blackmaw-Hold-Devotees droppen nichts.',
      'Krol\'dok mega-pulls (50–60 ogres, up to ~100 g/h reported) rely on pathing abuse – ban risk. The Blackmaw Hold devotees drop nothing.',
    ],
  },
  paladin: {
    aoe: 4, solo: 4,
    role: ['Reflexions-Tank mit Instanz-Farmen', 'Reflect tank with dungeon farms'],
    summary: [
      'Der Schutzpaladin farmt durch Reflexion: Vergeltungsaura, Heiliger Schild und Thoriumschildstachel, dazu Weihe. Weil Weihe nur 4 Ziele voll trifft, zählen Ausrüstung und Reflexion mehr als in Classic. Mit 60 ist die Scharlachrote Waffenkammer der Top-Farm, für die Allianz ab 40 das Verlies.',
      'The Protection paladin farms through reflect damage: Retribution Aura, Holy Shield and Thorium Shield Spike, plus Consecration. Because Consecration hits only 4 targets in full, gear and reflect matter more than in Classic. At 60 the Scarlet Armory is the top farm; Alliance paladins can farm the Stockade from 40.',
    ],
    spells: [
      { level: 16, name: ['Vergeltungsaura', 'Retribution Aura'] },
      { level: 20, name: ['Weihe, Exorzismus', 'Consecration, Exorcism'], note: ['Exorzismus gegen Untote', 'Exorcism for undead'] },
      { level: 40, name: ['Heiliger Schild (Talent)', 'Holy Shield (talent)'] },
      { level: 50, name: ['Heiliger Zorn', 'Holy Wrath'], note: ['Nur Untote/Dämonen', 'Undead/demons only'] },
    ],
    spec: [
      'Schutz mit Heiligem Schild; Siegel des Lichts zur Selbstheilung, Heiliger Stoß auf Cooldown. Beim Leveln: Siegel der Rechtschaffenheit/Wut mit Vergeltungsaura und Schildstachel, Hammer der Gerechtigkeit für gefährliche Zauberer.',
      'Protection with Holy Shield; Seal of Light for self-healing, Holy Strike on cooldown. While leveling: Seal of Righteousness/Fury with Retribution Aura and a shield spike, Hammer of Justice for dangerous casters.',
    ],
    gear: [
      'Hoher Rüstungswert, Blocken und Reflexion: Thoriumschildstachel, Dornen-Effekte, Ausdauer. Für die Kathedrale nur mit nahezu perfekter Ausrüstung.',
      'High armor, block and reflect: Thorium Shield Spike, thorns effects, Stamina. The Cathedral only with near-perfect gear.',
    ],
    forever: [
      'Weihe: 4 Ziele voller Schaden. Laut Guides wurden Paladin-Talente überarbeitet; Bubble-Fenster etwa einmal pro Minute. Ragefire- und andere Solo-Dungeonrouten wurden am 20. Nov. generft.',
      'Consecration: 4 targets at full damage. Guides report reworked paladin talents; bubble windows roughly once a minute. Ragefire and other solo dungeon routes were nerfed on Nov 20.',
    ],
    leveling: [
      { spot: 'wool-duskwood-raven-hill', label: ['Rabenhügel (Untote)', 'Raven Hill (undead)'], levels: '27–31' },
      { spot: 'aoe-alterac-corrahns-dagger', label: ['Syndikatslager', 'Syndicate camps'], levels: '31–38' },
      { spot: 'xp-badlands-rock', label: ['Felselementare', 'Rock elementals'], levels: '37–42' },
      { spot: 'aoe-dustwallow-murlocs', label: ['Mirefin-Murlocs', 'Mirefin murlocs'], levels: '37–42' },
      { spot: 'mageweave-tanaris-southsea', label: ['Piraten Tanaris', 'Tanaris pirates'], levels: '44–49' },
      { spot: 'rune-wpl-sorrow-hill', label: ['Kummerhügel', 'Sorrow Hill'], levels: '51–58' },
      { spot: 'rune-wpl-dalsons', label: ['Dalsons Tränen', "Dalson's Tears"], levels: '52–58', gph: '20–40' },
    ],
    endgame: [
      { spot: 'silk-scarlet-monastery', label: ['Scharlachrotes Kloster: Waffenkammer/Kathedrale', 'Scarlet Monastery: Armory/Cathedral'], levels: '60', gph: '45–100' },
      { spot: 'wool-stockade', label: ['Verlies (Allianz)', 'Stockade (Alliance)'], levels: '40–60', gph: '60–70' },
      { spot: 'aoe-maraudon', label: ['Maraudon-Endbosse', 'Maraudon end bosses'], levels: '60', gph: '20–45' },
      { spot: 'rune-stratholme', label: ['Stratholme Untotenseite', 'Stratholme undead side'], levels: '58–60' },
    ],
  },
  hunter: {
    aoe: 3, solo: 5,
    role: ['Solo-Gold mit Fallen und Begleiter', 'Solo gold with traps and pet'],
    summary: [
      'Der Jäger ist der beste Solo-Goldfarmer mit 60: Der Tribut-Run in Düsterbruch Nord bringt laut Guides 55–90 g/h. AoE kommt aus Fallen und Salve – in Uldaman ziehst du mit Augen des Wildtiers ganze Bestiengebiete. Dazu Elites wie Teufelssaurier und Steinwächter, die nur zuschlagen.',
      'The hunter is the best solo gold farmer at 60: the Dire Maul North tribute run pays 55–90 g/h per the guides. AoE comes from traps and Volley – in Uldaman you pull whole beast areas with Eyes of the Beast. Add melee-only elites like Devilsaurs and Stone Guardians.',
    ],
    spells: [
      { level: 18, name: ['Mehrfachschuss', 'Multi-Shot'] },
      { level: 28, name: ['Frostfalle', 'Frost Trap'] },
      { level: 30, name: ['Totstellen', 'Feign Death'] },
      { level: 34, name: ['Sprengfalle', 'Explosive Trap'] },
      { level: 40, name: ['Salve', 'Volley'] },
    ],
    spec: [
      'Treffsicherheit oder Überleben mit Geschickten Fallen; mit Disziplin des Überlebenskünstlers hat die Sprengfalle 18 s Cooldown. Tierherrschaft für Begleiter-Tanking beim Leveln.',
      'Marksmanship or Survival with Clever Traps; with Survivalist\'s Discipline Explosive Trap has an 18 s cooldown. Beast Mastery for pet tanking while leveling.',
    ],
    gear: ['Beweglichkeit, Ausdauer; Kürschnerei als Beruf.', 'Agility, Stamina; Skinning as profession.'],
    forever: [
      'In Forever macht Mehrfachschuss den Begleiter nicht zum AoE-Tank, und Bestien über deinem Level sind nicht zähmbar.',
      'In Forever, Multi-Shot does not turn the pet into an AoE tank, and you cannot tame beasts above your level.',
    ],
    leveling: [
      { spot: 'aoe-barrens-lions-plainstriders', label: ['Löwen & Ebenenschreiter', 'Lions & plainstriders'], levels: '10–20' },
      { spot: 'aoe-dustwallow-bloodfen', label: ['Blutsumpfraptoren', 'Bloodfen raptors'], levels: '35–36' },
      { spot: 'leather-ungoro-ravasaur', label: ['Ravasaurier', 'Ravasaurs'], levels: '48–50' },
      { spot: 'rare-sm-graveyard', label: ['Friedhof-Rares (SM)', 'SM Graveyard rares'], levels: '~30' },
    ],
    endgame: [
      { spot: 'gold-dmn-tribute', label: ['Düsterbruch Nord: Tribut', 'Dire Maul North tribute'], levels: '60', gph: '55–90' },
      { spot: 'silk-uldaman', label: ['Uldaman: Fallen-AoE', 'Uldaman trap AoE'], levels: '60', gph: '40–50' },
      { spot: 'leather-ungoro-devilsaur', label: ['Teufelssaurier', 'Devilsaurs'], levels: '55–60', gph: '24–40' },
      { spot: 'mat-ungoro-stone-guardian', label: ['Steinwächter-Route', 'Stone Guardian route'], levels: '60' },
      { spot: 'aoe-maraudon', label: ['Maraudon-Endbosse', 'Maraudon end bosses'], levels: '60', gph: '~45' },
    ],
  },
  warlock: {
    aoe: 3, solo: 4,
    role: ['DoT-Solist mit Bossruns', 'DoT soloist with boss runs'],
    summary: [
      'Der Hexenmeister farmt über DoTs, Furcht und seinen Begleiter. Echtes Mob-AoE (Höllenfeuer, Feuerregen) ist teuer; seine Stärke sind Bossruns (Maraudon, Düsterbruch Ost mit Dämonensklave) und Elites wie Teufelssaurier.',
      'The warlock farms with DoTs, Fear and a demon. Real mob AoE (Hellfire, Rain of Fire) is expensive; his strengths are boss runs (Maraudon, Dire Maul East with Subjugate Demon) and elites like Devilsaurs.',
    ],
    spells: [
      { level: 20, name: ['Feuerregen', 'Rain of Fire'] },
      { level: 30, name: ['Höllenfeuer', 'Hellfire'] },
      { level: 30, name: ['Dämonensklave', 'Subjugate Demon'] },
    ],
    spec: ['Gebrechen; für Maraudon der Wrack- und Teufelsjäger-Opfer-Build (Conquest Capped).', 'Affliction; for Maraudon the Wrack and Felhunter-sacrifice build (Conquest Capped).'],
    gear: ['Ausdauer und Zauberschaden.', 'Stamina and spell damage.'],
    forever: ['Düsterbruch-Ost-Routen wurden am 20. Nov. generft; Maraudon-Bossruns laufen weiter.', 'Dire Maul East routes were nerfed on Nov 20; Maraudon boss runs still work.'],
    leveling: [
      { spot: 'rune-wpl-sorrow-hill', label: ['Kummerhügel', 'Sorrow Hill'], levels: '50–54' },
      { spot: 'rune-azshara-legashi', label: ['Legashi-Satyrn (Teufelsstoff)', 'Legashi satyrs (Felcloth)'], levels: '51–55' },
    ],
    endgame: [
      { spot: 'aoe-maraudon', label: ['Maraudon-Endbosse', 'Maraudon end bosses'], levels: '60', gph: '~45' },
      { spot: 'rune-dire-maul', label: ['Düsterbruch Ost', 'Dire Maul East'], levels: '60' },
      { spot: 'leather-ungoro-devilsaur', label: ['Teufelssaurier', 'Devilsaurs'], levels: '55–60', gph: '24–40' },
      { spot: 'gold-blasted-felguard', label: ['Teufelswachen (Teufelsstoff)', 'Felguard Sentries (Felcloth)'], levels: '54–55', gph: '20–33' },
    ],
  },
  priest: {
    aoe: 2, solo: 4,
    role: ['Schatten-Solist für Instanzen', 'Shadow soloist for dungeons'],
    summary: [
      'Schattenpriester sind keine AoE-Farmer, haben in Forever aber eine der stärksten Solo-Instanzfarmen: Düsterbruch Ost mit Boss-Kites und Buch-Spawns, laut Guides 60–90 g/h. Dazu Maraudon-Bosse mit dem Szepter.',
      'Shadow priests are not AoE farmers, but have one of the strongest solo dungeon farms in Forever: Dire Maul East with boss kites and book spawns, 60–90 g/h per the guides. Plus the Maraudon bosses with the Scepter.',
    ],
    spells: [
      { level: 20, name: ['Heilige Nova (Talent)', 'Holy Nova (talent)'], note: ['Teuer als AoE', 'Expensive as AoE'] },
      { level: 20, name: ['Gedankenschinden', 'Mind Flay'] },
      { level: 30, name: ['Schattenform', 'Shadowform'] },
    ],
    spec: ['Schatten mit Vampirumarmung für Sustain.', 'Shadow with Vampiric Embrace for sustain.'],
    gear: ['Zauberschaden, Ausdauer, Willenskraft.', 'Spell damage, Stamina, Spirit.'],
    forever: ['Keine Forever-Guide-Route nutzt Priester-AoE; Fokus auf Bosskites.', 'No Forever guide route uses priest AoE; focus on boss kites.'],
    leveling: [
      { spot: 'wool-duskwood-raven-hill', label: ['Rabenhügel', 'Raven Hill'], levels: '25–31' },
      { spot: 'rune-wpl-sorrow-hill', label: ['Kummerhügel', 'Sorrow Hill'], levels: '50–54' },
    ],
    endgame: [
      { spot: 'rune-dire-maul', label: ['Düsterbruch Ost', 'Dire Maul East'], levels: '60', gph: '60–90' },
      { spot: 'aoe-maraudon', label: ['Maraudon-Endbosse', 'Maraudon end bosses'], levels: '60', gph: '~45' },
      { spot: 'gold-epl-zulmashar', label: ['Zul\'Mashar-Trolle', "Zul'Mashar trolls"], levels: '57–60', gph: '50–95' },
    ],
  },
  rogue: {
    aoe: 1, solo: 4,
    role: ['Taschendieb und Schleichrouten', 'Pickpocket and stealth routes'],
    summary: [
      'Schurken farmen ohne AoE: Taschendiebstahl in der Schwarzfelstiefe (45–80 g/h gemeldet), Schleichruns für Kräuter und Truhen in Düsterbruch Ost und Maraudon und die Friedhof-Rares im Scharlachroten Kloster beim Leveln.',
      'Rogues farm without AoE: pickpocketing in Blackrock Depths (45–80 g/h reported), stealth runs for herbs and chests in Dire Maul East and Maraudon, and the Scarlet Monastery Graveyard rares while leveling.',
    ],
    spells: [
      { level: 4, name: ['Taschendiebstahl', 'Pick Pocket'] },
      { level: 10, name: ['Klingenwirbel (Talent)', 'Blade Flurry (talent)'], note: ['Zwei Ziele', 'Two targets'] },
    ],
    spec: ['Täuschung mit verbesserter Verstohlenheit für die BRD-Runde.', 'Subtlety with improved stealth for the BRD lap.'],
    gear: ['Beweglichkeit; Schließkassetten-Öffnen über Schlossknacken.', 'Agility; Lockpicking for junkboxes.'],
    forever: ['BRD-Routen wurden am 20. Nov. generft; Hotfix 7. Dez.: Anwesenheit beim Kill für BoP-Beute.', 'BRD routes were nerfed on Nov 20; Dec 7 hotfix: be present at the kill for BoP loot.'],
    leveling: [
      { spot: 'rare-sm-graveyard', label: ['Friedhof-Rares (SM)', 'SM Graveyard rares'], levels: '~30' },
      { spot: 'aoe-alterac-corrahns-dagger', label: ['Syndikat (Taschendiebstahl)', 'Syndicate (pickpocket)'], levels: '32–38' },
    ],
    endgame: [
      { spot: 'rune-brd', label: ['Schwarzfelstiefe: Taschendieb-Runde', 'Blackrock Depths pickpocket lap'], levels: '55–60', gph: '45–80' },
      { spot: 'rune-dire-maul', label: ['Düsterbruch Ost: Kräuter & Truhe', 'Dire Maul East herbs & chest'], levels: '58–60' },
    ],
  },
  warrior: {
    aoe: 3, solo: 2,
    role: ['Gruppen-Tank, solo begrenzt', 'Group tank, limited solo'],
    summary: [
      'Krieger haben gutes AoE (Wirbelwind, Weitreichende Stöße, Donnerknall), aber ohne Heiler ist Durchhalten das Limit. Solo: Maraudon-Bosse (50–55 g/h gemeldet), Zul\'Farrak (~85 g/h in einem Video), Krol\'dok Full Clear (45–55 g/h). In Gruppen der Tank für Pyrewood-, Stratholme- und Rabenhügel-Pulls.',
      'Warriors have good AoE (Whirlwind, Sweeping Strikes, Thunder Clap) but sustain without a healer is the limit. Solo: Maraudon bosses (50–55 g/h reported), Zul\'Farrak (~85 g/h in one video), Krol\'dok full clear (45–55 g/h). In groups the tank for Pyrewood, Stratholme and Raven Hill pulls.',
    ],
    spells: [
      { level: 6, name: ['Donnerknall', 'Thunder Clap'] },
      { level: 30, name: ['Weitreichende Stöße (Talent)', 'Sweeping Strikes (talent)'] },
      { level: 36, name: ['Wirbelwind', 'Whirlwind'] },
    ],
    spec: ['Furor oder Schutz für Maraudon; Waffen für die Elementar-Route in Maraudon.', 'Fury or Protection for Maraudon; Arms for the Maraudon elemental route.'],
    gear: ['Stärke, Ausdauer; Verbände und Tränke für Solo-Runs.', 'Strength, Stamina; bandages and potions for solo runs.'],
    forever: ['Krol\'dok-Trash ist grau und dropt drei BoE-Plattenteile; ein Full Clear dauert etwa eine Stunde.', 'Krol\'dok trash is grey and drops three BoE plate pieces; a full clear takes about an hour.'],
    leveling: [
      { spot: 'linen-durotar-burning-blade', label: ['Totenkopffels', 'Skull Rock'], levels: '9–12' },
      { spot: 'xp-loch-modan-stonesplinter', label: ['Steinsplitter-Höhlen', 'Stonesplinter caves'], levels: '11–19' },
      { spot: 'mageweave-tanaris-dunemaul', label: ['Dünenwalker-Oger', 'Dunemaul ogres'], levels: '45–50' },
    ],
    endgame: [
      { spot: 'aoe-maraudon', label: ['Maraudon-Bosse', 'Maraudon bosses'], levels: '60', gph: '50–55' },
      { spot: 'aoe-zf-graveyard', label: ['Zul\'Farrak', "Zul'Farrak"], levels: '55–60', gph: '~85 (Video)' },
      { spot: 'aoe-silithus-crystal-vale', label: ['Silithus-Elementare (Kleingruppe)', 'Silithus elementals (small group)'], levels: '58–60' },
    ],
  },
  druid: {
    aoe: 3, solo: 4,
    role: ['Bär-Solist mit Schleichrouten', 'Bear soloist with stealth routes'],
    summary: [
      'Wilde Druiden farmen solo im Bären: fünf Bosse in der Schwarzfelstiefe (50–60 g/h mit Verzauberkunst), vier Maraudon-Bosse inkl. Erdrutsch und Prankenhieb-Packs in Düsterbruch Ost. Schleichen macht Kräuter- und Truhenruns einfach.',
      'Feral druids farm solo as a bear: five bosses in Blackrock Depths (50–60 g/h with Enchanting), four Maraudon bosses including Landslide and Swipe packs in Dire Maul East. Prowl makes herb and chest runs easy.',
    ],
    spells: [
      { level: 10, name: ['Bärengestalt, Demoralisierendes Gebrüll', 'Bear Form, Demoralizing Roar'] },
      { level: 16, name: ['Prankenhieb', 'Swipe'] },
      { level: 20, name: ['Katzengestalt, Schleichen', 'Cat Form, Prowl'] },
      { level: 40, name: ['Hurrikan', 'Hurricane'], note: ['Peitscher widerstehen Natur', 'Whip Lashers resist Nature'] },
    ],
    spec: ['Wilder Kampf (Terrorbär) mit Herz der Wildnis.', 'Feral (Dire Bear) with Heart of the Wild.'],
    gear: ['Beweglichkeit, Ausdauer, Rüstung; Verzauberkunst zum Entzaubern der Beute.', 'Agility, Stamina, armor; Enchanting to disenchant the loot.'],
    forever: ['Düsterbruch-Ost-Peitscherroute am 20. Nov. generft; Hurrikan wirkt nicht auf Peitscher.', 'Dire Maul East lasher route nerfed on Nov 20; Hurricane does not work on lashers.'],
    leveling: [
      { spot: 'aoe-darkshore-blackwood', label: ['Schwarzholz-Furbolgs', 'Blackwood furbolgs'], levels: '15–20' },
      { spot: 'gold-winterspring-frostsabers', label: ['Frostsäbler (Kürschnern)', 'Frostsabers (skinning)'], levels: '55–60' },
    ],
    endgame: [
      { spot: 'rune-brd', label: ['Schwarzfelstiefe: 5 Bosse', 'Blackrock Depths: 5 bosses'], levels: '60', gph: '50–60' },
      { spot: 'aoe-maraudon', label: ['Maraudon: 4 Bosse', 'Maraudon: 4 bosses'], levels: '60', gph: '45–50' },
      { spot: 'aoe-dme-lashers', label: ['Düsterbruch Ost: Peitscher', 'Dire Maul East: Whip Lashers'], levels: '58–60' },
    ],
  },
  shaman: {
    aoe: 2, solo: 3,
    role: ['Elementar-Schamane, wenige Routen', 'Elemental shaman, few routes'],
    summary: [
      'Für Schamanen gibt es in den Forever-Guides die wenigsten Farmrouten. Veröffentlicht sind eine Elementar-Soloroute in Scholomance (zwei Räume für Dunkle Runen) und Prinzessin Theradras in Maraudon. Sonst: Einzelziel-Grinden mit Geisterwolf zwischen Spots, Elementare für Essenzen.',
      'Shamans have the fewest farm routes in the Forever guides. Published are an Elemental solo route in Scholomance (two rooms for Dark Runes) and Princess Theradras in Maraudon. Otherwise: single-target grinding with Ghost Wolf between spots, elementals for essences.',
    ],
    spells: [
      { level: 20, name: ['Geisterwolf', 'Ghost Wolf'] },
      { level: 32, name: ['Kettenblitz', 'Chain Lightning'], note: ['3 Ziele', '3 targets'] },
      { level: 26, name: ['Magmatotem', 'Magma Totem'] },
    ],
    spec: ['Elementar für Scholomance; Verstärkung für Einzelziel-Grinden.', 'Elemental for Scholomance; Enhancement for single-target grinding.'],
    gear: ['Zauberschaden und Intelligenz (Elementar).', 'Spell damage and Intellect (Elemental).'],
    forever: ['Scholomance-Soloroute als schwer eingestuft und am 20. Nov. generft (WarcraftMaps).', 'Scholomance solo route rated hard and nerfed on Nov 20 (warcraftmaps).'],
    leveling: [
      { spot: 'gold-arathi-exiles', label: ['Arathi-Verbannte (Elementar-Reagenzien)', 'Arathi exiles (elemental reagents)'], levels: '30–40' },
      { spot: 'xp-badlands-rock', label: ['Felselementare', 'Rock elementals'], levels: '37–42' },
    ],
    endgame: [
      { spot: 'rune-scholomance', label: ['Scholomance: zwei Räume', 'Scholomance: two rooms'], levels: '58–60' },
      { spot: 'aoe-maraudon', label: ['Maraudon: Prinzessin', 'Maraudon: Princess'], levels: '60' },
    ],
  },
};
