//! Optional fallback for files a streamed WoW install has not downloaded yet: fetches exactly those encoded files
//! (one archive byte range each) from Blizzard's public patch CDN, the same source the game client streams from.
//! Only fixed Blizzard hosts over HTTPS, size-capped, never anything else. Off unless the user enables it.

use super::casc::RemoteFetch;
use std::time::Duration;

/// Blizzard patch CDN hosts reachable over HTTPS (tried in order).
pub const CDN_HOSTS: &[&str] = &["level3.ssl.blizzard.com", "us.cdn.blizzard.com", "eu.cdn.blizzard.com"];
const MAX_BYTES: u64 = 64 * 1024 * 1024;

/// `cdn_path` is the product's path from `.build.info` (e.g. `tpr/wow`); only `[a-z0-9/_-]` is accepted.
pub fn fetcher(cdn_path: &str) -> Option<Box<RemoteFetch>> {
    let base = cdn_path.trim_matches('/').to_ascii_lowercase();
    if base.is_empty() || !base.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-')) {
        return None;
    }
    let client = reqwest::blocking::Client::builder()
        .user_agent(crate::market::http::USER_AGENT)
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(40))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .ok()?;
    Some(Box::new(move |path: &str, range: Option<(u64, u64)>| {
        if !path.starts_with("data/") || !path.chars().all(|c| c.is_ascii_hexdigit() || c == '/' || c.is_ascii_lowercase()) {
            return None;
        }
        if let Some((a, b)) = range {
            if b < a || b - a >= MAX_BYTES {
                return None;
            }
        }
        for host in CDN_HOSTS {
            let mut req = client.get(format!("https://{host}/{base}/{path}"));
            if let Some((a, b)) = range {
                req = req.header("Range", format!("bytes={a}-{b}"));
            }
            let Ok(resp) = req.send() else { continue };
            if !(resp.status().is_success()) {
                continue;
            }
            if resp.content_length().is_some_and(|l| l > MAX_BYTES) {
                continue;
            }
            if let Ok(b) = resp.bytes() {
                if range.is_none_or(|(a, e)| b.len() as u64 == e - a + 1) {
                    return Some(b.to_vec());
                }
            }
        }
        None
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_odd_paths() {
        assert!(fetcher("tpr/wow?x=1").is_none());
        assert!(fetcher("").is_none());
        let f = fetcher("tpr/wow").unwrap();
        assert!(f("../etc", None).is_none());
        assert!(f("data/ab/cd/x", Some((10, 5))).is_none());
    }
}
