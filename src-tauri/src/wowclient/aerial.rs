//! Aerial views of farm spots from the user's *own local* client: the minimap textures (pre-rendered top-down images
//! of the terrain with buildings and trees, one per 533⅓-yard map tile) around a spot, placed with UiMapAssignment so
//! zone coordinates (0–100 %) line up exactly. Results stay in the app data folder.

use super::{blp, casc, db2};
use crate::error::{AppError, AppResult};
use crate::i18n::tr;
use serde::Serialize;
use std::collections::HashMap;

const DB_UI_MAP_ASSIGNMENT: i64 = 1_957_219;
/// World definition files of the two continents (file data IDs, stable across Classic builds).
const WDT: &[(u32, i64)] = &[(0, 775_971), (1, 782_779)];
const TILE_YARDS: f64 = 1600.0 / 3.0;

fn bad(what: &str) -> AppError {
    AppError::new("wow_aerial", tr(format!("Luftbild nicht lesbar ({what})"), format!("Cannot read aerial view ({what})")))
}

#[derive(Debug, Clone, Copy)]
pub struct Assignment {
    pub map_id: u32,
    pub ui_min: [f64; 2],
    pub ui_max: [f64; 2],
    /// world min x/y, max x/y
    pub region: [f64; 4],
}

#[derive(Default)]
pub struct AerialIndex {
    /// UiMap ID → assignment (largest region on a continent)
    pub assign: HashMap<u32, Assignment>,
    /// map ID → minimap texture file data ID per tile (row-major 64 × 64, 0 = none)
    pub minimap: HashMap<u32, Vec<u32>>,
}

impl AerialIndex {
    pub fn load(client: &casc::Client) -> AppResult<AerialIndex> {
        let mut ids: Vec<i64> = vec![DB_UI_MAP_ASSIGNMENT];
        ids.extend(WDT.iter().map(|w| w.1));
        let files = client.read_fdids(&ids)?;
        let t = db2::parse(files.get(&DB_UI_MAP_ASSIGNMENT).ok_or_else(|| bad("UiMapAssignment"))?)?;
        // UiMin[2], UiMax[2], Region[6], ID, UiMapID (relation), OrderIndex, MapID, AreaID, …
        let mut out = AerialIndex::default();
        for r in &t.rows {
            if r.fields.len() < 7 || r.fields[0].len() != 2 || r.fields[2].len() != 6 {
                return Err(bad("UiMapAssignment layout"));
            }
            let fl = |i: usize, k: usize| f32::from_bits(r.fields[i][k]) as f64;
            let map_id = r.fields[6].first().copied().unwrap_or(u32::MAX);
            let Some(ui) = r.relation else { continue };
            if !WDT.iter().any(|w| w.0 == map_id) {
                continue;
            }
            let a = Assignment { map_id, ui_min: [fl(0, 0), fl(0, 1)], ui_max: [fl(1, 0), fl(1, 1)], region: [fl(2, 0), fl(2, 1), fl(2, 3), fl(2, 4)] };
            let area = (a.region[2] - a.region[0]) * (a.region[3] - a.region[1]);
            let better = out.assign.get(&ui).is_none_or(|o| area > (o.region[2] - o.region[0]) * (o.region[3] - o.region[1]));
            if a.ui_max[0] > a.ui_min[0] && a.ui_max[1] > a.ui_min[1] && area > 0.0 && better {
                out.assign.insert(ui, a);
            }
        }
        for (map_id, fdid) in WDT {
            if let Some(b) = files.get(fdid) {
                if let Some(m) = parse_maid(b) {
                    out.minimap.insert(*map_id, m);
                }
            }
        }
        Ok(out)
    }
}

/// WDT `MAID` chunk: 64 × 64 entries of 8 file data IDs; the minimap texture is the last one.
fn parse_maid(b: &[u8]) -> Option<Vec<u32>> {
    let mut p = 0;
    while p + 8 <= b.len() {
        let id = &b[p..p + 4];
        let size = u32::from_le_bytes(b[p + 4..p + 8].try_into().ok()?) as usize;
        if id == b"DIAM" || id == b"MAID" {
            let body = b.get(p + 8..p + 8 + size)?;
            if body.len() < 4096 * 32 {
                return None;
            }
            return Some((0..4096).map(|i| u32::from_le_bytes(body[i * 32 + 28..i * 32 + 32].try_into().unwrap())).collect());
        }
        p += 8 + size;
    }
    None
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Aerial {
    #[serde(skip)]
    pub png: Vec<u8>,
    pub width: u32,
    pub height: u32,
    /// zone coordinates (0–100) of the image edges: left, top, right, bottom
    pub zone_box: [f64; 4],
    /// yards per image pixel
    pub yards_per_px: f64,
    pub tiles: u32,
    pub tiles_missing: u32,
}

impl Assignment {
    /// zone % → world (x north, y west)
    fn world(&self, zx: f64, zy: f64) -> (f64, f64) {
        let (u, v) = (zx / 100.0, zy / 100.0);
        let fu = (u - self.ui_min[0]) / (self.ui_max[0] - self.ui_min[0]);
        let fv = (v - self.ui_min[1]) / (self.ui_max[1] - self.ui_min[1]);
        (self.region[2] - fv * (self.region[2] - self.region[0]), self.region[3] - fu * (self.region[3] - self.region[1]))
    }
    /// yards per zone percent along x (east) and y (south)
    fn yards_per_pct(&self) -> (f64, f64) {
        ((self.region[3] - self.region[1]) / (self.ui_max[0] - self.ui_min[0]) / 100.0, (self.region[2] - self.region[0]) / (self.ui_max[1] - self.ui_min[1]) / 100.0)
    }
}

/// Renders the minimap around zone point (cx, cy) with a half-size of at least `radius_pct`. `max_px` = longest edge.
pub fn render(client: &casc::Client, idx: &AerialIndex, ui_map: u32, cx: f64, cy: f64, radius_pct: f64, max_px: u32) -> AppResult<Aerial> {
    let a = *idx.assign.get(&ui_map).ok_or_else(|| AppError::not_found(tr("Für diese Zone gibt es kein Luftbild", "No aerial view for this zone")))?;
    let maid = idx.minimap.get(&a.map_id).ok_or_else(|| bad("WDT"))?;
    let (ypx, ypy) = a.yards_per_pct();
    // half extent in yards: generous around the spawn area, at least 160 yd, at most 1400 yd, 16:10 frame
    let half_w = (radius_pct * ypx.max(ypy) * 1.7).clamp(160.0, 1400.0);
    let half_h = half_w * 0.62;
    let (wx, wy) = a.world(cx, cy);
    // world box: x north (top = max x), y west (left = max y)
    let (top, bottom, left, right) = (wx + half_h, wx - half_h, wy + half_w, wy - half_w);
    let tile_of = |w: f64| 32.0 - w / TILE_YARDS; // continuous tile coordinate
    let (tx0, tx1) = (tile_of(left), tile_of(right)); // columns
    let (ty0, ty1) = (tile_of(top), tile_of(bottom)); // rows
    let cols: Vec<i32> = (tx0.floor() as i32..=tx1.floor() as i32).filter(|c| (0..64).contains(c)).collect();
    let rows: Vec<i32> = (ty0.floor() as i32..=ty1.floor() as i32).filter(|r| (0..64).contains(r)).collect();
    if cols.is_empty() || rows.is_empty() || cols.len() * rows.len() > 36 {
        return Err(bad("tile range"));
    }
    let want: Vec<(i32, i32, i64)> = rows.iter().flat_map(|r| cols.iter().map(move |c| (*r, *c))).map(|(r, c)| (r, c, maid[(r * 64 + c) as usize] as i64)).collect();
    let files = client.read_fdids(&want.iter().map(|w| w.2).filter(|f| *f > 0).collect::<Vec<_>>())?;
    let mut tiles: HashMap<(i32, i32), blp::Rgba> = HashMap::new();
    for (r, c, f) in &want {
        if let Some(img) = files.get(f).and_then(|d| blp::decode(d).ok()) {
            tiles.insert((*r, *c), img);
        }
    }
    let tile_px = tiles.values().map(|t| t.width).max().ok_or_else(|| AppError::not_found(tr("Keine Minimap-Kacheln verfügbar", "No minimap tiles available")))? as f64;
    // output size
    let (src_w, src_h) = ((tx1 - tx0) * tile_px, (ty1 - ty0) * tile_px);
    let scale = (max_px as f64 / src_w.max(src_h)).min(1.5);
    let (w, h) = ((src_w * scale).round().max(1.0) as u32, (src_h * scale).round().max(1.0) as u32);
    let mut rgb = vec![0u8; (w * h * 3) as usize];
    for py in 0..h {
        let ty = ty0 + (py as f64 + 0.5) / h as f64 * (ty1 - ty0);
        for px in 0..w {
            let tx = tx0 + (px as f64 + 0.5) / w as f64 * (tx1 - tx0);
            let (r, c) = (ty.floor() as i32, tx.floor() as i32);
            let o = ((py * w + px) * 3) as usize;
            let Some(t) = tiles.get(&(r, c)) else {
                rgb[o..o + 3].copy_from_slice(&[18, 22, 28]);
                continue;
            };
            // bilinear sample inside the tile
            let fx = ((tx - c as f64) * t.width as f64 - 0.5).clamp(0.0, t.width as f64 - 1.0);
            let fy = ((ty - r as f64) * t.height as f64 - 0.5).clamp(0.0, t.height as f64 - 1.0);
            let (x0, y0) = (fx.floor() as usize, fy.floor() as usize);
            let (x1, y1) = ((x0 + 1).min(t.width as usize - 1), (y0 + 1).min(t.height as usize - 1));
            let (ax, ay) = (fx - x0 as f64, fy - y0 as f64);
            let tw = t.width as usize;
            for k in 0..3 {
                let p = |x: usize, y: usize| t.pixels[(y * tw + x) * 4 + k] as f64;
                let v = p(x0, y0) * (1.0 - ax) * (1.0 - ay) + p(x1, y0) * ax * (1.0 - ay) + p(x0, y1) * (1.0 - ax) * ay + p(x1, y1) * ax * ay;
                rgb[o + k] = v.round().clamp(0.0, 255.0) as u8;
            }
        }
    }
    let mut png_out = vec![];
    {
        let mut e = png::Encoder::new(&mut png_out, w, h);
        e.set_color(png::ColorType::Rgb);
        e.set_depth(png::BitDepth::Eight);
        e.write_header().map_err(|_| bad("png"))?.write_image_data(&rgb).map_err(|_| bad("png"))?;
    }
    // image edges back to zone %
    let zone_x = |wy: f64| ((a.region[3] - wy) / (a.region[3] - a.region[1]) * (a.ui_max[0] - a.ui_min[0]) + a.ui_min[0]) * 100.0;
    let zone_y = |wx: f64| ((a.region[2] - wx) / (a.region[2] - a.region[0]) * (a.ui_max[1] - a.ui_min[1]) + a.ui_min[1]) * 100.0;
    Ok(Aerial {
        png: png_out,
        width: w,
        height: h,
        zone_box: [zone_x(left), zone_y(top), zone_x(right), zone_y(bottom)],
        yards_per_px: half_w * 2.0 / w as f64,
        tiles: tiles.len() as u32,
        tiles_missing: (want.len() - tiles.len()) as u32,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn world_and_back() {
        let a = Assignment { map_id: 0, ui_min: [0.0, 0.0], ui_max: [1.0, 1.0], region: [-1000.0, -2000.0, 1000.0, 2000.0] };
        let (wx, wy) = a.world(0.0, 0.0);
        assert_eq!((wx, wy), (1000.0, 2000.0)); // top-left = north-west
        let (wx, wy) = a.world(100.0, 100.0);
        assert_eq!((wx, wy), (-1000.0, -2000.0));
        let (ypx, ypy) = a.yards_per_pct();
        assert_eq!((ypx, ypy), (40.0, 20.0));
    }

    #[test]
    fn maid_parse_needs_chunk() {
        assert!(parse_maid(b"MVER\x04\0\0\0\x12\0\0\0").is_none());
        let mut b = b"DIAM".to_vec();
        b.extend_from_slice(&(4096u32 * 32).to_le_bytes());
        let mut body = vec![0u8; 4096 * 32];
        body[28..32].copy_from_slice(&7u32.to_le_bytes());
        b.extend(body);
        assert_eq!(parse_maid(&b).unwrap()[0], 7);
    }
}
