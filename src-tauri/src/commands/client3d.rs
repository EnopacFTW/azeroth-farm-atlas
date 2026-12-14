//! Creature models and aerial views from the user's own local WoW client (crate::wowclient). The client is opened
//! once per app run; extracted results are cached in the app data folder.

use crate::error::{AppError, AppResult};
use crate::i18n::tr;
use crate::state::AppState;
use crate::wowclient::{self, aerial, casc, cdn, model};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

pub struct ClientSession {
    pub install: wowclient::ClientInstall,
    pub cdn: bool,
    pub client: casc::Client,
    pub models: model::ModelTables,
    pub aerial: Option<aerial::AerialIndex>,
}

fn task_err(e: impl std::fmt::Display) -> AppError {
    AppError::new("task", e.to_string())
}

/// WoW: Forever first, then the other supported 1–60 clients.
fn pick_install() -> Option<wowclient::ClientInstall> {
    let all = wowclient::detect_installs();
    wowclient::PRODUCTS.iter().find_map(|(p, _)| all.iter().find(|i| i.product == *p).cloned())
}

async fn session(state: &AppState) -> AppResult<Arc<ClientSession>> {
    let cdn_on = crate::db::user::get_settings(&*state.user()?)?.client_cdn;
    if let Some(s) = state.client.lock().map_err(task_err)?.as_ref() {
        if s.cdn == cdn_on {
            return Ok(s.clone());
        }
    }
    let s = tauri::async_runtime::spawn_blocking(move || -> AppResult<ClientSession> {
        let install = pick_install().ok_or_else(|| {
            AppError::not_found(tr(
                "Keine WoW-Forever- oder Classic-Era-Installation gefunden. Modelle und Luftbilder werden aus deinem lokalen Spielclient gelesen.",
                "No WoW Forever or Classic Era installation found. Models and aerial views are read from your local game client.",
            ))
        })?;
        let mut client = casc::Client::open(std::path::Path::new(&install.root), &install.product)?;
        if cdn_on {
            if let Some(f) = cdn::fetcher(client.cdn_path()) {
                client = client.with_remote(f);
            }
        }
        let models = model::ModelTables::load(&client)?;
        let aerial = aerial::AerialIndex::load(&client).ok();
        Ok(ClientSession { install, cdn: cdn_on, client, models, aerial })
    })
    .await
    .map_err(task_err)??;
    let s = Arc::new(s);
    *state.client.lock().map_err(task_err)? = Some(s.clone());
    Ok(s)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientStatus {
    pub install: Option<wowclient::ClientInstall>,
    pub cdn: bool,
    pub displays: usize,
    pub aerial_zones: usize,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn client_status(state: State<'_, AppState>) -> AppResult<ClientStatus> {
    match session(&state).await {
        Ok(s) => Ok(ClientStatus {
            install: Some(s.install.clone()),
            cdn: s.cdn,
            displays: s.models.display.len(),
            aerial_zones: s.aerial.as_ref().map(|a| a.assign.len()).unwrap_or(0),
            error: None,
        }),
        Err(e) => Ok(ClientStatus { install: None, cdn: false, displays: 0, aerial_zones: 0, error: Some(e.message) }),
    }
}

/// Drops the opened client (after a WoW patch or a settings change) and the extracted caches.
#[tauri::command]
pub async fn reset_client(state: State<'_, AppState>, clear_cache: bool) -> AppResult<()> {
    *state.client.lock().map_err(task_err)? = None;
    if clear_cache {
        let _ = std::fs::remove_dir_all(&state.paths.models_dir);
        if let Ok(rd) = std::fs::read_dir(&state.paths.aerial_dir) {
            for e in rd.flatten() {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
    Ok(())
}

fn model_cache(state: &AppState, display_id: u32) -> PathBuf {
    state.paths.models_dir.join(format!("v{}", model::MODEL_FORMAT)).join(format!("{display_id}.json"))
}

/// The posed, textured 3D model of a creature display (see `wowclient::model`).
#[tauri::command]
pub async fn creature_model(state: State<'_, AppState>, display_id: u32) -> AppResult<model::CreatureModel> {
    let path = model_cache(&state, display_id);
    if let Ok(t) = std::fs::read_to_string(&path) {
        if let Ok(m) = serde_json::from_str::<model::CreatureModel>(&t) {
            return Ok(m);
        }
    }
    let s = session(&state).await?;
    let m = tauri::async_runtime::spawn_blocking(move || model::extract(&s.client, &s.models, display_id)).await.map_err(task_err)??;
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
        let _ = std::fs::write(&path, serde_json::to_string(&m)?);
    }
    Ok(m)
}

#[derive(Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AerialView {
    pub path: String,
    pub width: u32,
    pub height: u32,
    pub zone_box: [f64; 4],
    pub yards_per_px: f64,
    pub tiles_missing: u32,
}

/// Aerial view (minimap textures) around a spot; cached as PNG in the asset-protocol folder `aerial`.
#[tauri::command]
pub async fn spot_aerial(app: AppHandle, state: State<'_, AppState>, spot_id: String) -> AppResult<AerialView> {
    let (ui_map, cx, cy, r): (Option<u32>, Option<f64>, Option<f64>, Option<f64>) = state.game()?.query_row(
        "SELECT z.ui_map_id, s.center_x, s.center_y, s.radius FROM spots s JOIN zones z ON z.id = s.zone_id WHERE s.id = ?1",
        [&spot_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
    )?;
    let (Some(ui_map), Some(cx), Some(cy)) = (ui_map, cx, cy) else {
        return Err(AppError::not_found(tr("Für diesen Spot gibt es kein Luftbild (keine Koordinaten)", "No aerial view for this spot (no coordinates)")));
    };
    let key: String = spot_id.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' { c } else { '_' }).collect();
    let png = state.paths.aerial_dir.join(format!("{key}.png"));
    let meta = state.paths.aerial_dir.join(format!("{key}.json"));
    let expose = |p: &PathBuf| {
        if let Ok(real) = std::fs::canonicalize(p) {
            let _ = app.asset_protocol_scope().allow_file(real);
        }
    };
    if let (true, Ok(t)) = (png.is_file(), std::fs::read_to_string(&meta)) {
        if let Ok(v) = serde_json::from_str::<AerialView>(&t) {
            if v.tiles_missing == 0 {
                expose(&png);
                return Ok(AerialView { path: png.to_string_lossy().into_owned(), ..v });
            }
        }
    }
    let s = session(&state).await?;
    let radius = r.unwrap_or(3.0).max(1.0);
    let a = tauri::async_runtime::spawn_blocking(move || {
        let idx = s.aerial.as_ref().ok_or_else(|| AppError::not_found(tr("Luftbilder in diesem Client nicht verfügbar", "Aerial views not available in this client")))?;
        aerial::render(&s.client, idx, ui_map, cx, cy, radius, 1100)
    })
    .await
    .map_err(task_err)??;
    std::fs::create_dir_all(&state.paths.aerial_dir)?;
    std::fs::write(&png, &a.png)?;
    let v = AerialView { path: png.to_string_lossy().into_owned(), width: a.width, height: a.height, zone_box: a.zone_box, yards_per_px: a.yards_per_px, tiles_missing: a.tiles_missing };
    std::fs::write(&meta, serde_json::to_string(&v)?)?;
    expose(&png);
    Ok(v)
}
