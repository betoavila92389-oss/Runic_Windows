use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use id3::{Tag, TagLike};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use std::io::Read;
use tauri::http::{header, StatusCode};
use percent_encoding::percent_decode_str;

mod downloader;

#[derive(Serialize)]
struct Song {
    title: String,
    artist: String,
    album: String,
    path: String,
}

#[derive(Serialize)]
struct Video {
    title: String,
    path: String,
    thumbnail: Option<String>,
    created_at: u64, // Unix timestamp
}

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

fn collect_songs(dir: &Path, songs: &mut Vec<Song>) {
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_songs(&path, songs);
            } else {
                if let Some(ext) = path.extension() {
                    let ext_str = ext.to_string_lossy().to_lowercase();
                    if ext_str == "mp3" || ext_str == "m4a" || ext_str == "flac" || ext_str == "wav" {
                        let mut title = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                        let mut artist = "Desconocido".to_string();
                        let mut album = "Desconocido".to_string();

                        if let Ok(tag) = Tag::read_from_path(&path) {
                            if let Some(t) = tag.title() {
                                title = t.to_string();
                            }
                            if let Some(a) = tag.artist() {
                                artist = a.to_string();
                            }
                            if let Some(al) = tag.album() {
                                album = al.to_string();
                            }
                        }

                        songs.push(Song {
                            title,
                            artist,
                            album,
                            path: path.to_string_lossy().to_string(),
                        });
                    }
                }
            }
        }
    }
}

fn collect_videos(dir: &Path, videos: &mut Vec<Video>) {
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_videos(&path, videos);
            } else {
                if let Some(ext) = path.extension() {
                    let ext_str = ext.to_string_lossy().to_lowercase();
                    if ["mp4", "mkv", "webm", "avi", "mov"].contains(&ext_str.as_str()) {
                        let title = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                        let metadata = entry.metadata().ok();
                        let created_at = metadata
                            .and_then(|m| m.created().ok())
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_secs())
                            .unwrap_or(0);

                        // Buscar miniatura (mismo nombre .jpg, .png, .webp)
                        let mut thumbnail = None;
                        for t_ext in ["jpg", "jpeg", "png", "webp"] {
                            let t_path = path.with_extension(t_ext);
                            if t_path.exists() {
                                thumbnail = Some(t_path.to_string_lossy().to_string());
                                break;
                            }
                        }

                        videos.push(Video {
                            title,
                            path: path.to_string_lossy().to_string(),
                            thumbnail,
                            created_at,
                        });
                    }
                }
            }
        }
    }
}

#[tauri::command]
async fn scan_music_library() -> Vec<Song> {
    let mut songs = Vec::new();
    if let Ok((_, music_dir)) = downloader::get_runic_dirs() {
        collect_songs(&music_dir, &mut songs);
    }
    
    // Sort songs by title, ignoring case and accents ideally, but a simple lowercase sort is a start
    // We will let the frontend do the robust sorting and filtering as requested.
    songs.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
    songs
}

#[tauri::command]
async fn scan_video_library() -> Vec<Video> {
    let mut videos = Vec::new();
    if let Ok((video_dir, _)) = downloader::get_runic_dirs() {
        collect_videos(&video_dir, &mut videos);
    }
    videos.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
    videos
}

#[tauri::command]
fn get_song_cover(path: String) -> Option<String> {
    println!("[BACKEND PROCEDURE]: Buscando carátula para: {}", path);
    if let Ok(tag) = Tag::read_from_path(&path) {
        if let Some(pic) = tag.pictures().next() {
            println!("[BACKEND PROCEDURE]: Carátula encontrada. Procesando imagen...");
            let b64 = STANDARD.encode(&pic.data);
            let mime = if pic.mime_type.is_empty() { "image/jpeg" } else { &pic.mime_type };
            return Some(format!("data:{};base64,{}", mime, b64));
        }
    }
    println!("[BACKEND PROCEDURE]: No se encontró carátula embebida.");
    None
}

#[tauri::command]
fn log_terminal(message: String) {
    println!("[FRONTEND LOG]: {}", message);
}

#[tauri::command]
fn get_audio_data(path: String) -> Result<String, String> {
    let data = fs::read(&path).map_err(|e| format!("Error leyendo archivo: {}", e))?;
    let b64 = STANDARD.encode(&data);
    let ext = Path::new(&path).extension()
        .and_then(|s| s.to_str())
        .unwrap_or("mp3")
        .to_lowercase();
    
    let mime = match ext.as_str() {
        "m4a" => "audio/mp4",
        "flac" => "audio/flac",
        "wav" => "audio/wav",
        _ => "audio/mpeg",
    };
    
    Ok(format!("data:{};base64,{}", mime, b64))
}

#[tauri::command]
fn get_video_data(path: String) -> Result<String, String> {
    let data = fs::read(&path).map_err(|e| format!("Error leyendo archivo: {}", e))?;
    let b64 = STANDARD.encode(&data);
    let ext = Path::new(&path).extension()
        .and_then(|s| s.to_str())
        .unwrap_or("mp4")
        .to_lowercase();
    
    let mime = match ext.as_str() {
        "webm" => "video/webm",
        "mkv" => "video/x-matroska",
        "avi" => "video/x-msvideo",
        "mov" => "video/quicktime",
        _ => "video/mp4",
    };
    
    Ok(format!("data:{};base64,{}", mime, b64))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Nos aseguramos de que los directorios existan al iniciar
    let _ = downloader::get_runic_dirs();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .register_uri_scheme_protocol("stream", |_app, request| {
            let path_raw = request.uri().path();
            let mut path_str = percent_decode_str(path_raw).decode_utf8_lossy().into_owned();
            
            if path_str.starts_with("//") { path_str = path_str[1..].to_string(); }
            if path_str.starts_with('/') && path_str.chars().nth(2) == Some(':') {
                path_str = path_str[1..].to_string();
            }

            let path = PathBuf::from(&path_str);
            if !path.exists() {
                return tauri::http::Response::builder().status(StatusCode::NOT_FOUND).body(Vec::new()).unwrap();
            }

            // Fallback: Servir archivo original con soporte de Range (Streaming real)
            // Esto es mucho más robusto que FFmpeg si el navegador lo soporta.
            match fs::File::open(&path) {
                Ok(mut file) => {
                    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("mp4");
                    let mime = match ext {
                        "webm" => "video/webm",
                        "mkv" => "video/x-matroska",
                        _ => "video/mp4",
                    };
                    
                    let metadata = file.metadata().unwrap();
                    let len = metadata.len();
                    
                    let response = tauri::http::Response::builder()
                        .header(header::CONTENT_TYPE, mime)
                        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*");

                    let range = request.headers().get("range").and_then(|r| r.to_str().ok());
                    
                    if let Some(range_str) = range {
                        if range_str.starts_with("bytes=") {
                            let parts: Vec<&str> = range_str["bytes=".len()..].split('-').collect();
                            if let Ok(start) = parts[0].parse::<u64>() {
                                let end = parts.get(1).and_then(|s| s.parse::<u64>().ok()).unwrap_or(len - 1);
                                let end = end.min(len - 1);
                                
                                if start <= end {
                                    // Servimos un chunk razonable (2MB para respuesta rápida)
                                    let chunk_size = (end - start + 1).min(2 * 1024 * 1024);
                                    
                                    use std::io::Seek;
                                    if file.seek(std::io::SeekFrom::Start(start)).is_ok() {
                                        let mut buffer = vec![0u8; chunk_size as usize];
                                        let n = file.read(&mut buffer).unwrap_or(0);
                                        buffer.truncate(n);
                                        
                                        return response
                                            .status(StatusCode::PARTIAL_CONTENT)
                                            .header(header::CONTENT_RANGE, format!("bytes {}-{}/{}", start, start + n as u64 - 1, len))
                                            .header(header::CONTENT_LENGTH, n)
                                            .body(buffer)
                                            .unwrap();
                                    }
                                }
                            }
                        }
                    }

                    // Sin range: Enviamos los primeros 2MB
                    let mut buffer = vec![0u8; 2 * 1024 * 1024];
                    let n = file.read(&mut buffer).unwrap_or(0);
                    buffer.truncate(n);
                    
                    response
                        .header(header::CONTENT_LENGTH, n)
                        .body(buffer)
                        .unwrap()
                }
                Err(e) => {
                    println!("[BACKEND ERROR]: Error abriendo archivo: {}", e);
                    tauri::http::Response::builder().status(StatusCode::INTERNAL_SERVER_ERROR).body(Vec::new()).unwrap()
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            greet, 
            scan_music_library,
            scan_video_library,
            get_song_cover,
            log_terminal,
            get_audio_data,
            get_video_data,
            downloader::get_metadata,
            downloader::check_local_video,
            downloader::check_local_music,
            downloader::download_video,
            downloader::download_music,
            downloader::download_playlist,
            downloader::cancel_download
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
