use directories::UserDirs;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Emitter};
use std::sync::atomic::{AtomicU32, Ordering};

static CURRENT_PID: AtomicU32 = AtomicU32::new(0);

#[tauri::command]
pub fn cancel_download() {
    let pid = CURRENT_PID.load(Ordering::SeqCst);
    if pid != 0 {
        #[cfg(not(windows))]
        let _ = Command::new("kill").args(["-9", &pid.to_string()]).output();
        #[cfg(windows)]
        let _ = Command::new("taskkill").args(["/F", "/PID", &pid.to_string()]).output();
    }

    // Limpiar archivos residuales (.part, .ytdl)
    if let Ok((video_dir, music_dir)) = get_runic_dirs() {
        for dir in [video_dir, music_dir] {
            if let Ok(entries) = fs::read_dir(dir) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if let Some(ext) = path.extension() {
                        let ext_str = ext.to_string_lossy();
                        if ext_str == "part" || ext_str == "ytdl" {
                            let _ = fs::remove_file(path);
                        }
                    }
                }
            }
        }
    }
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct YtMetadata {
    pub id: Option<String>, // Hecho opcional por si acaso en playlists
    pub title: Option<String>,
    pub uploader: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub thumbnail: Option<String>,
    pub thumbnails: Option<Vec<YtThumbnail>>, // Nuevo: array de miniaturas
    pub duration: Option<u64>,
    pub webpage_url: Option<String>,
    pub _type: Option<String>,
    pub formats: Option<Vec<YtFormat>>,
    pub entries: Option<Vec<YtMetadata>>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct YtThumbnail {
    pub url: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct YtFormat {
    pub format_id: String,
    pub ext: String,
    pub resolution: Option<String>,
    pub height: Option<u32>,
    pub vcodec: Option<String>,
    pub format_note: Option<String>,
    pub filesize: Option<u64>,
    pub filesize_approx: Option<u64>,
}

#[derive(Serialize, Clone)]
pub struct LocalCheckResult {
    pub exists: bool,
    pub filename: Option<String>,
    pub size_bytes: Option<u64>,
}

/// Obtiene y asegura la existencia de las carpetas locales
pub fn get_runic_dirs() -> Result<(PathBuf, PathBuf), String> {
    let user_dirs = UserDirs::new().ok_or("No se pudieron determinar los directorios del usuario")?;
    
    let video_dir = user_dirs.video_dir().unwrap_or(user_dirs.home_dir()).join("RunicVideos");
    let music_dir = user_dirs.audio_dir().unwrap_or(user_dirs.home_dir()).join("RunicMusic");

    if !video_dir.exists() {
        fs::create_dir_all(&video_dir).map_err(|e| format!("Error creando carpeta RunicVideos: {}", e))?;
    }
    if !music_dir.exists() {
        fs::create_dir_all(&music_dir).map_err(|e| format!("Error creando carpeta RunicMusic: {}", e))?;
    }

    Ok((video_dir, music_dir))
}

/// Normaliza un string para búsqueda fuzzy (minúsculas y sin caracteres especiales)
fn normalize_string(s: &str) -> String {
    let s = s.to_lowercase();
    let re = Regex::new(r"[^a-z0-9]").unwrap();
    re.replace_all(&s, "").to_string()
}

/// Búsqueda fuzzy: verifica si un string está contenido en el otro después de normalizar
fn is_fuzzy_match(s1: &str, s2: &str) -> bool {
    let n1 = normalize_string(s1);
    let n2 = normalize_string(s2);
    if n1.is_empty() || n2.is_empty() {
        return false;
    }
    n1.contains(&n2) || n2.contains(&n1)
}

/// Busca recursivamente en un directorio por un archivo que coincida
fn find_file_recursive(dir: &Path, target_title: &str, required_quality: Option<&str>) -> Option<(PathBuf, u64)> {
    if !dir.is_dir() {
        return None;
    }
    for entry in fs::read_dir(dir).ok()? {
        if let Ok(entry) = entry {
            let path = entry.path();
            if path.is_dir() {
                if let Some(res) = find_file_recursive(&path, target_title, required_quality) {
                    return Some(res);
                }
            } else {
                let file_name = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                
                // Si requerimos una calidad específica (ej. para videos: [1080p]Nombre)
                if let Some(quality) = required_quality {
                    let prefix = format!("[{}]", quality);
                    if file_name.starts_with(&prefix) {
                        let name_without_quality = &file_name[prefix.len()..];
                        if is_fuzzy_match(name_without_quality, target_title) {
                            let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
                            return Some((path, size));
                        }
                    }
                } else {
                    // Búsqueda general para música (ignoramos calidad en el nombre)
                    if is_fuzzy_match(&file_name, target_title) {
                        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
                        return Some((path, size));
                    }
                }
            }
        }
    }
    None
}

#[tauri::command]
pub async fn get_metadata(url: String) -> Result<YtMetadata, String> {
    println!("[BACKEND PROCEDURE]: 1. Iniciando extracción de metadatos para: {}", url);
    println!("[BACKEND PROCEDURE]: 2. Ejecutando yt-dlp con flags: --dump-single-json --flat-playlist");
    
    // Usamos yt-dlp para obtener metadata en formato JSON
    let yt_dlp_path = std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("bin/yt-dlp-x86_64-unknown-linux-gnu");
    let yt_dlp_cmd = if yt_dlp_path.exists() {
        println!("[BACKEND]: Usando yt-dlp local en bin/");
        yt_dlp_path.to_string_lossy().into_owned()
    } else {
        println!("[BACKEND]: Usando yt-dlp del sistema");
        "yt-dlp".to_string() // Fallback
    };

    let output = Command::new(&yt_dlp_cmd)
        .args(["--dump-single-json", "--flat-playlist", "--yes-playlist", &url])
        .output()
        .map_err(|e| {
            println!("[BACKEND ERROR]: Error al ejecutar comando: {}", e);
            format!("Error ejecutando yt-dlp: {}", e)
        })?;

    if !output.status.success() {
        let err_msg = String::from_utf8_lossy(&output.stderr);
        println!("[BACKEND ERROR]: yt-dlp devolvió error: {}", err_msg);
        return Err(format!("Error de yt-dlp: {}", err_msg));
    }

    println!("[BACKEND PROCEDURE]: 3. Parseando respuesta JSON de yt-dlp");
    let json_str = String::from_utf8_lossy(&output.stdout);
    
    // Loguear una parte del JSON para depuración si es necesario (con cuidado de no saturar)
    if json_str.len() > 500 {
        println!("[BACKEND]: Inicio del JSON: {}...", &json_str[..500]);
    } else {
        println!("[BACKEND]: JSON completo: {}", json_str);
    }

    let metadata: YtMetadata = serde_json::from_str(&json_str).map_err(|e| {
        println!("[BACKEND ERROR]: Error al deserializar JSON: {}", e);
        format!("Error parseando metadata JSON: {}", e)
    })?;

    if let Some(ref entries) = metadata.entries {
        println!("[BACKEND PROCEDURE]: 4. Detectada playlist con {} entradas", entries.len());
        for (i, entry) in entries.iter().take(5).enumerate() {
             println!("[BACKEND]: Entrada {}: ID={}, Title={:?}, Thumb={:?}, ThumbsCount={}", 
                i, 
                entry.id.as_deref().unwrap_or("N/A"),
                entry.title.as_deref().unwrap_or("N/A"),
                entry.thumbnail.as_deref().unwrap_or("N/A"),
                entry.thumbnails.as_ref().map(|t| t.len()).unwrap_or(0)
            );
        }
        let has_thumbs = entries.iter().any(|e| e.thumbnail.is_some() || e.thumbnails.is_some());
        println!("[BACKEND PROCEDURE]: 5. Verificando miniaturas en entradas: {}", if has_thumbs { "Encontradas" } else { "No detectadas (Modo flat)" });
    } else {
        println!("[BACKEND PROCEDURE]: 4. Detectado video individual: {}", metadata.title.as_deref().unwrap_or("Sin título"));
        println!("[BACKEND PROCEDURE]: 5. Miniatura: {}", if metadata.thumbnail.is_some() || metadata.thumbnails.is_some() { "Disponible" } else { "No disponible" });
    }

    Ok(metadata)
}

#[tauri::command]
pub async fn check_local_video(title: String, quality: String) -> Result<LocalCheckResult, String> {
    let (video_dir, _) = get_runic_dirs()?;
    
    if let Some((path, size)) = find_file_recursive(&video_dir, &title, Some(&quality)) {
        let filename = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        Ok(LocalCheckResult {
            exists: true,
            filename: Some(filename),
            size_bytes: Some(size),
        })
    } else {
        Ok(LocalCheckResult { exists: false, filename: None, size_bytes: None })
    }
}

#[tauri::command]
pub async fn check_local_music(title: String, artist: Option<String>) -> Result<LocalCheckResult, String> {
    let (_, music_dir) = get_runic_dirs()?;
    
    let search_term = if let Some(a) = artist {
        format!("{} {}", a, title) // Mejor coincidencia si combinamos artista y título
    } else {
        title
    };

    if let Some((path, size)) = find_file_recursive(&music_dir, &search_term, None) {
        let filename = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        Ok(LocalCheckResult {
            exists: true,
            filename: Some(filename),
            size_bytes: Some(size),
        })
    } else {
        Ok(LocalCheckResult { exists: false, filename: None, size_bytes: None })
    }
}

#[derive(Clone, Serialize)]
struct ProgressPayload {
    progress: f64,
    status_text: String,
}

#[tauri::command]
pub async fn download_video(
    app: AppHandle,
    url: String,
    title: String,
    quality: String,
    ext: String,
    format_id: String
) -> Result<String, String> {
    let (video_dir, _) = get_runic_dirs()?;
    
    // Formato de salida: RunicVideos/[calidad]Nombre.ext
    let safe_title = title.replace(|c: char| !c.is_alphanumeric() && c != ' ', "_");
    let output_template = video_dir.join(format!("[{}]{}.%(ext)s", quality, safe_title));
    let output_template_str = output_template.to_string_lossy().to_string();

    app.emit("download-progress", ProgressPayload {
        progress: 0.0,
        status_text: "Iniciando descarga de video...".into()
    }).unwrap();

    let yt_dlp_path = std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("bin/yt-dlp-x86_64-unknown-linux-gnu");
    let yt_dlp_cmd = if yt_dlp_path.exists() {
        yt_dlp_path.to_string_lossy().into_owned()
    } else {
        "yt-dlp".to_string() // Fallback
    };

    let mut child = Command::new(&yt_dlp_cmd)
        .args([
            "-f", &format!("{}+bestaudio/best", format_id),
            "--merge-output-format", &ext,
            "--write-thumbnail",
            "--embed-thumbnail",
            "--newline",
            "--progress-template", "download:pout|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s",
            "-o", &output_template_str,
            &url
        ])
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Error iniciando yt-dlp: {}", e))?;

    CURRENT_PID.store(child.id(), Ordering::SeqCst);

    if let Some(stdout) = child.stdout.take() {
        let reader = std::io::BufReader::new(stdout);
        use std::io::BufRead;
        
        let mut last_progress = 0.0;
        let mut is_audio_phase = false;

        for line in reader.lines() {
            if let Ok(line) = line {
                if line.starts_with("pout|") {
                    let parts: Vec<&str> = line.split('|').collect();
                    if parts.len() >= 5 {
                        let downloaded = parts[1].parse::<f64>().unwrap_or(0.0);
                        let mut total = parts[2].parse::<f64>().unwrap_or(0.0);
                        if total == 0.0 {
                            total = parts[3].parse::<f64>().unwrap_or(0.0);
                        }
                        let speed = parts[4].parse::<f64>().unwrap_or(0.0);

                        if total > 0.0 {
                            let progress = (downloaded / total) * 100.0;
                            // Evitar oscilación (0-100 para video, 0-100 para audio)
                            if progress < 10.0 && last_progress > 90.0 {
                                is_audio_phase = true;
                            }
                            last_progress = progress;

                            let display_progress = if is_audio_phase {
                                50.0 + (progress / 2.0)
                            } else {
                                progress / 2.0
                            };

                            let downloaded_mb = downloaded / 1048576.0;
                            let total_mb = total / 1048576.0;
                            let remaining_mb = total_mb - downloaded_mb;
                            let speed_mb = speed / 1048576.0;

                            let status_text = format!(
                                "Descargado: {:.1} MB | Restante: {:.1} MB | Vel: {:.1} MB/s | Total: {:.1} MB",
                                downloaded_mb, remaining_mb, speed_mb, total_mb
                            );

                            let _ = app.emit("download-progress", ProgressPayload {
                                progress: display_progress,
                                status_text,
                            });
                        }
                    }
                }
            }
        }
    }

    let status = child.wait().map_err(|e| format!("Error esperando yt-dlp: {}", e))?;
    CURRENT_PID.store(0, Ordering::SeqCst);

    if !status.success() {
        return Err("Descarga de video cancelada o fallida".into());
    }

    app.emit("download-progress", ProgressPayload {
        progress: 100.0,
        status_text: "Video descargado con éxito".into()
    }).unwrap();

    Ok("Descarga completada".into())
}

#[tauri::command]
pub async fn download_music(
    app: AppHandle,
    url: String,
    title: String
) -> Result<String, String> {
    let (_, music_dir) = get_runic_dirs()?;
    
    let safe_title = title.replace(|c: char| !c.is_alphanumeric() && c != ' ', "_");
    let output_template = music_dir.join(format!("{}.%(ext)s", safe_title));
    let output_template_str = output_template.to_string_lossy().to_string();

    app.emit("download-progress", ProgressPayload {
        progress: 0.0,
        status_text: "Iniciando descarga de música...".into()
    }).unwrap();

    let yt_dlp_path = std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("bin/yt-dlp-x86_64-unknown-linux-gnu");
    let yt_dlp_cmd = if yt_dlp_path.exists() {
        yt_dlp_path.to_string_lossy().into_owned()
    } else {
        "yt-dlp".to_string() // Fallback
    };

    let mut child = Command::new(&yt_dlp_cmd)
        .args([
            "-x", 
            "--audio-format", "mp3",
            "--audio-quality", "0", // Mejor calidad
            "--embed-metadata",
            "--embed-thumbnail",
            "--newline",
            "--progress-template", "download:pout|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s",
            "-o", &output_template_str,
            &url
        ])
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Error iniciando yt-dlp: {}", e))?;

    CURRENT_PID.store(child.id(), Ordering::SeqCst);

    if let Some(stdout) = child.stdout.take() {
        let reader = std::io::BufReader::new(stdout);
        use std::io::BufRead;
        for line in reader.lines() {
            if let Ok(line) = line {
                if line.starts_with("pout|") {
                    let parts: Vec<&str> = line.split('|').collect();
                    if parts.len() >= 5 {
                        let downloaded = parts[1].parse::<f64>().unwrap_or(0.0);
                        let mut total = parts[2].parse::<f64>().unwrap_or(0.0);
                        if total == 0.0 {
                            total = parts[3].parse::<f64>().unwrap_or(0.0);
                        }
                        let speed = parts[4].parse::<f64>().unwrap_or(0.0);

                        if total > 0.0 {
                            let progress = (downloaded / total) * 100.0;
                            
                            let downloaded_mb = downloaded / 1048576.0;
                            let total_mb = total / 1048576.0;
                            let remaining_mb = total_mb - downloaded_mb;
                            let speed_mb = speed / 1048576.0;

                            let status_text = format!(
                                "Descargado: {:.1} MB | Restante: {:.1} MB | Vel: {:.1} MB/s | Total: {:.1} MB",
                                downloaded_mb, remaining_mb, speed_mb, total_mb
                            );

                            let _ = app.emit("download-progress", ProgressPayload {
                                progress,
                                status_text,
                            });
                        }
                    }
                }
            }
        }
    }

    let status = child.wait().map_err(|e| format!("Error esperando yt-dlp: {}", e))?;
    CURRENT_PID.store(0, Ordering::SeqCst);

    if !status.success() {
        return Err("Descarga de música cancelada o fallida".into());
    }

    app.emit("download-progress", ProgressPayload {
        progress: 100.0,
        status_text: "Música descargada con éxito".into()
    }).unwrap();

    Ok("Descarga completada".into())
}

#[tauri::command]
pub async fn download_playlist(
    app: AppHandle,
    url: String
) -> Result<String, String> {
    let (_, music_dir) = get_runic_dirs()?;
    let output_template = music_dir.join("%(playlist_index)s_%(title)s.%(ext)s");
    
    app.emit("download-progress", ProgressPayload {
        progress: 0.0,
        status_text: "Iniciando descarga por lotes (Playlist)...".into()
    }).unwrap();

    // Limitado a 500 y con pausas (Anti-ban)
    let yt_dlp_path = std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("bin/yt-dlp-x86_64-unknown-linux-gnu");
    let yt_dlp_cmd = if yt_dlp_path.exists() {
        yt_dlp_path.to_string_lossy().into_owned()
    } else {
        "yt-dlp".to_string() // Fallback
    };

    let mut child = Command::new(&yt_dlp_cmd)
        .args([
            "-x",
            "--audio-format", "mp3",
            "--audio-quality", "0",
            "--embed-metadata",
            "--embed-thumbnail",
            "--yes-playlist",
            "--max-downloads", "500",
            "--min-sleep-interval", "2",
            "--max-sleep-interval", "6",
            "--ignore-errors", // Continúa si falla una
            "--newline",
            "--progress-template", "download:pout|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s",
            "-o", &output_template.to_string_lossy().to_string(),
            &url
        ])
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Error en playlist: {}", e))?;

    CURRENT_PID.store(child.id(), Ordering::SeqCst);

    if let Some(stdout) = child.stdout.take() {
        let reader = std::io::BufReader::new(stdout);
        use std::io::BufRead;
        for line in reader.lines() {
            if let Ok(line) = line {
                if line.starts_with("pout|") {
                    let parts: Vec<&str> = line.split('|').collect();
                    if parts.len() >= 5 {
                        let downloaded = parts[1].parse::<f64>().unwrap_or(0.0);
                        let mut total = parts[2].parse::<f64>().unwrap_or(0.0);
                        if total == 0.0 {
                            total = parts[3].parse::<f64>().unwrap_or(0.0);
                        }
                        let speed = parts[4].parse::<f64>().unwrap_or(0.0);

                        if total > 0.0 {
                            let progress = (downloaded / total) * 100.0;
                            
                            let downloaded_mb = downloaded / 1048576.0;
                            let total_mb = total / 1048576.0;
                            let remaining_mb = total_mb - downloaded_mb;
                            let speed_mb = speed / 1048576.0;

                            let status_text = format!(
                                "Descargado: {:.1} MB | Restante: {:.1} MB | Vel: {:.1} MB/s | Total: {:.1} MB",
                                downloaded_mb, remaining_mb, speed_mb, total_mb
                            );

                            let _ = app.emit("download-progress", ProgressPayload {
                                progress,
                                status_text,
                            });
                        }
                    }
                } else if line.contains("[download] Downloading item") {
                     let _ = app.emit("download-progress", ProgressPayload {
                         progress: 0.0,
                         status_text: line.trim().to_string(),
                     });
                }
            }
        }
    }

    let status = child.wait().map_err(|e| format!("Error esperando yt-dlp: {}", e))?;
    CURRENT_PID.store(0, Ordering::SeqCst);

    if !status.success() {
        return Err("Descarga de la playlist cancelada o fallida".into());
    }

    app.emit("download-progress", ProgressPayload {
        progress: 100.0,
        status_text: "Playlist descargada (saltando repetidos)".into()
    }).unwrap();

    Ok("Playlist completada".into())
}
