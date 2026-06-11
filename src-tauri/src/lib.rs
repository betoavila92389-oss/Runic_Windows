/**
 * lib.rs
 * 
 * Este archivo es el núcleo de la lógica de Rust de la aplicación.
 * Define los comandos de Tauri que son invocados desde el frontend, 
 * gestiona la biblioteca musical local y configura el ciclo de vida de la aplicación.
 */

use serde::Serialize;
use std::fs;
use std::path::{Path};
use id3::{Tag, TagLike};
use base64::{Engine as _, engine::general_purpose::STANDARD};

mod downloader;

/**
 * Struct Song
 * Representa una canción con sus metadatos básicos para ser enviada al frontend.
 */
#[derive(Serialize)]
struct Song {
    title: String,
    artist: String,
    album: String,
    path: String,
}

/**
 * greet (Comando Tauri)
 * Un comando de ejemplo simple que devuelve un saludo.
 */
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hola, {}! Has sido saludado desde Rust!", name)
}

/**
 * collect_songs
 * Función recursiva que recorre directorios buscando archivos de audio (.mp3, .m4a, etc.).
 * Extrae los metadatos ID3 si están disponibles; de lo contrario, usa el nombre del archivo.
 */
fn collect_songs(dir: &Path, songs: &mut Vec<Song>) {
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                // Si es un directorio, seguimos explorando recursivamente.
                collect_songs(&path, songs);
            } else {
                // Filtramos por extensiones de audio soportadas.
                if let Some(ext) = path.extension() {
                    let ext_str = ext.to_string_lossy().to_lowercase();
                    if ext_str == "mp3" || ext_str == "m4a" || ext_str == "flac" || ext_str == "wav" {
                        let mut title = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                        let mut artist = "Desconocido".to_string();
                        let mut album = "Desconocido".to_string();

                        // Intentamos leer etiquetas ID3 del archivo.
                        if let Ok(tag) = Tag::read_from_path(&path) {
                            if let Some(t) = tag.title() { title = t.to_string(); }
                            if let Some(a) = tag.artist() { artist = a.to_string(); }
                            if let Some(al) = tag.album() { album = al.to_string(); }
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

/**
 * scan_music_library (Comando Tauri)
 * Escanea las carpetas de música locales y devuelve una lista ordenada de canciones.
 */
#[tauri::command]
async fn scan_music_library() -> Vec<Song> {
    let mut songs = Vec::new();
    // Obtenemos la ruta de música configurada en el módulo downloader.
    if let Ok((_, music_dir)) = downloader::get_runic_dirs() {
        collect_songs(&music_dir, &mut songs);
    }
    
    // Ordenamos alfabéticamente por título.
    songs.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
    songs
}

/**
 * get_song_cover (Comando Tauri)
 * Extrae la carátula embebida en un archivo de audio y la devuelve como una cadena Base64.
 * Esto permite mostrar la imagen directamente en el frontend usando un Data URL.
 */
#[tauri::command]
fn get_song_cover(path: String) -> Option<String> {
    // println!("[BACKEND PROCEDURE]: Buscando carátula para: {}", path);
    if let Ok(tag) = Tag::read_from_path(&path) {
        if let Some(pic) = tag.pictures().next() {
            // println!("[BACKEND PROCEDURE]: Carátula encontrada. Procesando imagen...");
            let b64 = STANDARD.encode(&pic.data);
            let mime = if pic.mime_type.is_empty() { "image/jpeg" } else { &pic.mime_type };
            return Some(format!("data:{};base64,{}", mime, b64));
        }
    }
    // println!("[BACKEND PROCEDURE]: No se encontró carátula embebida.");
    None
}

/**
 * log_terminal (Comando Tauri)
 * Permite al frontend imprimir mensajes directamente en la terminal de Rust (stdout).
 * Útil para depuración centralizada.
 */
#[allow(unused_variables)]
#[tauri::command]
fn log_terminal(message: String) {
    // println!("[FRONTEND LOG]: {}", message);
}

/**
 * get_audio_data (Comando Tauri)
 * Lee un archivo de audio completo de forma binaria y lo devuelve como un Data URL en Base64.
 * Esto se usa en el reproductor para cargar archivos locales de forma segura.
 */
#[tauri::command]
fn get_audio_data(path: String) -> Result<String, String> {
    let data = fs::read(&path).map_err(|e| format!("Error leyendo archivo: {}", e))?;
    let b64 = STANDARD.encode(&data);
    let ext = Path::new(&path).extension()
        .and_then(|s| s.to_str())
        .unwrap_or("mp3")
        .to_lowercase();
    
    // Determinamos el tipo MIME adecuado según la extensión.
    let mime = match ext.as_str() {
        "m4a" => "audio/mp4",
        "flac" => "audio/flac",
        "wav" => "audio/wav",
        _ => "audio/mpeg",
    };
    
    Ok(format!("data:{};base64,{}", mime, b64))
}

/**
 * run
 * Punto de entrada principal de la biblioteca. Configura Tauri, plugins y comandos.
 */
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Aseguramos que los directorios de descarga existan.
    let _ = downloader::get_runic_dirs();
    
    /*
     * Sincronizamos el índice de música en un hilo separado al iniciar la app.
     * Esto evita bloquear la carga de la interfaz de usuario.
     */
    std::thread::spawn(|| {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            let _ = downloader::sync_music_index().await;
        });
    });

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet, 
            scan_music_library,
            downloader::sync_music_index,
            get_song_cover,
            log_terminal,
            get_audio_data,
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
