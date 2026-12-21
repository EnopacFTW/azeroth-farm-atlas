# FarmForever — Claude Code research handoff (v3)

**Purpose:** Give this file to Claude Code together with `FarmForever_Research_AoE_v2.json` (264 existing records). This is an executable research specification, not a claim that the YouTube tooling has already been installed or that the research has already been completed.

## Start here: instructions to Claude Code

Act as the research engineer and data curator for FarmForever Desktop. Read this entire document and the existing JSON before implementing anything. Build a reusable local creator/community research pipeline, then use it to research actual WoW Forever farms and export importable evidence-backed data. Do not merely propose another research plan. Inspect the existing project architecture and preserve its working application and database. Do not introduce live auction house pricing. Prioritize efficient solo AoE farms and record the demonstrated or conditional class/spec for every farm. The owner wants far more than 264 records, with a working goal of 500–1,000 genuinely distinct routes/camps/methods if the evidence supports it. Quality and distinctness override quotas. Retain viable XP farms and hybrid XP/gold farms as well as endgame gold farms.

Default research priorities: Protection Paladin and Hunter MM/Survival first, Frost Mage next, then all other classes. Give particular attention to Hunter and Paladin leveling/solo dungeon routes, as well as Rogue, Warrior and Druid twinks. Prioritize primary evidence from small YouTube creators, Shorts, comments, Reddit, niche forums and accessible community discussions rather than repeating generic guide directories.

Before installing third-party dependencies, downloading large video collections, using a paid API or making material changes to the main application, explain the proposed action and obtain approval. Start with read-only discovery and schema inspection. Keep research tooling in a separate project directory (e.g. `research/`) and do not make a YouTube integration a dependency of normal desktop app use.

---

# Part 1 — Existing community research brief and source leads

# FarmForever — creator/community deep research brief
21 December 2026 | Companion to FarmForever_Research_AoE_v2.json

## Research instruction (paste into dedicated Deep Research mode with v2 JSON attached)
Build an evidence-first expansion of the existing 264-record database for WoW Forever. Do not build an AH integration; static source-reported gold/hour and XP/hour are sufficient. Prioritize actual solo AoE routes, then solo boss, stealth, gathering, and unusual methods. Search YouTube long-form videos, Shorts, small channels, descriptions, chapters, accessible transcripts and comments; Reddit posts and nested comments, Blizzard EU/US forums, publicly accessible community forums and Discord posts, and creator guides. Search by creator, zone, individual mob, dungeon wing, item, class/spec, and localized terms (English, German, French, Spanish, Portuguese, Korean where practical). Use directories primarily as leads, not as evidence of actual performance. Prefer recent post-hotfix demonstrations but retain historical observations as such. Follow related videos and creator catalogs, including low-view videos. Do not claim to have watched inaccessible videos or read inaccessible comments. Record missing access explicitly.

For each candidate, identify exact location/route, mobs, minimum and recommended player level, demonstrated class/spec, alternate classes and why they could or could not do it, pull size, melee/caster mix, key mechanics, gear/talents/profession requirements, loot, actual reported gold/hour and XP/hour, session duration, raw vs vendor vs AH-valued income, whether rare loot is included, date, game version, and URL plus timestamp/comment permalink where available. Rate class compatibility separately from earnings: demonstrated, plausible/conditional, unsuitable, unknown. No class may inherit another class's reported performance. Do not infer gold rates from video titles as measured averages. Separate title claims from transcript-confirmed reports and player session logs. Mark contested, patched, exploit-dependent or beta-only routes; exclude them from default recommendations. Preserve original IDs and distinguish new routes from additional evidence for existing ones. Prefer 500–1000 genuinely distinct records across the whole project, but no padding or artificial duplicates; report actual coverage and outstanding gaps. Export JSON patch with new_farms, existing_farm_updates, sources, research_gaps and validation notes; follow existing schema. Include Markdown summary and source inventory. Prioritize Prot Paladin, MM/Survival Hunter, Frost Mage, then Feral/Balance Druid, Warrior, Rogue, Shaman, Warlock and Priest. Include level 1–60 XP farms and hybrid XP/gold. Report unknown values as null.

## Newly surfaced evidence leads (not a completed import or verified rates)
These URLs were not present in the v2 source registry at inspection. Some routes may already exist in v2; merge evidence rather than duplicate them.

| Lead | Class | Report | Source and caveat |
|---|---|---|---|
| Burning Steppes Black Broodlings and nearby mobs | Hunter 60, Skinning 300 | 69g/h in title; description describes a one-hour test | https://www.youtube.com/watch?v=iMO2X4QReVk — video search metadata only; full video unavailable |
| Dire Maul East solo | Warlock | 40–100g/h title claim | https://www.youtube.com/watch?v=xTgZNHdJdZU — metadata only; route and earnings breakdown not inspected |
| BRD pickpocket + bosses | Rogue 60, Lockpicking 250 | 77g latest session, ~80g/h optimized; pickpocket only ~45g/h | https://www.youtube.com/watch?v=COf2UaKmQb4 — secondary caption index https://wowforevercompass.com/videos/ (0:02, 1:15, 1:26, 11:23); Nov 30; patch recheck |
| Zul'Farrak solo with/without event | Feral Druid | ~100g/h with Enchanting, 65–75 without | https://www.youtube.com/watch?v=ABQKm9HmS3s — secondary index, Dec 4, results at 15:53; patch recheck |
| Open-world trolls, exact location to verify | Class not confirmed from index excerpt | 800g over 10h | https://www.youtube.com/watch?v=BjzXZkJ8RlU — index summarizes creator description; rare drops included; Dec 2 |
| Zul'Farrak solo | Fury Warrior | No rate established here | https://www.youtube.com/watch?v=knYaK6ycY9w — Dec 13 index; inspect route |
| Western Plaguelands mining + grinding | Fresh 60 Warrior | ~30g in one hour, 4–5g repairs reported | https://www.reddit.com/r/wowforever/comments/1yhtur3/tried_some_of_these_spots/ — Dec 10 anecdote, exact camp unknown |
| Riverglades crabs | Class unspecified | No hourly rate; ~2g total, tender crab meat 8s reported | https://www.reddit.com/r/wowforever/comments/1xzzqvb/whats_good_ways_of_making_gold_if_you_are_not_a/ — Nov 25 comment; XP/gold candidate |
| Southern Shimmering Flats basilisks near kodo bones | Paladin 60 historically | No rate | https://www.reddit.com/r/wowforever/comments/1y7heec/okay_real_talk_how_do_people_make_50100ghour/ — explicitly Vanilla/Classic, not Forever validation |
| ZF and Uldaman stealth bosses, interruption-friendly | Druid | No hourly rate established | https://www.reddit.com/r/wowforeverhome/comments/1yn8euo/is_there_a_good_noncompetitive_way_to_get_gold_at/ — Dec 17 thread; avoid disputed gate bypass |
| Historical solo AoE routes and earnings | Mage, others | Examples include ST 72 mobs ~60g/h; historical Classic only | https://eu.forums.blizzard.com/en/wow/t/solo-aoe-dungeon-farming-is-not-boosting-or-botting-and-has-nowhere-near-the-impact-people-make-it-out-to-be/640653 — Nov 9; explicitly prior Classic versions |
| Rank 1 Blizzard pull technique | Mage | No rate | https://www.youtube.com/watch?v=oiRZENQWunE — Liljaina Short, Dec 6, points to full Sunken Temple guide |

## Discovery seed
https://wowforevercompass.com/videos/ — creator video index with some caption-derived timestamped summaries. Explore Frostadamus, Topfrag, NickTew, Foozy, Spottman, PILAV TV, Liljaina, TempOH, plus related smaller channels. Sources are leads, not independent confirmations. YouTube direct page opens failed for several videos in the current research environment. No private forums or Discord history was accessed.


---

# Part 2 — YouTube transcripts, Shorts, comments and visual evidence

## A. Tool selection and setup

Claude's built-in web search/research alone should not be assumed to provide full YouTube transcripts or reliable access to comments and frames. Claude Code can use external tools when they are installed and authorized. Evaluate these options; use the smallest reliable combination rather than installing everything.

| Tool / project | Potential purpose | Caveat |
|---|---|---|
| [yt-mcp](https://github.com/thiagohmuzzi/yt-mcp) | MCP video metadata, timestamps/captions and sampled frames | Candidate primary MCP; inspect current README, release/source, commands and dependencies before installing |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Video/Shorts metadata, channel/playlist enumeration, available captions, optional permitted downloads | Availability changes; obey platform terms and access restrictions |
| [youtube-transcript-api](https://github.com/jdepoix/youtube-transcript-api) | Fetch available transcript tracks and timestamped segments | Can fail due to unavailable captions or network restrictions |
| [youtube-captions-mcp](https://github.com/Solem-dev/youtube-captions-mcp) | Alternate caption-focused MCP candidate | Verify current features and installation instructions |
| [TranscriptFetch MCP](https://github.com/TranscriptFetch/youtube-transcript-mcp) | Alternate discovery/transcript candidate | Verify service terms, costs and limits |
| [FFmpeg](https://ffmpeg.org/) | Extract selected frames/audio from media that may lawfully be processed | Local tool, not a source of captions on its own |
| [Whisper](https://github.com/openai/whisper) | Local speech-to-text fallback for permitted media lacking captions | Transcription can mishear game-specific terminology; resource costs |
| [YouTube Data API](https://developers.google.com/youtube/v3) | Official metadata, discovery, channel uploads and accessible public comment threads | Requires configuration/key and quota; official captions endpoints are not unrestricted transcript access |
| [YTAPI](https://ytapi.dev/) / [TubeTranscript](https://tubetranscript.io/youtube-transcript-mcp) | Commercial alternatives if free tooling is insufficient | Optional only; verify pricing, permissions and coverage, never incur costs without approval |

### Windows example — candidate yt-mcp setup

These are example commands from the previous discussion, not a tested installation. Confirm the current repository documentation, CLI entry point and `claude mcp add --help` first. Review third-party code and dependencies, preferably pin a reviewed release or commit instead of blindly running a moving Git branch. Use project scope where practical; user scope is optional if the owner wants it available to all projects.

```powershell
winget install astral-sh.uv
# Optional for frame/audio extraction; verify winget package selection:
winget install ffmpeg
# Example registration using the project's advertised entry point:
claude mcp add youtube --scope user -- uvx --from git+https://github.com/thiagohmuzzi/yt-mcp yt-mcp
claude mcp list
```

Restart Claude Code if necessary and inspect the server's actual advertised tools. Candidate tool names from the previous discussion were `youtube_info`, `youtube_transcript`, and `youtube_frames`; do not assume they are present until tested. No server guarantees access to all videos. Do not bypass authentication, platform restrictions, rate limits, CAPTCHA or private community access. Keep secrets outside Git and exported datasets.

### Initial smoke test

Use a small set of relevant public videos, including one Short, one long-form video, one older/possibly outdated farm and one with useful captions. The seed videos in Part 1 are suitable starting points. Test discovery, metadata, captions, timestamps, accessible comments and frame extraction separately. Verify whether the installed Claude environment can actually inspect the resulting images. Record the status for each capability as working, partial, unavailable or not tested. If a method fails, try another permitted method, or mark the evidence unavailable; do not fabricate results.

## B. Research pipeline to build

Create a persistent, resumable workflow with the following stages:

1. **Discovery:** search long-form videos, Shorts, channels, playlists, related videos, web search, Reddit posts and nested comments, Blizzard EU/US forums, small public forums and publicly accessible Discord discussions. Do not require popular creators or a minimum view count. Seed with the creators listed in Part 1, then follow smaller related channels and comment recommendations. Search in English, German and other languages where practical. Search each class/spec, zone, individual camp/mob, dungeon wing, item and level band separately. Include post-nerf and obscure/underrated terms. Record search terms, sources explored and dates.
2. **Canonicalization:** normalize video IDs (watch, Shorts and shortened URLs), comment permalinks and source URLs; deduplicate reposts, mirrored guides and repeat mentions. A Short and full video about the same route can both be evidence, not automatically separate farms. Track discovered, queued, attempted, extracted, analyzed, rejected and imported sources.
3. **Metadata:** capture video ID, canonical URL, channel, title, description, chapters, publication date, duration and views when available. Preserve separate recording/test dates when actually stated. Do not treat upload date as a confirmed game patch.
4. **Transcripts:** retrieve available manually supplied or auto-generated captions with start/end times; preserve language and track type. Prefer original captions and translate for analysis only when needed. Use an authorized alternative extraction tool if the first fails. If captions are absent and processing the underlying media is permitted, offer local Whisper as an optional fallback. Keep transcript artifacts in a local research cache only as permitted; do not ship complete transcripts in the FarmForever database.
5. **Comments:** fetch accessible comments and relevant replies with permalinks and dates, prioritizing creator corrections, pinned comments, alternative routes, class/spec changes, actual user test results and post-hotfix reports. Treat anonymous anecdotes as lower-confidence evidence. Do not treat a repeated claim as independent corroboration. Do not infer access to private Discord content.
6. **Frame analysis:** where access and permitted processing allow, extract targeted stills rather than downloading everything. Focus on intro/map, route turns, pull setup, talents/gear, minimap coordinates, LootAppraiser/FarmTracker/XP trackers, end-of-run summaries and chapter boundaries. Inspect frames near transcript mentions of rates, loot or location. Verify visible values, units, session duration and whether totals are gross/net. Record exact timestamps and what was visible. Do not invent a numeric reading from a blurry tracker or guess coordinates from unrelated footage.
7. **Extraction:** research agents produce structured candidate records and individual observations from each source. Parallelize independent class/zone/video queues only within tool and provider limits. Cache results, avoid repeated requests, record access failures and retry conservatively with backoff. Separate direct evidence from interpretation.
8. **Verification:** independently check exact game version, class viability, patch status, route identity, performance claims and duplicate records. Consult official hotfix notes where relevant. Classic, Era, Season of Discovery, Hardcore, private server and Forever footage are not interchangeable. Conflicting rates remain separate observations. Retain historical data but exclude invalid routes from default recommendations.
9. **Merge and validation:** add only distinct new farms; attach further observations to existing stable IDs; generate validated JSON output and audit report. Do not silently overwrite evidence or personal session records. Never inflate counts by creating one duplicate per compatible class, source, item, or language.

## C. Targeted searches and work queues

- `wow forever prot paladin aoe farm underrated`, `wow forever paladin reflect farm after nerf`, `wow forever paladin solo dungeon farm`
- `wow forever hunter trap farm hyperspawn`, `wow forever hunter solo dungeon farm`, `wow forever hunter aoe grind level 30 40 50`
- `wow forever mage aoe leveling xp per hour`, `wow forever mage solo farm after hotfix`
- `wow forever feral solo boss farm`, `wow forever warrior aoe farm`, `wow forever rogue pickpocket route`
- `wow forever gold farm site:youtube.com/shorts`, `wow forever farming spot site:reddit.com`, `wow forever aoe farm site:eu.forums.blizzard.com`
- Repeat across every individual zone, mob, material, dungeon/wing, class/spec and level bracket. Search localized terms such as `versteckter Goldfarm Spot`, `AoE leveln`, and equivalent terminology in other languages. Include older Classic sources only as explicitly unverified Forever candidates.

Recommended independent queues: (1) Protection Paladin; (2) Hunter MM/Survival and BM; (3) Frost Mage; (4) Feral/Balance Druid, Warrior and Rogue; (5) Warlock, Priest and Shaman; (6) XP levels 1–60; (7) dungeon sub-routes; (8) every outdoor zone; (9) hidden community/international discoveries; (10) gathering, professions and unusual farms; (11) patch and deduplication audit. Overlap in discovery is expected; merge by route identity. Report actual progress and gaps, not just planned work.

## D. Data requirements for every farm

The existing v2 JSON has top-level `metadata`, `statistics`, `sources` (keyed registry) and `farms` (array). Read its actual field definitions and sample records before changing anything. Preserve existing `id`, `source_ids`, `class_viability`, `primary_specs`, `reported_gold`, `xp_per_hour`, `status`, `record_kind`, `aoe_research_status`, `rate_display_policy`, `eligible_for_default_gold_ranking` and other fields. Extend compatibly or provide a migration; do not introduce a conflicting replacement schema.

Each record must identify:

- Location, zone/dungeon wing, entrance, coordinates/map when supported, route/loop and reset method; exact mobs, mob levels, density, respawn, melee/caster composition, risks and likely competition where known.
- Objective (XP, gold, materials, reputation, rare loot or hybrid), farm type, player level range, faction, group/solo conditions and relevant professions.
- Best class/spec, demonstrated classes, conditional alternatives, unsuitable and unknown classes, with reasons and class-specific requirements. Include all existing 14 spec profiles. Distinguish melee reflect/block, ranged kiting/traps, roots/slow, stealth/boss and ordinary single-target routes. Do not mark generic profitable mobs as demonstrated AoE farms without evidence.
- Gear, talents, consumables, professions, pull size, class-specific route strategy and execution difficulty, when supported. Distinguish source-reported mechanics from analyst inference; no exploit-dependent routes in active recommendations.
- Static gold/hour and XP/hour as reported by a video/guide/comment or clearly derived from a documented amount and duration. No live AH service. Attach observations to the actual class/spec and conditions, not every compatible class. Keep raw gold, vendor loot, AH-valued loot, repairs, consumables, profession income, rare/jackpot drops and realized sale income distinct if disclosed. Do not assume gross estimates are net profit.
- Exact source URL, video timestamp or comment permalink, creator/channel, publication and test date, patch/version, evidence method and confidence. Preserve discrepancies and pre/post-nerf status. Unknown values remain null.

### Performance and evidence rules

Evidence labels should distinguish primary visible tracker/frame, primary transcript with explicit claim, creator description/chapter, title-only claim, firsthand community anecdote, secondary guide/directory, derived observation and theoretical candidate. A title saying `100g/h` is a title claim, not a verified hour-long run. An on-screen tracker may itself use AH-valued inventory, not actual realized income. A one-hour test is not a long-term average. Where a source reports an amount over a known duration, store both inputs and the derived rate. Never infer rates from incomplete footage or invent numbers. Store multiple reports for different gear levels, classes, server conditions, dates and patches.

Class suitability is independent of evidence that a route exists. Use the existing recommended/conditional/unsuitable/unknown semantics where compatible; record separately whether a class actually demonstrated the route. An inferred alternative class cannot inherit another class's gold/hour or XP/hour. Preserve source-specific confidence and reasons.

## E. Local research artifacts and delivery

Suggested directory structure (adapt to the existing repository):

```text
research/
  README.md
  config.example.*
  discovery/         # search queues, channel/video registry, coverage
  cache/             # permitted local metadata/captions/frames, not shipped
  extracted/         # per-source structured observations
  validation/        # dedupe, patch checks, schema validation
  output/
    FarmForever_Research_Expansion.json
    FarmForever_Research_Merged.json
    FarmForever_Source_Audit.md
    FarmForever_Research_Summary.md
```

Export an expansion patch with `new_farms`, `existing_farm_updates`, `sources`, `research_gaps`, and validation notes; also produce a merged v2-compatible full database for convenient import. The actual desktop app should receive structured facts and source links, not downloaded videos, whole transcripts or comments. Keep original IDs and ensure re-import is idempotent. Include source timestamps for deep links, e.g. `https://www.youtube.com/watch?v=VIDEO_ID&t=123s`. For comments use actual permalinks when available. Preserve source URLs and evidence classification, including inaccessible-source flags.

Validate the final output: unique farm IDs, valid source references, supported enum values, no invented numeric fields, sensible player/mob level ranges, class profiles present for every record, no historical/nerfed routes accidentally promoted to active ranking, no rate copied to an untested class, no duplicates due to video aliases or multiple source mentions. Report counts for genuinely new routes, existing route evidence updates, confirmed Forever farms, historical/unverified candidates, AoE routes, class coverage, rates backed by actual sessions, rates that are title-only and missing XP/hour. Report counts by source type, language, zone and level bracket as useful. List unresolved gaps and failed extraction attempts. Do not claim completion based on a target count.

## F. Acceptance criteria

The owner should be able to give the output directly to Claude Code for FarmForever Desktop import. The resulting app can show a farmer's best class/spec, required character level, gear, route and reported performance, with a clickable source, date and reliability status. Static historical rates are sufficient. Research tooling is reusable for later updates but is not part of the ordinary app runtime. No live Auction House prices, no paid services without approval, no unsupported earnings, no silent duplicate inflation.

**Current limitations:** This handoff specifies the workflow and candidate external tools; it does not certify their present availability, security, installed state, or successful extraction. The existing 264-record JSON contains a mixture of source-supported farms, historical data and untested candidates. Audit rather than assume all of those records are current and verified.
