//! Creature models from the user's *own local* client: CreatureDisplayInfo → CreatureModelData → M2 (+ .skin, BLP
//! textures). The mesh is posed in the first frame of the "Stand" animation (bind pose if that animation lives in an
//! external file) and returned as plain arrays for the WebGL viewer. Nothing is downloaded or redistributed; results
//! stay in the app data folder as a cache.

use super::{blp, casc, db2};
use crate::error::{AppError, AppResult};
use crate::i18n::tr;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Client database files (file data IDs, stable across Classic builds).
const DB_CREATURE_DISPLAY_INFO: i64 = 1_108_759;
const DB_CREATURE_MODEL_DATA: i64 = 1_365_368;
const DB_CREATURE_DISPLAY_INFO_EXTRA: i64 = 1_264_997;
const DB_TEXTURE_FILE_DATA: i64 = 982_459;

/// Bump when the output format or posing changes (invalidates the on-disk cache).
pub const MODEL_FORMAT: u32 = 5;
/// Largest texture edge kept for the viewer.
const MAX_TEX: u32 = 512;

fn bad(what: &str) -> AppError {
    AppError::new("wow_model", tr(format!("Modell nicht lesbar ({what})"), format!("Cannot read model ({what})")))
}

#[derive(Debug, Clone, Copy, Default)]
pub struct DisplayRow {
    pub model_id: u32,
    pub scale: f32,
    pub extra: u32,
    pub tex: [u32; 3],
}

/// The few client tables needed to resolve a creature display ID to files.
#[derive(Default)]
pub struct ModelTables {
    pub display: HashMap<u32, DisplayRow>,
    /// CreatureModelData ID → M2 file data ID
    pub model_file: HashMap<u32, u32>,
    /// CreatureDisplayInfoExtra ID → baked texture material resource (classic-size, HD)
    pub extra_bake: HashMap<u32, (u32, u32)>,
    /// MaterialResourcesID → texture file data IDs
    pub material_tex: HashMap<u32, Vec<u32>>,
}

fn f32f(v: u32) -> f32 {
    f32::from_bits(v)
}

impl ModelTables {
    pub fn load(client: &casc::Client) -> AppResult<ModelTables> {
        let ids = [DB_CREATURE_DISPLAY_INFO, DB_CREATURE_MODEL_DATA, DB_CREATURE_DISPLAY_INFO_EXTRA, DB_TEXTURE_FILE_DATA];
        let files = client.read_fdids(&ids)?;
        let get = |id: i64| files.get(&id).ok_or_else(|| bad("table")).and_then(|b| db2::parse(b));
        let cdi = get(DB_CREATURE_DISPLAY_INFO)?;
        let cmd = get(DB_CREATURE_MODEL_DATA)?;
        let f = |r: &db2::Row, i: usize| r.fields.get(i).and_then(|v| v.first()).copied().unwrap_or(0);
        let mut out = ModelTables::default();
        // CreatureDisplayInfo (WoW: Forever layout): ID, ModelID, SoundID, SizeClass, CreatureModelScale, Alpha, BloodID,
        // ExtendedDisplayInfoID, … , TextureVariationFileDataID[…] last
        let n = cdi.rows.first().map(|r| r.fields.len()).unwrap_or(0);
        if n < 10 {
            return Err(bad("CreatureDisplayInfo layout"));
        }
        let extra_col = detect_extra_column(&cdi, files.get(&DB_CREATURE_DISPLAY_INFO_EXTRA).and_then(|b| db2::parse(b).ok()).as_ref());
        for r in &cdi.rows {
            let tex = r.fields.last().cloned().unwrap_or_default();
            out.display.insert(
                r.id,
                DisplayRow {
                    model_id: f(r, 1),
                    scale: f32f(f(r, 4)).clamp(0.05, 20.0),
                    extra: extra_col.map(|c| f(r, c)).unwrap_or(0),
                    tex: [tex.first().copied().unwrap_or(0), tex.get(1).copied().unwrap_or(0), tex.get(2).copied().unwrap_or(0)],
                },
            );
        }
        // CreatureModelData: GeoBox[6], Flags, FileDataID, …
        for r in &cmd.rows {
            out.model_file.insert(r.id, f(r, 2));
        }
        if let Some(Ok(t)) = files.get(&DB_CREATURE_DISPLAY_INFO_EXTRA).map(|b| db2::parse(b)) {
            // ID, DisplayRaceID, DisplaySexID, DisplayClassID, Flags, BakeMaterialResourcesID, HDBakeMaterialResourcesID
            let k = t.rows.first().map(|r| r.fields.len()).unwrap_or(0);
            if k >= 6 {
                for r in &t.rows {
                    out.extra_bake.insert(r.id, (f(r, k - 2), f(r, k - 1)));
                }
            }
        }
        if let Some(Ok(t)) = files.get(&DB_TEXTURE_FILE_DATA).map(|b| db2::parse(b)) {
            // FileDataID, UsageType + relation MaterialResourcesID
            for r in &t.rows {
                if let Some(m) = r.relation {
                    out.material_tex.entry(m).or_default().push(f(r, 0));
                }
            }
        }
        Ok(out)
    }
}

/// The ExtendedDisplayInfoID column is the one whose non-zero values almost all are CreatureDisplayInfoExtra IDs.
fn detect_extra_column(cdi: &db2::Table, extra: Option<&db2::Table>) -> Option<usize> {
    let extra = extra?;
    let ids: std::collections::HashSet<u32> = extra.rows.iter().map(|r| r.id).collect();
    let n = cdi.rows.first()?.fields.len();
    (2..n.saturating_sub(1))
        .filter(|c| cdi.rows.first().is_some_and(|r| r.fields[*c].len() == 1))
        .map(|c| {
            let (mut hit, mut nz) = (0usize, 0usize);
            for r in &cdi.rows {
                let v = r.fields[c][0];
                if v != 0 {
                    nz += 1;
                    hit += ids.contains(&v) as usize;
                }
            }
            (c, hit, nz)
        })
        .filter(|(c, hit, nz)| {
            let distinct: std::collections::HashSet<u32> = cdi.rows.iter().map(|r| r.fields[*c][0]).collect();
            *hit > 500 && *hit * 10 >= *nz * 9 && distinct.len() > 200
        })
        .max_by_key(|(_, hit, _)| *hit)
        .map(|(c, _, _)| c)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeshGroup {
    pub start: u32,
    pub count: u32,
    /// index into `textures`, -1 = untextured
    pub tex: i32,
    /// M2 blend mode: 0 opaque, 1 alpha key, 2 alpha, 3+ additive/modulate
    pub blend: u16,
    pub two_sided: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatureModel {
    pub display_id: u32,
    pub format: u32,
    /// base64 little-endian f32 x/y/z (Y up), u/v; u32 indices
    pub positions: String,
    pub normals: String,
    pub uvs: String,
    pub indices: String,
    pub groups: Vec<MeshGroup>,
    /// PNG data URLs
    pub textures: Vec<String>,
    /// min x/y/z, max x/y/z of the posed mesh
    pub bounds: [f32; 6],
    pub scale: f32,
    pub humanoid: bool,
}

// ---------------------------------------------------------------- binary helpers
struct B<'a>(&'a [u8]);
impl B<'_> {
    fn u16(&self, i: usize) -> Option<u16> {
        self.0.get(i..i + 2).map(|s| u16::from_le_bytes([s[0], s[1]]))
    }
    fn i16(&self, i: usize) -> Option<i16> {
        self.u16(i).map(|v| v as i16)
    }
    fn u32(&self, i: usize) -> Option<u32> {
        self.0.get(i..i + 4).map(|s| u32::from_le_bytes(s.try_into().unwrap()))
    }
    fn f32(&self, i: usize) -> Option<f32> {
        self.u32(i).map(f32::from_bits)
    }
    /// M2Array: (count, offset)
    fn arr(&self, i: usize) -> Option<(usize, usize)> {
        Some((self.u32(i)? as usize, self.u32(i + 4)? as usize))
    }
}

/// Splits a chunked M2 (MD21 …) into the MD20 body and the file ID chunks.
struct M2File<'a> {
    md20: &'a [u8],
    skin_ids: Vec<u32>,
    tex_ids: Vec<u32>,
    has_skeleton_file: bool,
}

fn split_m2(b: &[u8]) -> Option<M2File<'_>> {
    if b.get(0..4)? == b"MD20" {
        return Some(M2File { md20: b, skin_ids: vec![], tex_ids: vec![], has_skeleton_file: false });
    }
    let mut out = M2File { md20: &[], skin_ids: vec![], tex_ids: vec![], has_skeleton_file: false };
    let mut p = 0;
    while p + 8 <= b.len() {
        let id = &b[p..p + 4];
        let size = u32::from_le_bytes(b[p + 4..p + 8].try_into().unwrap()) as usize;
        let body = b.get(p + 8..p + 8 + size)?;
        let ids = || body.chunks_exact(4).map(|c| u32::from_le_bytes(c.try_into().unwrap())).collect::<Vec<_>>();
        match id {
            b"MD21" => out.md20 = body,
            b"SFID" => out.skin_ids = ids(),
            b"TXID" => out.tex_ids = ids(),
            b"SKID" => out.has_skeleton_file = true,
            _ => {}
        }
        p += 8 + size;
    }
    (out.md20.get(0..4)? == b"MD20").then_some(out)
}

type M4 = [f32; 16]; // column-major

fn m_mul(a: &M4, b: &M4) -> M4 {
    let mut r = [0f32; 16];
    for c in 0..4 {
        for row in 0..4 {
            r[c * 4 + row] = (0..4).map(|k| a[k * 4 + row] * b[c * 4 + k]).sum();
        }
    }
    r
}
fn m_ident() -> M4 {
    let mut m = [0f32; 16];
    m[0] = 1.0;
    m[5] = 1.0;
    m[10] = 1.0;
    m[15] = 1.0;
    m
}
fn m_trans(x: f32, y: f32, z: f32) -> M4 {
    let mut m = m_ident();
    m[12] = x;
    m[13] = y;
    m[14] = z;
    m
}
fn m_scale(x: f32, y: f32, z: f32) -> M4 {
    let mut m = m_ident();
    m[0] = x;
    m[5] = y;
    m[10] = z;
    m
}
fn m_quat(x: f32, y: f32, z: f32, w: f32) -> M4 {
    let n = (x * x + y * y + z * z + w * w).sqrt().max(1e-6);
    let (x, y, z, w) = (x / n, y / n, z / n, w / n);
    [
        1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + z * w), 2.0 * (x * z - y * w), 0.0,
        2.0 * (x * y - z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + x * w), 0.0,
        2.0 * (x * z + y * w), 2.0 * (y * z - x * w), 1.0 - 2.0 * (x * x + y * y), 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]
}
fn m_apply(m: &M4, v: [f32; 3], w: f32) -> [f32; 3] {
    [
        m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * w,
        m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * w,
        m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * w,
    ]
}

/// First keyframe of an M2Track for sequence `seq` (or of its global sequence). None = no data in this file.
fn track_first(m: &B, track_at: usize, seq: usize, elem: usize) -> Option<usize> {
    let global = m.i16(track_at + 2)?;
    let (n, off) = m.arr(track_at + 12)?; // values: M2Array<M2Array<T>>
    let s = if global >= 0 { 0 } else { seq };
    if s >= n {
        return None;
    }
    let (cnt, voff) = m.arr(off + s * 8)?;
    (cnt > 0 && voff + elem <= m.0.len()).then_some(voff)
}

fn comp_q(v: i16) -> f32 {
    (if v < 0 { v as f32 + 32768.0 } else { v as f32 - 32767.0 }) / 32767.0
}

/// Bone matrices of the first "Stand" frame (identity where the animation data is external).
fn stand_pose(m: &B) -> Option<Vec<M4>> {
    let (nseq, seq_off) = m.arr(28)?;
    let stand = (0..nseq).find(|i| m.u16(seq_off + i * 64) == Some(0));
    let stand = match stand {
        Some(s) if m.u32(seq_off + s * 64 + 12).unwrap_or(0) & 0x20 != 0 => Some(s),
        _ => None,
    };
    let (nb, boff) = m.arr(44)?;
    if nb > 2048 {
        return None;
    }
    let mut mats: Vec<M4> = Vec::with_capacity(nb);
    for i in 0..nb {
        let at = boff + i * 88;
        let parent = m.i16(at + 8)?;
        let pivot = [m.f32(at + 76)?, m.f32(at + 80)?, m.f32(at + 84)?];
        let mut local = m_ident();
        if let Some(s) = stand {
            let t = track_first(m, at + 16, s, 12).map(|o| [m.f32(o).unwrap_or(0.0), m.f32(o + 4).unwrap_or(0.0), m.f32(o + 8).unwrap_or(0.0)]).unwrap_or([0.0; 3]);
            let q = track_first(m, at + 36, s, 8)
                .map(|o| [comp_q(m.i16(o).unwrap_or(0)), comp_q(m.i16(o + 2).unwrap_or(0)), comp_q(m.i16(o + 4).unwrap_or(0)), comp_q(m.i16(o + 6).unwrap_or(32767))])
                .unwrap_or([0.0, 0.0, 0.0, 1.0]);
            let sc = track_first(m, at + 56, s, 12).map(|o| [m.f32(o).unwrap_or(1.0), m.f32(o + 4).unwrap_or(1.0), m.f32(o + 8).unwrap_or(1.0)]).unwrap_or([1.0; 3]);
            let sc = if sc.iter().all(|v| v.is_finite() && v.abs() < 100.0) { sc } else { [1.0; 3] };
            local = m_mul(&m_trans(pivot[0], pivot[1], pivot[2]), &m_mul(&m_trans(t[0], t[1], t[2]), &m_mul(&m_quat(q[0], q[1], q[2], q[3]), &m_mul(&m_scale(sc[0], sc[1], sc[2]), &m_trans(-pivot[0], -pivot[1], -pivot[2])))));
        }
        let world = if parent >= 0 && (parent as usize) < mats.len() { m_mul(&mats[parent as usize], &local) } else { local };
        mats.push(world);
    }
    Some(mats)
}

fn b64(bytes: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        s.push(T[(n >> 18) as usize & 63] as char);
        s.push(T[(n >> 12) as usize & 63] as char);
        s.push(if c.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        s.push(if c.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    s
}
fn b64_f32(v: &[f32]) -> String {
    b64(&v.iter().flat_map(|f| f.to_le_bytes()).collect::<Vec<_>>())
}

/// BLP → PNG data URL (downscaled to `MAX_TEX`).
fn texture_png(data: &[u8]) -> Option<String> {
    let img = blp::decode(data).ok()?;
    let (mut w, mut h, mut px) = (img.width, img.height, img.pixels);
    while w > MAX_TEX || h > MAX_TEX {
        let (nw, nh) = ((w / 2).max(1), (h / 2).max(1));
        let mut out = vec![0u8; (nw * nh * 4) as usize];
        for y in 0..nh {
            for x in 0..nw {
                for k in 0..4 {
                    let s: u32 = [(0, 0), (1, 0), (0, 1), (1, 1)]
                        .iter()
                        .map(|(dx, dy)| px[(((y * 2 + dy).min(h - 1) * w + (x * 2 + dx).min(w - 1)) * 4 + k) as usize] as u32)
                        .sum();
                    out[((y * nw + x) * 4 + k) as usize] = (s / 4) as u8;
                }
            }
        }
        (w, h, px) = (nw, nh, out);
    }
    let mut buf = vec![];
    {
        let mut e = png::Encoder::new(&mut buf, w, h);
        e.set_color(png::ColorType::Rgba);
        e.set_depth(png::BitDepth::Eight);
        e.write_header().ok()?.write_image_data(&px).ok()?;
    }
    Some(format!("data:image/png;base64,{}", b64(&buf)))
}

/// HD character models carry every customisation geoset; well above the old models' vertex counts.
const MAX_VERTICES: usize = 600_000;
const HD_VERTICES: usize = 20_000;

/// Geosets shown by default: the base mesh (0) and the first variant of every group (x01); for humanoids ears (702) and
/// the first real face (3202 – 3201 is only a stub in the HD character models).
fn default_geoset(id: u16, humanoid: bool) -> bool {
    if humanoid {
        let g = id / 100;
        return match g {
            0 => id == 0,
            7 => id == 702,
            32 => id == 3202,
            _ => id % 100 == 1,
        };
    }
    id == 0 || id % 100 == 1 || (id < 100 && id > 0 && id == 1)
}

/// Builds the posed, textured mesh of one creature display.
pub fn extract(client: &casc::Client, t: &ModelTables, display_id: u32) -> AppResult<CreatureModel> {
    let d = *t.display.get(&display_id).ok_or_else(|| AppError::not_found(tr("Anzeige-ID nicht im Client", "Display ID not in client")))?;
    let m2_id = *t.model_file.get(&d.model_id).filter(|v| **v > 0).ok_or_else(|| bad("CreatureModelData"))?;
    let raw = client.read_fdid(m2_id as i64).ok_or_else(|| AppError::not_found(tr("Modelldatei nicht lokal vorhanden", "Model file not available locally")))?;
    let file = split_m2(&raw).ok_or_else(|| bad("M2"))?;
    let m = B(file.md20);
    let skin_id = *file.skin_ids.first().ok_or_else(|| bad("skin"))?;
    let humanoid = d.extra != 0;

    // textures referenced by the model
    let (ntex, tex_off) = m.arr(80).ok_or_else(|| bad("textures"))?;
    let (nv, voff) = m.arr(60).ok_or_else(|| bad("vertices"))?;
    if nv == 0 || nv > MAX_VERTICES || voff + nv * 48 > m.0.len() {
        return Err(bad("vertices"));
    }
    // humanoid NPCs wear a baked skin texture; HD character models (many vertices) use the HD bake
    let bake: Vec<u32> = if humanoid {
        let (sd, hd) = t.extra_bake.get(&d.extra).copied().unwrap_or((0, 0));
        let pick = |mr: u32| t.material_tex.get(&mr).filter(|v| !v.is_empty()).cloned();
        let order = if nv > HD_VERTICES { [hd, sd] } else { [sd, hd] };
        order.into_iter().filter(|v| *v > 0).find_map(pick).unwrap_or_default()
    } else {
        vec![]
    };
    let tex_fdid: Vec<u32> = (0..ntex.min(64))
        .map(|i| {
            let ty = m.u32(tex_off + i * 16).unwrap_or(u32::MAX);
            match ty {
                0 => file.tex_ids.get(i).copied().unwrap_or(0),
                1 => bake.first().copied().unwrap_or(0),
                11..=13 => d.tex[(ty - 11) as usize],
                _ => 0,
            }
        })
        .collect();
    let mut want: Vec<i64> = tex_fdid.iter().filter(|v| **v > 0).map(|v| *v as i64).collect();
    want.push(skin_id as i64);
    let files = client.read_fdids(&want)?;
    let skin = files.get(&(skin_id as i64)).ok_or_else(|| bad("skin file"))?;
    let s = B(skin);
    if s.0.get(0..4) != Some(b"SKIN") {
        return Err(bad("skin header"));
    }

    // vertices are posed lazily: only those the visible sections use end up in the output (HD models carry many
    // geoset variants that are never shown)
    let pose = if file.has_skeleton_file { None } else { stand_pose(&m) };
    let vertex = |i: usize| -> ([f32; 3], [f32; 3], [f32; 2]) {
        let at = voff + i * 48;
        let p = [m.f32(at).unwrap(), m.f32(at + 4).unwrap(), m.f32(at + 8).unwrap()];
        let n = [m.f32(at + 20).unwrap(), m.f32(at + 24).unwrap(), m.f32(at + 28).unwrap()];
        let (mut pp, mut nn) = (p, n);
        if let Some(mats) = &pose {
            let (mut ap, mut an, mut wsum) = ([0f32; 3], [0f32; 3], 0f32);
            for k in 0..4 {
                let w = m.0[at + 12 + k] as f32 / 255.0;
                let bi = m.0[at + 16 + k] as usize;
                if w <= 0.0 || bi >= mats.len() {
                    continue;
                }
                let tp = m_apply(&mats[bi], p, 1.0);
                let tn = m_apply(&mats[bi], n, 0.0);
                for c in 0..3 {
                    ap[c] += tp[c] * w;
                    an[c] += tn[c] * w;
                }
                wsum += w;
            }
            if wsum > 0.01 && ap.iter().all(|v| v.is_finite()) {
                pp = ap.map(|v| v / wsum);
                nn = an;
            }
        }
        // M2: X forward, Y left, Z up → viewer: Y up
        let l = (nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]).sqrt().max(1e-6);
        ([pp[0], pp[2], -pp[1]], [nn[0] / l, nn[2] / l, -nn[1] / l], [m.f32(at + 32).unwrap(), m.f32(at + 36).unwrap()])
    };

    // skin: local vertex list, triangle indices, sections, batches
    let (nlv, lvoff) = s.arr(4).ok_or_else(|| bad("skin"))?;
    let (nidx, idxoff) = s.arr(12).ok_or_else(|| bad("skin"))?;
    let (nsub, suboff) = s.arr(28).ok_or_else(|| bad("skin"))?;
    let (nbat, batoff) = s.arr(36).ok_or_else(|| bad("skin"))?;
    let local: Vec<u32> = (0..nlv).map(|i| s.u16(lvoff + i * 2).unwrap_or(0) as u32).collect();
    let tri: Vec<u16> = (0..nidx).map(|i| s.u16(idxoff + i * 2).unwrap_or(0)).collect();
    let (ntl, tloff) = m.arr(128).ok_or_else(|| bad("texture lookup"))?;
    let (nmat, matoff) = m.arr(112).ok_or_else(|| bad("materials"))?;

    let mut tex_slot: HashMap<u32, i32> = HashMap::new();
    let mut textures: Vec<String> = vec![];
    let mut indices: Vec<u32> = vec![];
    let mut groups: Vec<MeshGroup> = vec![];
    let mut seen_section: std::collections::HashSet<usize> = Default::default();
    for b in 0..nbat {
        let at = batoff + b * 24;
        let section = s.u16(at + 4).unwrap_or(0) as usize;
        let mat = s.u16(at + 10).unwrap_or(0) as usize;
        let combo = s.u16(at + 16).unwrap_or(0) as usize;
        if section >= nsub || !seen_section.insert(section) {
            continue; // extra texture layers of the same section are not blended
        }
        let sat = suboff + section * 48;
        let geoset = s.u16(sat).unwrap_or(0);
        if !default_geoset(geoset, humanoid) {
            continue;
        }
        let level = s.u16(sat + 2).unwrap_or(0) as usize;
        let istart = s.u16(sat + 8).unwrap_or(0) as usize + (level << 16);
        let icount = s.u16(sat + 10).unwrap_or(0) as usize;
        let tex_index = if combo < ntl { m.u16(tloff + combo * 2).map(|v| v as usize) } else { None };
        let fdid = tex_index.and_then(|i| tex_fdid.get(i)).copied().unwrap_or(0);
        let slot = if fdid == 0 {
            -1
        } else if let Some(sl) = tex_slot.get(&fdid) {
            *sl
        } else {
            let sl = files.get(&(fdid as i64)).and_then(|d| texture_png(d)).map(|png| {
                textures.push(png);
                textures.len() as i32 - 1
            });
            let sl = sl.unwrap_or(-1);
            tex_slot.insert(fdid, sl);
            sl
        };
        if slot < 0 && humanoid {
            continue; // hair/cape without their customisation textures
        }
        let (flags, blend) = if mat < nmat { (m.u16(matoff + mat * 4).unwrap_or(0), m.u16(matoff + mat * 4 + 2).unwrap_or(0)) } else { (0, 0) };
        let start = indices.len() as u32;
        for k in istart..(istart + icount).min(tri.len()) {
            let lv = tri[k] as usize;
            if let Some(g) = local.get(lv) {
                if (*g as usize) < nv {
                    indices.push(*g);
                }
            }
        }
        let count = indices.len() as u32 - start;
        let count = count - count % 3;
        indices.truncate((start + count) as usize);
        if count > 0 {
            groups.push(MeshGroup { start, count, tex: slot, blend, two_sided: flags & 0x4 != 0 });
        }
    }
    if groups.is_empty() {
        return Err(bad("no visible geometry"));
    }
    // compact: renumber the used vertices, pose only those, and take their bounds
    let mut remap: HashMap<u32, u32> = HashMap::new();
    let (mut pos, mut nrm, mut uv) = (vec![], vec![], vec![]);
    let mut bounds = [f32::MAX, f32::MAX, f32::MAX, f32::MIN, f32::MIN, f32::MIN];
    for i in indices.iter_mut() {
        let next = remap.len() as u32;
        let id = *remap.entry(*i).or_insert_with(|| {
            let (p, n, t) = vertex(*i as usize);
            for c in 0..3 {
                bounds[c] = bounds[c].min(p[c]);
                bounds[c + 3] = bounds[c + 3].max(p[c]);
            }
            pos.extend_from_slice(&p);
            nrm.extend_from_slice(&n);
            uv.extend_from_slice(&t);
            next
        });
        *i = id;
    }
    Ok(CreatureModel {
        display_id,
        format: MODEL_FORMAT,
        positions: b64_f32(&pos),
        normals: b64_f32(&nrm),
        uvs: b64_f32(&uv),
        indices: b64(&indices.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<_>>()),
        groups,
        textures,
        bounds,
        scale: d.scale,
        humanoid,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_matches_reference() {
        assert_eq!(b64(b""), "");
        assert_eq!(b64(b"f"), "Zg==");
        assert_eq!(b64(b"fo"), "Zm8=");
        assert_eq!(b64(b"foobar"), "Zm9vYmFy");
    }

    #[test]
    fn quaternion_identity_and_compression() {
        assert!((comp_q(32767) - 0.0).abs() < 1e-6 || (comp_q(-1) - 1.0).abs() < 1e-3);
        let m = m_quat(0.0, 0.0, 0.0, 1.0);
        assert_eq!(m, m_ident());
        let p = m_apply(&m_mul(&m_trans(1.0, 2.0, 3.0), &m_scale(2.0, 2.0, 2.0)), [1.0, 1.0, 1.0], 1.0);
        assert_eq!(p, [3.0, 4.0, 5.0]);
    }

    #[test]
    fn geoset_defaults() {
        assert!(default_geoset(0, false));
        assert!(default_geoset(101, false));
        assert!(!default_geoset(102, false));
        assert!(default_geoset(702, true));
        assert!(default_geoset(3202, true));
        assert!(!default_geoset(3201, true));
        assert!(!default_geoset(5, true));
    }

    #[test]
    fn rejects_garbage_m2() {
        assert!(split_m2(b"nope").is_none());
    }
}

/// Test helper: (geoset id, texture type of its first batch) for every section of a display's model.
#[cfg(test)]
pub(crate) fn debug_sections(client: &casc::Client, t: &ModelTables, display_id: u32) -> Vec<(u16, u32, usize)> {
    let d = t.display[&display_id];
    let raw = client.read_fdid(t.model_file[&d.model_id] as i64).unwrap();
    let file = split_m2(&raw).unwrap();
    let m = B(file.md20);
    let skin = client.read_fdid(file.skin_ids[0] as i64).unwrap();
    let s = B(&skin);
    let (nsub, suboff) = s.arr(28).unwrap();
    let (nbat, batoff) = s.arr(36).unwrap();
    let (ntl, tloff) = m.arr(128).unwrap();
    let (_, tex_off) = m.arr(80).unwrap();
    (0..nsub)
        .map(|i| {
            let geoset = s.u16(suboff + i * 48).unwrap_or(0);
            let tri = s.u16(suboff + i * 48 + 10).unwrap_or(0) as usize;
            let ty = (0..nbat)
                .find(|b| s.u16(batoff + b * 24 + 4) == Some(i as u16))
                .and_then(|b| s.u16(batoff + b * 24 + 16).map(|c| c as usize))
                .filter(|c| *c < ntl)
                .and_then(|c| m.u16(tloff + c * 2))
                .and_then(|ti| m.u32(tex_off + ti as usize * 16))
                .unwrap_or(u32::MAX);
            (geoset, ty, tri)
        })
        .collect()
}
