/**
 * downloader.rs
 * 
 * Este módulo gestiona toda la interacción con yt-dlp y ffmpeg.
 * Controla descargas individuales y por lotes, verificación de metadatos ID3
 * y seguimiento detallado de progreso para el frontend.
 */

use tauri::{AppHandle, Emitter};
use std::process::{Command, Stdio};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::fs;
use std::sync::atomic::{AtomicU32, Ordering};
use serde::{Serialize, Deserialize};
use directories::UserDirs;
use std::fs::File;
use std::io::Write;
use id3::{Tag, TagLike};

// Almacena el PID del proceso actual para permitir la cancelación inmediata.
static CURRENT_PID: AtomicU32 = AtomicU32::new(0);

/**
 * get_bin_path
 * Localiza un binario en las carpetas habituales y devuelve su ruta absoluta.
 */
fn get_bin_path(name: &str) -> String {
    let current_dir = std::env::current_dir().unwrap_or_default();
    
    // Lista de posibles ubicaciones relativas al directorio de ejecución.
    let possible_locations = [
        current_dir.join("src-tauri").join("bin").join(name),
        current_dir.join("bin").join(name),
        PathBuf::from("src-tauri").join("bin").join(name),
        PathBuf::from("bin").join(name),
    ];

    for path in possible_locations {
        if path.exists() {
            if let Ok(abs_path) = fs::canonicalize(&path) {
                return abs_path.to_string_lossy().to_string();
            }
            return path.to_string_lossy().to_string();
        }
    }
    
    // Fallback al nombre del comando (debe estar en el PATH del sistema)
    name.to_string()
}

fn get_yt_dlp_cmd() -> String { get_bin_path("yt-dlp-x86_64-unknown-linux-gnu") }
fn get_ffmpeg_path() -> String { get_bin_path("ffmpeg-x86_64-unknown-linux-gnu") }

/**
 * clean_youtube_url
 * Limpia la URL para asegurar que solo se procese el video individual.
 */
fn clean_youtube_url(url: &str) -> String {
    if url.contains("watch?v=") || url.contains("music.youtube.com/watch?v=") {
        if let Some(v_pos) = url.find("v=") {
            let start = &url[v_pos..];
            let end = start.find('&').unwrap_or(start.len());
            let video_id = &start[2..end];
            if url.contains("music.youtube.com") {
                return format!("https://music.youtube.com/watch?v={}", video_id);
            } else {
                return format!("https://www.youtube.com/watch?v={}", video_id);
            }
        }
    }
    url.to_string()
}

#[tauri::command]
pub async fn cancel_download() -> Result<(), String> {
    let pid = CURRENT_PID.load(Ordering::SeqCst);
    if pid != 0 {
        #[cfg(unix)] { let _ = Command::new("kill").args(["-9", &pid.to_string()]).output(); }
        #[cfg(windows)] { let _ = Command::new("taskkill").args(["/F", "/PID", &pid.to_string()]).output(); }
        CURRENT_PID.store(0, Ordering::SeqCst);
    }
    if let Ok((v, m)) = get_runic_dirs() {
        for dir in [v, m] {
            if let Ok(entries) = fs::read_dir(dir) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if let Some(ext) = p.extension() {
                        if ext == "part" || ext == "ytdl" { let _ = fs::remove_file(p); }
                    }
                }
            }
        }
    }
    Ok(())
}

// --- Estructuras de Datos ---

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct YtMetadata {
    pub id: Option<String>,
    pub title: Option<String>,
    pub uploader: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub thumbnail: Option<String>,
    pub thumbnails: Option<Vec<YtThumbnail>>,
    pub webpage_url: Option<String>,
    pub _type: Option<String>,
    pub entries: Option<Vec<YtMetadata>>,
    pub formats: Option<Vec<YtFormat>>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct YtThumbnail { pub url: String }

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct YtFormat {
    pub format_id: String,
    pub ext: String,
    pub height: Option<f64>,
    pub vcodec: Option<String>,
    pub filesize: Option<u64>,
    pub filesize_approx: Option<u64>,
}

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
pub struct LocalCheckResult {
    pub exists: bool,
    pub filename: Option<String>,
    pub relative_path: Option<String>,
    pub size_bytes: Option<u64>,
}

#[derive(Clone, Serialize, Default)]
pub struct ProgressPayload {
    pub progress: f64,
    pub status_text: String,
    pub skipped: Vec<String>,
    pub errors: Vec<String>,
}

#[derive(Serialize, Deserialize)]
struct SongMetadata {
    title: String,
    artist: String,
    album: String,
    path: String,
}

#[derive(Serialize, Deserialize)]
struct LibraryIndex {
    entries: Vec<SongMetadata>,
}

pub fn get_runic_dirs() -> Result<(PathBuf, PathBuf), String> {
    let user = UserDirs::new().ok_or("Error directorios")?;
    let v_dir = user.video_dir().unwrap_or(user.home_dir()).join("RunicVideos");
    let m_dir = user.audio_dir().unwrap_or(user.home_dir()).join("RunicMusic");
    if !v_dir.exists() { fs::create_dir_all(&v_dir).ok(); }
    if !m_dir.exists() { fs::create_dir_all(&m_dir).ok(); }
    Ok((v_dir, m_dir))
}

fn normalize_string(s: &str) -> String {
    s.to_lowercase().chars().filter(|c| c.is_alphanumeric() || c.is_whitespace()).collect()
}

fn check_local_music_internal(root: &Path, dir: &Path, title: &str, artist: Option<&str>) -> LocalCheckResult {
    let norm_title = normalize_string(title);
    let norm_artist = artist.map(normalize_string);
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let res = check_local_music_internal(root, &path, title, artist);
                if res.exists { return res; }
            } else if path.extension().map(|e| e == "mp3").unwrap_or(false) {
                let filename = path.file_name().unwrap_or_default().to_string_lossy();
                if normalize_string(&filename).contains(&norm_title) {
                    if let (Some(req_art), Ok(tag)) = (&norm_artist, Tag::read_from_path(&path)) {
                        if let Some(local_art) = tag.artist() {
                            if normalize_string(local_art) != *req_art { continue; }
                        }
                    }
                    let rel = path.strip_prefix(root.parent().unwrap_or(root)).unwrap_or(&path).to_string_lossy().to_string();
                    return LocalCheckResult {
                        exists: true,
                        filename: Some(filename.to_string()),
                        relative_path: Some(rel),
                        ..Default::default()
                    };
                }
            }
        }
    }
    LocalCheckResult::default()
}

#[tauri::command]
pub async fn check_local_music(title: String, artist: Option<String>) -> Result<LocalCheckResult, String> {
    let (_, music_dir) = get_runic_dirs()?;
    Ok(check_local_music_internal(&music_dir, &music_dir, &title, artist.as_deref()))
}

#[tauri::command]
pub async fn check_local_video(title: String, quality: String) -> Result<LocalCheckResult, String> {
    let (video_dir, _) = get_runic_dirs()?;
    let norm_title = normalize_string(&title);
    if let Ok(entries) = fs::read_dir(&video_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = p.file_name().unwrap_or_default().to_string_lossy();
            if normalize_string(&name).contains(&norm_title) && name.contains(&format!("[{}]", quality)) {
                return Ok(LocalCheckResult { 
                    exists: true, 
                    filename: Some(name.to_string()), 
                    relative_path: Some(format!("RunicVideos/{}", name)),
                    ..Default::default() 
                });
            }
        }
    }
    Ok(LocalCheckResult::default())
}

#[tauri::command]
pub async fn get_metadata(url: String) -> Result<YtMetadata, String> {
    let yt_dlp = get_yt_dlp_cmd();
    let is_playlist = url.contains("list=") && !url.contains("watch?v=");
    let target_url = if !is_playlist { clean_youtube_url(&url) } else { url.clone() };
    
    // println!("[BACKEND] Obteniendo metadatos para: {}", target_url);

    let mut args = vec!["--dump-single-json", "--flat-playlist", "--no-warnings"];
    if is_playlist { args.push("--yes-playlist"); } else { args.push("--no-playlist"); }
    args.push(&target_url);

    let output = Command::new(&yt_dlp).args(&args).output().map_err(|e| e.to_string())?;
    if !output.status.success() { 
        let err = String::from_utf8_lossy(&output.stderr).to_string();
        // println!("[BACKEND] Error en get_metadata: {}", err);
        return Err(err); 
    }
    serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn sync_music_index() -> Result<(), String> {
    let (_, music_dir) = get_runic_dirs()?;
    let mut entries = Vec::new();
    collect_songs_with_metadata(&music_dir, &music_dir, &mut entries);
    let index = LibraryIndex { entries };
    let json = serde_json::to_string_pretty(&index).map_err(|e| e.to_string())?;
    let mut file = File::create(music_dir.join(".runic_index.json")).map_err(|e| e.to_string())?;
    file.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
    Ok(())
}

fn collect_songs_with_metadata(root: &Path, dir: &Path, entries: &mut Vec<SongMetadata>) {
    if let Ok(dir_entries) = fs::read_dir(dir) {
        for entry in dir_entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                if path.file_name().and_then(|s| s.to_str()).map(|s| s.starts_with('.')).unwrap_or(false) { continue; }
                collect_songs_with_metadata(root, &path, entries);
            } else if path.extension().map(|s| s == "mp3").unwrap_or(false) {
                let filename = path.file_name().unwrap_or_default().to_string_lossy().to_string();
                entries.push(SongMetadata {
                    title: filename.replace(".mp3", ""),
                    artist: "Unknown".into(),
                    album: "Unknown".into(),
                    path: path.strip_prefix(root).unwrap_or(&path).to_string_lossy().to_string(),
                });
            }
        }
    }
}

async fn download_music_logic(app: &AppHandle, url: String, title: String, batch_info: Option<(usize, usize)>) -> Result<(), String> {
    let (_, music_dir) = get_runic_dirs()?;
    let ffmpeg = get_ffmpeg_path();
    let yt_dlp = get_yt_dlp_cmd();
    let target_url = clean_youtube_url(&url);
    let safe_title = title.replace(|c: char| !c.is_alphanumeric() && c != ' ', "_");

    // println!("[BACKEND] Descargando música: {}", title);

    let mut child = Command::new(&yt_dlp)
        .args([
            "-x", "--audio-format", "mp3",
            "--add-metadata", "--embed-thumbnail",
            "--no-playlist", "--no-warnings",
            "--ffmpeg-location", &ffmpeg,
            "-P", &format!("home:{}", music_dir.to_string_lossy()),
            "-P", &format!("temp:{}", std::env::temp_dir().to_string_lossy()),
            "-o", &format!("{}.%(ext)s", safe_title),
            "--newline",
            "--progress-template", "download:pout|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s",
            &target_url
        ])
        .stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| e.to_string())?;

    CURRENT_PID.store(child.id(), Ordering::SeqCst);
    let reader = BufReader::new(child.stdout.take().unwrap());

    for line in reader.lines().flatten() {
        if line.starts_with("pout|") {
            let parts: Vec<&str> = line.split('|').collect();
            if parts.len() >= 4 {
                let down = parts[1].parse::<f64>().unwrap_or(0.0);
                let tot = parts[2].parse::<f64>().or_else(|_| parts[3].parse::<f64>()).unwrap_or(1.0);
                let speed_bytes = parts.get(4).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
                let eta_sec = parts.get(5).and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);

                let song_perc = (down / tot * 100.0).min(99.9);
                let down_mb = down / 1048576.0;
                let tot_mb = tot / 1048576.0;
                let speed_mb = speed_bytes / 1048576.0;
                let eta_str = format!("{:02}:{:02}", eta_sec / 60, eta_sec % 60);

                let (curr, tot_count) = batch_info.unwrap_or((1, 1));
                let overall = ((curr as f64 - 1.0) * 100.0 + song_perc) / tot_count as f64;
                
                let status = if tot_count > 1 {
                    format!("Lote {}/{}: {:.1}% ({:.2} MB/{:.2} MB) a {:.2} MB/s | ETA: {}", curr, tot_count, song_perc, down_mb, tot_mb, speed_mb, eta_str)
                } else {
                    format!("Música: {:.1}% ({:.2} MB/{:.2} MB) a {:.2} MB/s | ETA: {}", song_perc, down_mb, tot_mb, speed_mb, eta_str)
                };
                let _ = app.emit("download-progress", ProgressPayload { progress: overall, status_text: status, ..Default::default() });
            }
        }
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    CURRENT_PID.store(0, Ordering::SeqCst);
    if !status.success() { return Err("Fallo en descarga".into()); }
    Ok(())
}

#[tauri::command]
pub async fn download_music(app: AppHandle, url: String, title: String) -> Result<String, String> {
    download_music_logic(&app, url, title, None).await?;
    let _ = app.emit("download-progress", ProgressPayload { progress: 100.0, status_text: "Completado".into(), ..Default::default() });
    Ok("Ok".into())
}

#[tauri::command]
pub async fn download_playlist(app: AppHandle, url: String) -> Result<String, String> {
    let meta = get_metadata(url.clone()).await?;
    let entries = meta.entries.ok_or("No es una lista válida")?;
    let total = entries.len();
    let mut skipped = Vec::new();
    let mut errors = Vec::new();

    for (i, entry) in entries.into_iter().enumerate() {
        let current = i + 1;
        let title = entry.title.clone().unwrap_or_default();
        let artist = entry.artist.clone().or(entry.uploader.clone());
        let song_url = entry.webpage_url.clone().or_else(|| entry.id.as_ref().map(|id| format!("https://www.youtube.com/watch?v={}", id))).unwrap_or(url.clone());

        let check = check_local_music(title.clone(), artist.clone()).await.unwrap_or_default();
        if check.exists {
            let rel = check.relative_path.unwrap_or_else(|| title.clone());
            skipped.push(format!("{} -> Ubicación: {}", title, rel));
            let prog = (current as f64 / total as f64) * 100.0;
            let _ = app.emit("download-progress", ProgressPayload { progress: prog, status_text: format!("Omitida: {}", title), ..Default::default() });
            continue;
        }

        if let Err(e) = download_music_logic(&app, song_url, title.clone(), Some((current, total))).await {
            errors.push(format!("{}: {}", title, e));
        }
    }
    let _ = app.emit("download-progress", ProgressPayload { progress: 100.0, status_text: "Ok".into(), skipped, errors });
    Ok("Ok".into())
}

#[allow(non_snake_case)]
#[tauri::command]
pub async fn download_video(app: AppHandle, url: String, title: String, quality: String, ext: String, formatId: String) -> Result<String, String> {
    let (v_dir, _) = get_runic_dirs()?;
    let ffmpeg = get_ffmpeg_path();
    let yt_dlp = get_yt_dlp_cmd();
    let target_url = clean_youtube_url(&url);
    let safe_title = title.replace(|c: char| !c.is_alphanumeric() && c != ' ', "_");

    // println!("[BACKEND] Iniciando descarga de video: {}", title);
    // println!("[BACKEND] URL: {}", target_url);
    // println!("[BACKEND] Binario yt-dlp: {}", yt_dlp);
    // println!("[BACKEND] Binario ffmpeg: {}", ffmpeg);
    // println!("[BACKEND] Formato seleccionado: {}+bestaudio/best", formatId);

    let mut child = Command::new(&yt_dlp)
        .args([
            "-f", &format!("{}+bestaudio/best", formatId),
            "--merge-output-format", &ext,
            "--no-playlist", "--no-warnings",
            "--ffmpeg-location", &ffmpeg,
            "-P", &format!("home:{}", v_dir.to_string_lossy()),
            "-P", &format!("temp:{}", std::env::temp_dir().to_string_lossy()),
            "-o", &format!("[{}]{}.%(ext)s", quality, safe_title),
            "--newline",
            "--progress-template", "download:pout|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s",
            &target_url
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped()) // Capturamos stderr para diagnosticar fallos
        .spawn()
        .map_err(|e| {
            // println!("[BACKEND] Error al spawnear yt-dlp: {}", e);
            e.to_string()
        })?;

    CURRENT_PID.store(child.id(), Ordering::SeqCst);
    let stdout = child.stdout.take().ok_or("Error STDOUT")?;
    let stderr = child.stderr.take().ok_or("Error STDERR")?;
    let reader = BufReader::new(stdout);
    let err_reader = BufReader::new(stderr);
    
    // Hilo para leer stderr y guardarlo por si hay error
    let stderr_lines = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
    let stderr_lines_clone = stderr_lines.clone();
    std::thread::spawn(move || {
        for line in err_reader.lines().flatten() {
            // println!("[yt-dlp STDERR] {}", line);
            if let Ok(mut lines) = stderr_lines_clone.lock() {
                lines.push(line);
            }
        }
    });

    for line in reader.lines().flatten() {
        if line.starts_with("pout|") {
            let parts: Vec<&str> = line.split('|').collect();
            if parts.len() >= 4 {
                let down = parts[1].parse::<f64>().unwrap_or(0.0);
                let tot = parts[2].parse::<f64>().or_else(|_| parts[3].parse::<f64>()).unwrap_or(1.0);
                let speed_bytes = parts.get(4).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
                let eta_sec = parts.get(5).and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);

                let p = (down / tot * 100.0).min(99.9);
                let down_mb = down / 1048576.0;
                let tot_mb = tot / 1048576.0;
                let speed_mb = speed_bytes / 1048576.0;
                let eta_str = format!("{:02}:{:02}", eta_sec / 60, eta_sec % 60);

                let _ = app.emit("download-progress", ProgressPayload { 
                    progress: p, 
                    status_text: format!("Video: {:.1}% ({:.2} MB/{:.2} MB) a {:.2} MB/s | ETA: {}", p, down_mb, tot_mb, speed_mb, eta_str), 
                    ..Default::default() 
                });
            }
        }
    }

    let status = child.wait().map_err(|e| e.to_string())?;
    CURRENT_PID.store(0, Ordering::SeqCst);
    
    if !status.success() {
        let err_msg = if let Ok(lines) = stderr_lines.lock() {
            lines.last().cloned().unwrap_or_else(|| "Error desconocido en yt-dlp".into())
        } else {
            "Error en la descarga del video".into()
        };
        // println!("[BACKEND] Error: yt-dlp finalizó con estado de error: {}", err_msg);
        return Err(format!("Error: {}", err_msg));
    }

    // println!("[BACKEND] Descarga de video finalizada con éxito.");
    let _ = app.emit("download-progress", ProgressPayload { progress: 100.0, status_text: "Video completado".into(), ..Default::default() });
    Ok("Ok".into())
}
