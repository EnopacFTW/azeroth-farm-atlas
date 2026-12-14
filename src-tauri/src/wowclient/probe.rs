//! Exploration helpers against a real local client (ignored tests only).
#[cfg(test)]
mod tests {
    use crate::wowclient::{casc, db2, detect_installs};
    use std::path::Path;

    #[test]
    #[ignore]
    fn probe_tables() {
        let installs = detect_installs();
        let i = installs.iter().find(|i| i.product == "wowf").unwrap();
        let st = casc::Storage::open(Path::new(&i.root), &i.product).unwrap();
        let idx = st.index().unwrap();
        let ids: std::collections::HashMap<String, i64> = [("Creature", 841631), ("TextureFileData", 982459), ("CreatureDisplayInfo", 1108759), ("CreatureDisplayInfoExtra", 1264997), ("ChrRaces", 1305311), ("ModelFileData", 1337833), ("Map", 1349477), ("CreatureModelData", 1365368), ("UiMapAssignment", 1957219), ("ChrModel", 3384313), ("CharSectionCondition", 2388725)]
            .iter()
            .map(|(n, i)| (n.to_string(), *i as i64))
            .collect();
        println!("{ids:?}");
        let data = idx.read_fdids(&ids.values().copied().collect::<Vec<_>>()).unwrap();
        for (n, id) in &ids {
            let Some(b) = data.get(id) else { println!("{n}: not local"); continue };
            match db2::parse(b) {
                Ok(t) => {
                    let f = t.rows.first().map(|r| r.fields.iter().map(|v| v.len()).collect::<Vec<_>>());
                    println!("{n}: hash {:08X} rows {} fields {:?} rel {:?}", t.layout_hash, t.rows.len(), f, t.rows.first().map(|r| r.relation));
                    for r in t.rows.iter().take(2) {
                        println!("   id {} {:?}", r.id, r.fields);
                    }
                }
                Err(e) => println!("{n}: {e:?} magic {:?}", String::from_utf8_lossy(&b[0..4])),
            }
        }
    }

    #[test]
    #[ignore]
    fn probe_models() {
        let installs = detect_installs();
        let i = installs.iter().find(|i| i.product == "wowf").unwrap();
        let mut c = casc::Client::open(Path::new(&i.root), &i.product).unwrap();
        if std::env::var("MODEL_CDN").is_ok() {
            let f = crate::wowclient::cdn::fetcher(c.cdn_path()).unwrap();
            c = c.with_remote(f);
        }
        let t0 = std::time::Instant::now();
        let t = crate::wowclient::model::ModelTables::load(&c).unwrap();
        println!("tables {:?}: {} displays, {} models, {} extra, {} mats", t0.elapsed(), t.display.len(), t.model_file.len(), t.extra_bake.len(), t.material_tex.len());
        let out = std::env::var("MODEL_DUMP_DIR").unwrap_or_default();
        let ids: Vec<u32> = std::env::var("MODEL_IDS").unwrap_or("382,367,5035,10913,373,987".into()).split(',').map(|s| s.parse().unwrap()).collect();
        let tex: Vec<i64> = t.display.values().map(|d| d.tex[0] as i64).filter(|v| *v > 0).collect();
        let m2: Vec<i64> = t.model_file.values().map(|v| *v as i64).collect();
        let pt = c.present(&tex).unwrap();
        let pm = c.present(&m2).unwrap();
        println!("textures local {}/{}  models local {}/{}", pt.len(), tex.iter().collect::<std::collections::HashSet<_>>().len(), pm.len(), m2.len());
        for id in ids {
            let t1 = std::time::Instant::now();
            println!("display {id}: {:?}", t.display.get(&id));
            if std::env::var("MODEL_SECTIONS").is_ok() {
                println!("  sections {:?}", crate::wowclient::model::debug_sections(&c, &t, id));
            }
            match crate::wowclient::model::extract(&c, &t, id) {
                Ok(m) => {
                    println!("  ok in {:?}: groups {:?} textures {} bounds {:?}", t1.elapsed(), m.groups.iter().map(|g| (g.count, g.tex, g.blend)).collect::<Vec<_>>(), m.textures.len(), m.bounds);
                    if !out.is_empty() {
                        std::fs::write(format!("{out}/{id}.json"), serde_json::to_string(&m).unwrap()).unwrap();
                    }
                }
                Err(e) => println!("  err {e:?}"),
            }
        }
    }

    #[test]
    #[ignore]
    fn probe_aerial() {
        let installs = detect_installs();
        let i = installs.iter().find(|i| i.product == "wowf").unwrap();
        let mut c = casc::Client::open(Path::new(&i.root), &i.product).unwrap();
        if std::env::var("MODEL_CDN").is_ok() {
            let f = crate::wowclient::cdn::fetcher(c.cdn_path()).unwrap();
            c = c.with_remote(f);
        }
        let idx = crate::wowclient::aerial::AerialIndex::load(&c).unwrap();
        println!("assign {} minimap {:?}", idx.assign.len(), idx.minimap.iter().map(|(k, v)| (k, v.iter().filter(|x| **x > 0).count())).collect::<Vec<_>>());
        let out = std::env::var("MODEL_DUMP_DIR").unwrap();
        for (ui, x, y, r, name) in [(1411u32, 54.0, 10.0, 4.0, "skullrock"), (1436, 44.0, 70.0, 5.0, "westfall"), (1440, 74.0, 34.0, 3.0, "ashenvale")] {
            let t = std::time::Instant::now();
            match crate::wowclient::aerial::render(&c, &idx, ui, x, y, r, 900) {
                Ok(a) => {
                    println!("{name}: {}x{} box {:?} tiles {} missing {} in {:?}", a.width, a.height, a.zone_box, a.tiles, a.tiles_missing, t.elapsed());
                    std::fs::write(format!("{out}/aerial_{name}.png"), &a.png).unwrap();
                }
                Err(e) => println!("{name}: {e:?}"),
            }
        }
    }
}
