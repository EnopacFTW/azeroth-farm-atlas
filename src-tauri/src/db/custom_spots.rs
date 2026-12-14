//! Spots the user builds from database mobs ("own spots").
//!
//! The definition (zone, mobs, optional circle, title, note) lives in user.db. Everything the game queries need
//! (centre, hull, level range, tags, main drops, Classic vendor model) is derived from game.db on save – with the same
//! rules as the seed build for community spots – and written next to the definition. The game connection attaches
//! user.db read-only and shadows `spots`, `spot_npcs`, `spot_items` and `spot_points` with TEMP views (seed ∪ own), so
//! finder, atlas, spot detail, compare and tracker treat own spots like any other spot. After a seed update the
//! derived rows are rebuilt from the stored definitions.

use crate::error::{AppError, AppResult};
use crate::i18n::tr;
use crate::market::model::now_iso;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;

pub const ID_PREFIX: &str = "user:";
const MAX_NPCS: usize = 25;

const SPOT_COLS: &str = "id, slug, kind, title_en, title_de, zone_id, level_min, level_max, center_x, center_y, radius, spawn_count, tags, \
  professions, has_elite, has_rare, is_instance, req_skill_type, req_skill, hull_json, route_json, route_kind, route_curated, generated, \
  src_core, avg_coin_copper, model_vendor_copper_per_kill, model_vendor_partial, farmable_by";

/// user.db migration 3. The derived tables mirror the seed tables column for column (see the views below).
pub const MIGRATION_SQL: &str = r#"
CREATE TABLE user_spots (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL, kind TEXT NOT NULL, title_en TEXT NOT NULL, title_de TEXT NOT NULL, zone_id INTEGER NOT NULL,
  level_min INTEGER, level_max INTEGER, center_x REAL, center_y REAL, radius REAL, spawn_count INTEGER NOT NULL,
  tags TEXT NOT NULL, professions TEXT NOT NULL, has_elite INTEGER NOT NULL, has_rare INTEGER NOT NULL, is_instance INTEGER NOT NULL,
  req_skill_type TEXT, req_skill INTEGER, hull_json TEXT, route_json TEXT, route_kind TEXT, route_curated INTEGER NOT NULL,
  generated INTEGER NOT NULL, src_core TEXT NOT NULL, avg_coin_copper INTEGER, model_vendor_copper_per_kill INTEGER,
  model_vendor_partial INTEGER, farmable_by TEXT,
  def_json TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE user_spot_npcs (spot_id TEXT NOT NULL, npc_id INTEGER NOT NULL, spawn_count INTEGER NOT NULL);
CREATE INDEX idx_user_spot_npcs_spot ON user_spot_npcs(spot_id);
CREATE INDEX idx_user_spot_npcs_npc ON user_spot_npcs(npc_id);
CREATE TABLE user_spot_items (spot_id TEXT NOT NULL, item_id INTEGER NOT NULL, context TEXT NOT NULL, rate REAL,
  forever_confirmed INTEGER NOT NULL, rank INTEGER NOT NULL);
CREATE INDEX idx_user_spot_items_spot ON user_spot_items(spot_id);
CREATE INDEX idx_user_spot_items_item ON user_spot_items(item_id);
CREATE TABLE user_spot_points (spot_id TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id INTEGER NOT NULL, x REAL NOT NULL, y REAL NOT NULL);
CREATE INDEX idx_user_spot_points_spot ON user_spot_points(spot_id);
"#;

/// Attaches user.db (read-only, like the game connection) and shadows the spot tables with seed ∪ own spots.
/// Must run before `PRAGMA query_only` (TEMP views are schema changes).
pub fn attach_views(game: &Connection, user_db: &Path) -> AppResult<()> {
    game.execute("ATTACH DATABASE ?1 AS u", [user_db.to_string_lossy().to_string()])?;
    let views = [
        ("spots", SPOT_COLS, "user_spots"),
        ("spot_npcs", "spot_id, npc_id, spawn_count", "user_spot_npcs"),
        ("spot_items", "spot_id, item_id, context, rate, forever_confirmed, rank", "user_spot_items"),
        ("spot_points", "spot_id, entity_type, entity_id, x, y", "user_spot_points"),
    ];
    for (name, cols, own) in views {
        game.execute_batch(&format!("CREATE TEMP VIEW {name} AS SELECT {cols} FROM main.{name} UNION ALL SELECT {cols} FROM u.{own};"))?;
    }
    Ok(())
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub r: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomSpotDef {
    #[serde(default)]
    pub id: Option<String>,
    pub title: String,
    pub zone_id: u32,
    pub npc_ids: Vec<u32>,
    /// Only spawns inside this circle count (centre in map %, radius in y-%, see in_area); None = all spawns in the zone.
    #[serde(default)]
    pub area: Option<Area>,
    #[serde(default)]
    pub note: Option<String>,
    /// Counts as an AoE spot (finder filter "AoE spots").
    #[serde(default)]
    pub aoe: bool,
}

struct Npc {
    id: u32,
    name: String,
    level_min: Option<i64>,
    level_max: Option<i64>,
    rank: i64,
    can_skin: Option<i64>,
    min_coin: Option<i64>,
    max_coin: Option<i64>,
    in_classic: bool,
    hostile: bool,
    friendly_to: Option<String>,
    zone_id: Option<u32>,
    points: Vec<(f64, f64)>,
}

struct Derived {
    spot: Vec<rusqlite::types::Value>,
    npcs: Vec<(u32, usize)>,
    points: Vec<(u32, f64, f64)>,
    items: Vec<(u32, String, Option<f64>, bool)>,
}

const fn skinning_skill_for_level(level: i64) -> i64 {
    if level <= 20 {
        let v = (level - 10) * 10;
        if v < 1 { 1 } else { v }
    } else {
        level * 5
    }
}

/// Zone maps are 3:2, so one x-% is 1.5 times as long as one y-%: the radius is in y-% and the circle is round on the map.
pub fn in_area(a: Area, x: f64, y: f64) -> bool {
    ((x - a.x) * 1.5).hypot(y - a.y) <= a.r
}

fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

fn convex_hull(points: &[(f64, f64)]) -> Vec<(f64, f64)> {
    let mut pts: Vec<(f64, f64)> = points.to_vec();
    pts.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1)));
    pts.dedup();
    if pts.len() < 3 {
        return pts;
    }
    let cross = |o: (f64, f64), a: (f64, f64), b: (f64, f64)| (a.0 - o.0) * (b.1 - o.1) - (a.1 - o.1) * (b.0 - o.0);
    let mut lower: Vec<(f64, f64)> = Vec::new();
    for &p in &pts {
        while lower.len() >= 2 && cross(lower[lower.len() - 2], lower[lower.len() - 1], p) <= 0.0 {
            lower.pop();
        }
        lower.push(p);
    }
    let mut upper: Vec<(f64, f64)> = Vec::new();
    for &p in pts.iter().rev() {
        while upper.len() >= 2 && cross(upper[upper.len() - 2], upper[upper.len() - 1], p) <= 0.0 {
            upper.pop();
        }
        upper.push(p);
    }
    lower.pop();
    upper.pop();
    lower.extend(upper);
    lower
}

fn validate(def: &CustomSpotDef) -> AppResult<()> {
    let t = def.title.trim();
    if t.is_empty() || t.chars().count() > 80 {
        return Err(AppError::invalid(tr("Titel muss 1–80 Zeichen lang sein", "Title must be 1–80 characters")));
    }
    if def.npc_ids.is_empty() || def.npc_ids.len() > MAX_NPCS {
        return Err(AppError::invalid(tr(format!("1–{MAX_NPCS} Mobs auswählen"), format!("Pick 1–{MAX_NPCS} mobs"))));
    }
    if def.note.as_deref().is_some_and(|n| n.chars().count() > 2000) {
        return Err(AppError::invalid(tr("Notiz ist zu lang (max. 2000 Zeichen)", "Note is too long (max. 2000 characters)")));
    }
    if let Some(a) = def.area {
        let ok = |v: f64| v.is_finite() && (0.0..=100.0).contains(&v);
        if !ok(a.x) || !ok(a.y) || !(a.r.is_finite() && a.r >= 0.5 && a.r <= 100.0) {
            return Err(AppError::invalid(tr("Ungültiger Bereich (x/y 0–100, Radius 0,5–100)", "Invalid area (x/y 0–100, radius 0.5–100)")));
        }
    }
    if let Some(id) = &def.id {
        if !id.starts_with(ID_PREFIX) || id.len() > 64 {
            return Err(AppError::invalid(tr("Ungültige Spot-ID", "Invalid spot ID")));
        }
    }
    Ok(())
}

/// Derives the spot rows from game.db. Reads only `main.*` tables (never the merged views).
fn derive(game: &Connection, id: &str, def: &CustomSpotDef) -> AppResult<Derived> {
    let zone_kind: String = game
        .query_row("SELECT kind FROM main.zones WHERE id = ?1", [def.zone_id], |r| r.get(0))
        .optional()?
        .ok_or_else(|| AppError::invalid(tr("Zone nicht gefunden", "Zone not found")))?;
    let instance = matches!(zone_kind.as_str(), "dungeon" | "raid" | "battleground");

    let mut seen = HashSet::new();
    let mut npcs: Vec<Npc> = Vec::new();
    let mut st_npc = game.prepare_cached(
        "SELECT id, COALESCE(name_de, name_en), name_en, level_min, level_max, COALESCE(rank, 0), can_skin, min_coin, max_coin, in_classic, hostile,
           friendly_to, zone_id FROM main.npcs WHERE id = ?1",
    )?;
    let mut st_pts = game.prepare_cached("SELECT x, y FROM main.npc_spawns WHERE npc_id = ?1 AND zone_id = ?2")?;
    for &nid in &def.npc_ids {
        if !seen.insert(nid) {
            continue;
        }
        let mut n = st_npc
            .query_row([nid], |r| {
                Ok(Npc {
                    id: r.get(0)?,
                    name: if crate::i18n::is_english() { r.get(2)? } else { r.get(1)? },
                    level_min: r.get(3)?,
                    level_max: r.get(4)?,
                    rank: r.get(5)?,
                    can_skin: r.get(6)?,
                    min_coin: r.get(7)?,
                    max_coin: r.get(8)?,
                    in_classic: r.get::<_, i64>(9)? == 1,
                    hostile: r.get::<_, i64>(10)? == 1,
                    friendly_to: r.get(11)?,
                    zone_id: r.get(12)?,
                    points: vec![],
                })
            })
            .optional()?
            .ok_or_else(|| AppError::invalid(tr(format!("NPC {nid} nicht in der Datenbank"), format!("NPC {nid} not in the database"))))?;
        for p in st_pts.query_map(params![nid, def.zone_id], |r| Ok((r.get::<_, f64>(0)?, r.get::<_, f64>(1)?)))? {
            let (x, y) = p?;
            if def.area.is_none_or(|a| in_area(a, x, y)) {
                n.points.push((x, y));
            }
        }
        if n.points.is_empty() && !(instance && n.zone_id == Some(def.zone_id)) {
            return Err(AppError::invalid(tr(
                format!("{} hat {} keine Spawnpunkte", n.name, if def.area.is_some() { "im gewählten Bereich" } else { "in dieser Zone" }),
                format!("{} has no spawn points {}", n.name, if def.area.is_some() { "in the chosen area" } else { "in this zone" }),
            )));
        }
        npcs.push(n);
    }
    // most spawns first, like the community spots
    npcs.sort_by(|a, b| b.points.len().cmp(&a.points.len()));
    let weight = |n: &Npc| n.points.len().max(1) as f64;

    // loot of the picked mobs: (npc, item, context, rate, min, max, source, vendor_sell, is_cloth)
    type LootRow = (u32, u32, String, Option<f64>, f64, f64, String, Option<i64>, bool);
    let mut loot: Vec<LootRow> = Vec::new();
    let mut st_loot = game.prepare_cached(
        "SELECT l.item_id, l.context, l.rate, COALESCE(l.min_qty, 1), COALESCE(l.max_qty, 1), l.source_id, i.vendor_sell, i.is_cloth
         FROM main.loot l JOIN main.items i ON i.id = l.item_id WHERE l.source_type = 'npc' AND l.source_entity_id = ?1",
    )?;
    for n in &npcs {
        for r in st_loot.query_map([n.id], |r| {
            Ok((n.id, r.get::<_, u32>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<f64>>(2)?, r.get::<_, f64>(3)?, r.get::<_, f64>(4)?,
                r.get::<_, String>(5)?, r.get::<_, Option<i64>>(6)?, r.get::<_, i64>(7)? == 1))
        })? {
            loot.push(r?);
        }
    }

    // tags (same rules as the community spots in scripts/data-build.mjs)
    let any_skin = npcs.iter().any(|n| n.can_skin == Some(1));
    let has_rare = npcs.iter().any(|n| n.rank == 2 || n.rank == 4);
    let has_elite = npcs.iter().any(|n| matches!(n.rank, 1..=3));
    let mut tags = vec!["xp"];
    if any_skin {
        tags.push("skinning");
    }
    if loot.iter().any(|l| l.8 && l.2 == "normal_kill" && l.3.is_none_or(|r| r > 0.0)) {
        tags.push("cloth");
    }
    if npcs.iter().any(|n| n.max_coin.unwrap_or(0) > 0) {
        tags.push("gold");
    }
    if has_rare {
        tags.push("rare");
    }
    if !loot.is_empty() {
        tags.push("materials");
    }
    if def.aoe {
        tags.push("aoe");
    }
    let mut professions: Vec<&str> = Vec::new();
    for t in &tags {
        let p: &[&str] = match *t {
            "skinning" => &["skinning", "leatherworking"],
            "cloth" => &["tailoring", "first_aid"],
            _ => &[],
        };
        for x in p {
            if !professions.contains(x) {
                professions.push(x);
            }
        }
    }

    // geometry
    let all: Vec<(f64, f64)> = npcs.iter().flat_map(|n| n.points.iter().copied()).collect();
    let (cx, cy, radius) = if all.is_empty() {
        (None, None, None)
    } else {
        let cx = all.iter().map(|p| p.0).sum::<f64>() / all.len() as f64;
        let cy = all.iter().map(|p| p.1).sum::<f64>() / all.len() as f64;
        let r = all.iter().map(|p| (p.0 - cx).hypot(p.1 - cy)).fold(0.0, f64::max);
        (Some(round1(cx)), Some(round1(cy)), Some(round1(r)))
    };
    let hull = if all.len() >= 3 {
        Some(serde_json::to_string(&convex_hull(&all).into_iter().map(|p| [round1(p.0), round1(p.1)]).collect::<Vec<_>>())?)
    } else {
        None
    };

    // Classic vendor model per kill (spawn-weighted over NPCs with Classic data)
    let classic: Vec<&Npc> = npcs.iter().filter(|n| n.in_classic).collect();
    let (avg_coin, vendor_model, partial) = if classic.is_empty() {
        (None, None, None)
    } else {
        let total: f64 = classic.iter().map(|n| weight(n)).sum();
        let (mut coin, mut vendor, mut partial) = (0.0, 0.0, 0);
        for n in &classic {
            let w = weight(n) / total;
            coin += w * (n.min_coin.unwrap_or(0) + n.max_coin.unwrap_or(0)) as f64 / 2.0;
            for l in loot.iter().filter(|l| l.0 == n.id && l.6 == "cmangos_classic" && l.2 == "normal_kill") {
                let Some(rate) = l.3 else { continue };
                match l.7 {
                    Some(sell) => vendor += w * rate * (l.4 + l.5) / 2.0 * sell as f64,
                    None => partial = 1,
                }
            }
        }
        (Some(coin.round() as i64), Some((vendor + coin).round() as i64), Some(partial))
    };

    // main drops: spawn-weighted Classic rate; Forever relation marks the item as confirmed
    let classic_weight: f64 = classic.iter().map(|n| weight(n)).sum();
    let mut agg: BTreeMap<(u32, String), (f64, bool, bool, bool)> = BTreeMap::new(); // weighted, classic, forever, cloth
    let npc_weight: HashMap<u32, f64> = npcs.iter().map(|n| (n.id, weight(n))).collect();
    for l in &loot {
        if l.2 == "quest" {
            continue;
        }
        let a = agg.entry((l.1, l.2.clone())).or_insert((0.0, false, false, l.8));
        if l.6 == "questiedb_forever" {
            a.2 = true;
        } else if let Some(rate) = l.3 {
            a.0 += rate * npc_weight[&l.0];
            a.1 = true;
        }
    }
    let mut ranked: Vec<(u32, String, Option<f64>, bool, bool)> = agg
        .into_iter()
        .map(|((item, ctx), (w, c, f, cloth))| (item, ctx, if c && classic_weight > 0.0 { Some(w / classic_weight) } else { None }, f, cloth))
        .collect();
    ranked.sort_by(|a, b| b.2.unwrap_or(-1.0).total_cmp(&a.2.unwrap_or(-1.0)));
    let items: Vec<(u32, String, Option<f64>, bool)> = ranked
        .into_iter()
        .enumerate()
        .filter(|(i, l)| *i < 10 || l.1 == "skinning" || l.4)
        .take(24)
        .map(|(_, l)| (l.0, l.1, l.2, l.3))
        .collect();

    // faction: mobs friendly to one side can only be farmed by the other
    let sides: HashSet<&str> = npcs
        .iter()
        .map(|n| if n.hostile { "both" } else { match n.friendly_to.as_deref() { Some("A") => "horde", Some("H") => "alliance", _ => "both" } })
        .collect();
    let farmable_by = if sides.len() == 1 && !sides.contains("both") { sides.into_iter().next().map(str::to_string) } else { None };

    let level_min = npcs.iter().filter_map(|n| n.level_min).min();
    let level_max = npcs.iter().filter_map(|n| n.level_max.or(n.level_min)).max();
    let req_skill = npcs.iter().filter(|n| n.can_skin == Some(1)).filter_map(|n| n.level_min).map(skinning_skill_for_level).min();
    let title = def.title.trim().to_string();
    use rusqlite::types::Value as V;
    let opt_i = |v: Option<i64>| v.map(V::Integer).unwrap_or(V::Null);
    let opt_f = |v: Option<f64>| v.map(V::Real).unwrap_or(V::Null);
    let opt_s = |v: Option<String>| v.map(V::Text).unwrap_or(V::Null);
    let spot = vec![
        V::Text(id.to_string()),
        V::Text(id.replace(':', "-")),
        V::Text(if instance { "instance_run" } else { "mob_cluster" }.into()),
        V::Text(title.clone()),
        V::Text(title),
        V::Integer(def.zone_id as i64),
        opt_i(level_min),
        opt_i(level_max),
        opt_f(cx),
        opt_f(cy),
        opt_f(radius),
        V::Integer(if all.is_empty() { npcs.len() } else { all.len() } as i64),
        V::Text(serde_json::to_string(&tags)?),
        V::Text(serde_json::to_string(&professions)?),
        V::Integer(has_elite as i64),
        V::Integer(has_rare as i64),
        V::Integer(instance as i64),
        if any_skin { V::Text("skinning".into()) } else { V::Null },
        opt_i(req_skill),
        opt_s(hull),
        V::Null,
        V::Null,
        V::Integer(0),
        V::Integer(0),
        V::Text("user_defined".into()),
        opt_i(avg_coin),
        opt_i(vendor_model),
        opt_i(partial),
        opt_s(farmable_by),
    ];
    Ok(Derived {
        spot,
        npcs: npcs.iter().map(|n| (n.id, n.points.len())).collect(),
        points: npcs.iter().flat_map(|n| n.points.iter().map(move |p| (n.id, p.0, p.1))).collect(),
        items,
    })
}

fn write(user: &mut Connection, id: &str, def: &CustomSpotDef, d: &Derived, created_at: Option<String>) -> AppResult<()> {
    let now = now_iso();
    let tx = user.transaction()?;
    for t in ["user_spots", "user_spot_npcs", "user_spot_items", "user_spot_points"] {
        let col = if t == "user_spots" { "id" } else { "spot_id" };
        tx.execute(&format!("DELETE FROM {t} WHERE {col} = ?1"), [id])?;
    }
    let mut vals = d.spot.clone();
    let note = def.note.as_deref().map(str::trim).filter(|n| !n.is_empty()).map(str::to_string);
    vals.push(rusqlite::types::Value::Text(serde_json::to_string(def)?));
    vals.push(note.map(rusqlite::types::Value::Text).unwrap_or(rusqlite::types::Value::Null));
    vals.push(rusqlite::types::Value::Text(created_at.unwrap_or_else(|| now.clone())));
    vals.push(rusqlite::types::Value::Text(now));
    let marks = vec!["?"; vals.len()].join(", ");
    tx.execute(&format!("INSERT INTO user_spots ({SPOT_COLS}, def_json, note, created_at, updated_at) VALUES ({marks})"), rusqlite::params_from_iter(vals))?;
    for (nid, count) in &d.npcs {
        tx.execute("INSERT INTO user_spot_npcs (spot_id, npc_id, spawn_count) VALUES (?1, ?2, ?3)", params![id, nid, *count as i64])?;
    }
    for (nid, x, y) in &d.points {
        tx.execute("INSERT INTO user_spot_points (spot_id, entity_type, entity_id, x, y) VALUES (?1, 'npc', ?2, ?3, ?4)", params![id, nid, x, y])?;
    }
    for (rank, (item, ctx, rate, forever)) in d.items.iter().enumerate() {
        tx.execute(
            "INSERT INTO user_spot_items (spot_id, item_id, context, rate, forever_confirmed, rank) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![id, item, ctx, rate, *forever as i64, rank as i64],
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// Creates or updates an own spot; returns its id.
pub fn save(game: &Connection, user: &mut Connection, mut def: CustomSpotDef) -> AppResult<String> {
    validate(&def)?;
    def.title = def.title.trim().to_string();
    let created_at: Option<String> = match &def.id {
        Some(id) => Some(
            user.query_row("SELECT created_at FROM user_spots WHERE id = ?1", [id], |r| r.get(0))
                .optional()?
                .ok_or_else(|| AppError::not_found(tr("Eigener Spot nicht gefunden", "Own spot not found")))?,
        ),
        None => None,
    };
    let id = def.id.clone().unwrap_or_else(|| format!("{ID_PREFIX}{}", uuid::Uuid::new_v4().simple()));
    def.id = Some(id.clone());
    let d = derive(game, &id, &def)?;
    write(user, &id, &def, &d, created_at)?;
    Ok(id)
}

pub fn delete(user: &Connection, id: &str) -> AppResult<()> {
    if !id.starts_with(ID_PREFIX) {
        return Err(AppError::invalid(tr("Nur eigene Spots können gelöscht werden", "Only own spots can be deleted")));
    }
    user.execute_batch("BEGIN")?;
    let r = (|| -> AppResult<()> {
        for t in ["user_spot_npcs", "user_spot_items", "user_spot_points"] {
            user.execute(&format!("DELETE FROM {t} WHERE spot_id = ?1"), [id])?;
        }
        user.execute("DELETE FROM favorites WHERE spot_id = ?1", [id])?;
        user.execute("DELETE FROM user_spots WHERE id = ?1", [id])?;
        Ok(())
    })();
    user.execute_batch(if r.is_ok() { "COMMIT" } else { "ROLLBACK" })?;
    r
}

pub fn list(user: &Connection) -> AppResult<Vec<Value>> {
    let mut st = user.prepare(
        "SELECT json_object('id', id, 'title', title_en, 'zoneId', zone_id, 'levelMin', level_min, 'levelMax', level_max,
           'spawnCount', spawn_count, 'tags', json(tags), 'note', note, 'def', json(def_json), 'createdAt', created_at, 'updatedAt', updated_at)
         FROM user_spots ORDER BY updated_at DESC",
    )?;
    let rows = st.query_map([], |r| r.get::<_, String>(0))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(serde_json::from_str(&r?)?);
    }
    Ok(out)
}

pub fn get(user: &Connection, id: &str) -> AppResult<Option<Value>> {
    let s: Option<String> = user
        .query_row(
            "SELECT json_object('id', id, 'title', title_en, 'zoneId', zone_id, 'note', note, 'def', json(def_json),
               'createdAt', created_at, 'updatedAt', updated_at) FROM user_spots WHERE id = ?1",
            [id],
            |r| r.get(0),
        )
        .optional()?;
    Ok(s.map(|s| serde_json::from_str(&s)).transpose()?)
}

/// After a seed update: derive every own spot again from the new game data. A spot whose mobs vanished keeps its old rows.
pub fn rebuild_all(game: &Connection, user: &mut Connection) -> AppResult<Vec<String>> {
    let defs: Vec<(String, String, String)> = {
        let mut st = user.prepare("SELECT id, def_json, created_at FROM user_spots")?;
        let rows = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?;
        rows.collect::<Result<_, _>>()?
    };
    let mut failed = Vec::new();
    for (id, json, created) in defs {
        let res = serde_json::from_str::<CustomSpotDef>(&json)
            .map_err(AppError::from)
            .and_then(|def| derive(game, &id, &def).and_then(|d| write(user, &id, &def, &d, Some(created))));
        if let Err(e) = res {
            failed.push(format!("{id}: {}", e.message));
        }
    }
    Ok(failed)
}

/// Every NPC that spawns in a zone (or, for instances, belongs to it) with its spawn points – for the spot editor.
pub fn zone_npcs(game: &Connection, zone_id: u32) -> AppResult<Vec<Value>> {
    let mut st = game.prepare(
        "SELECT json_object('id', n.id, 'nameEn', n.name_en, 'nameDe', n.name_de, 'subName', n.sub_name, 'levelMin', n.level_min,
           'levelMax', n.level_max, 'rank', n.rank, 'hostile', n.hostile, 'friendlyTo', n.friendly_to, 'canSkin', n.can_skin,
           'creatureType', n.creature_type, 'service', n.npc_flags > 0, 'displayIds', json(n.display_ids),
           'points', COALESCE((SELECT json_group_array(json_array(ns.x, ns.y)) FROM main.npc_spawns ns WHERE ns.npc_id = n.id AND ns.zone_id = ?1), json('[]')))
         FROM main.npcs n
         WHERE n.id IN (SELECT npc_id FROM main.npc_spawns WHERE zone_id = ?1)
            OR (n.zone_id = ?1 AND (SELECT kind FROM main.zones WHERE id = ?1) IN ('dungeon', 'raid', 'battleground'))
         ORDER BY n.level_min, n.name_en",
    )?;
    let rows = st.query_map([zone_id], |r| r.get::<_, String>(0))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(serde_json::from_str(&r?)?);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> (tempfile::TempDir, Connection, Connection) {
        let dir = tempfile::tempdir().unwrap();
        let user_path = dir.path().join("user.db");
        let user = crate::db::user::open(&user_path, &dir.path().join("backups")).unwrap();
        let game = crate::db::open_game_with_user(&crate::db::test_seed_path(), &user_path).expect("run `npm run data:build` first");
        (dir, game, user)
    }

    fn raptor_ids(game: &Connection) -> Vec<u32> {
        let mut st = game.prepare("SELECT id FROM main.npcs WHERE name_en = 'Mottled Scytheclaw'").unwrap();
        st.query_map([], |r| r.get(0)).unwrap().map(|r| r.unwrap()).collect()
    }

    #[test]
    fn own_spot_appears_in_finder_detail_and_zone_layer() {
        let (_d, game, mut user) = setup();
        let ids = raptor_ids(&game);
        assert!(!ids.is_empty());
        let def = CustomSpotDef { id: None, title: "Meine Raptoren".into(), zone_id: 11, npc_ids: ids.clone(), area: None, note: Some("Test".into()), aoe: true };
        let id = save(&game, &mut user, def).unwrap();
        assert!(id.starts_with(ID_PREFIX));

        let rows = crate::db::game::spot_candidates(&game, &crate::db::game::CandidateQuery { level: 28, below: 12, above: 5, zone_id: Some(11), include_instances: false }).unwrap();
        let own = rows.iter().find(|r| r["id"] == id.as_str()).expect("own spot in finder candidates");
        assert_eq!(own["titleDe"], "Meine Raptoren");
        assert!(own["tags"].as_array().unwrap().iter().any(|t| t == "skinning"));
        assert!(own["tags"].as_array().unwrap().iter().any(|t| t == "aoe"));
        assert!(!own["items"].as_array().unwrap().is_empty(), "main drops derived");
        assert!(rows.iter().any(|r| r["id"] == "mob:wetlands-mottled-scytheclaw"), "seed spots still there");

        let d = crate::db::game::spot_detail(&game, &id).unwrap().unwrap();
        assert!(d["points"].as_array().unwrap().len() >= 5);
        assert!(d["spot"]["hull"].as_array().unwrap().len() >= 3);
        assert!(d["spot"]["modelVendorCopperPerKill"].as_i64().unwrap() > 0);

        let layer = crate::db::game::zone_layer(&game, 11).unwrap();
        assert!(layer["spots"].as_array().unwrap().iter().any(|s| s["id"] == id.as_str()));

        // update keeps the id, delete removes everything
        let mut def2: CustomSpotDef = serde_json::from_value(get(&user, &id).unwrap().unwrap()["def"].clone()).unwrap();
        def2.area = Some(Area { x: own["centerX"].as_f64().unwrap(), y: own["centerY"].as_f64().unwrap(), r: 3.0 });
        assert_eq!(save(&game, &mut user, def2).unwrap(), id);
        let d2 = crate::db::game::spot_detail(&game, &id).unwrap().unwrap();
        assert!(d2["points"].as_array().unwrap().len() < d["points"].as_array().unwrap().len(), "area narrows the spawns");
        assert_eq!(list(&user).unwrap().len(), 1);
        assert_eq!(rebuild_all(&game, &mut user).unwrap().len(), 0);

        delete(&user, &id).unwrap();
        assert!(crate::db::game::spot_detail(&game, &id).unwrap().is_none());
        assert!(list(&user).unwrap().is_empty());
    }

    #[test]
    fn rejects_bad_definitions() {
        let (_d, game, mut user) = setup();
        let ids = raptor_ids(&game);
        let base = CustomSpotDef { id: None, title: "x".into(), zone_id: 11, npc_ids: ids.clone(), area: None, note: None, aoe: false };
        assert!(save(&game, &mut user, CustomSpotDef { title: "  ".into(), ..base.clone() }).is_err());
        assert!(save(&game, &mut user, CustomSpotDef { npc_ids: vec![], ..base.clone() }).is_err());
        assert!(save(&game, &mut user, CustomSpotDef { zone_id: 1, ..base.clone() }).is_err(), "raptors do not spawn in Dun Morogh");
        assert!(save(&game, &mut user, CustomSpotDef { area: Some(Area { x: 1.0, y: 1.0, r: 1.0 }), ..base.clone() }).is_err(), "no spawns in the corner");
        assert!(save(&game, &mut user, CustomSpotDef { id: Some("mob:wetlands-mottled-scytheclaw".into()), ..base.clone() }).is_err(), "seed spots stay read-only");
        assert!(delete(&user, "mob:wetlands-mottled-scytheclaw").is_err());
    }

    #[test]
    fn zone_npcs_lists_spawns() {
        let (_d, game, _user) = setup();
        let rows = zone_npcs(&game, 11).unwrap();
        let raptor = rows.iter().find(|r| r["nameEn"] == "Mottled Scytheclaw").unwrap();
        assert!(raptor["points"].as_array().unwrap().len() >= 5);
    }

    #[test]
    fn hull_is_convex_and_ignores_inner_points() {
        let h = convex_hull(&[(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0), (5.0, 5.0), (5.0, 5.0)]);
        assert_eq!(h.len(), 4);
        assert!(!h.contains(&(5.0, 5.0)));
    }
}
