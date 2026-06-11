/**
 * Downloads.tsx
 * 
 * Este es el componente principal de la pestaña de Descargas.
 * Gestiona la lógica de búsqueda de URLs, detección de tipo de contenido,
 * verificación de archivos locales y orquestación de las descargas de video y música.
 */

import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { TopInputArea } from './TopInputArea';
import { PreviewVideoBox } from './PreviewVideoBox';
import { DownloadControlsVideo } from './DownloadControlsVideo';
import { DownloadControlsMusic } from './DownloadControlsMusic';
import { PlaylistPanel } from './PlaylistPanel';
import { GlobalProgressBar } from './GlobalProgressBar';

/**
 * Interfaces de datos que replican las estructuras del backend en Rust.
 */
export interface YtFormat {
  format_id: string;
  ext: string;
  resolution?: string;
  height?: number;
  vcodec?: string;
  format_note?: string;
  filesize?: number;
  filesize_approx?: number;
}

export interface YtMetadata {
  id?: string;
  title?: string;
  uploader?: string;
  artist?: string;
  album?: string;
  thumbnail?: string;
  thumbnails?: { url: string; width?: number; height?: number }[];
  duration?: number;
  webpage_url?: string;
  _type?: string;
  formats?: YtFormat[];
  entries?: YtMetadata[]; // Para listas de reproducción
}

export interface LocalCheckResult {
  exists: boolean;
  filename?: string;
  size_bytes?: number;
  relative_path?: string;
}

interface ProgressPayload {
  progress: number;
  status_text: string;
  skipped?: string[];
  errors?: string[];
}

export const Downloads: React.FC = () => {
  // --- Estados de Entrada y Datos ---
  const [url, setUrl] = useState('');
  const [metadata, setMetadata] = useState<YtMetadata | null>(null);
  const [scenario, setScenario] = useState<'video' | 'music' | 'playlist' | null>(null);
  
  // --- Estados de UI y Progreso ---
  const [isSearching, setIsSearching] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [downloadSummary, setDownloadSummary] = useState<{ skipped: string[], errors: string[] } | null>(null);

  // --- Estados para Validación de Archivos Existentes ---
  const [videoCheck, setVideoCheck] = useState<LocalCheckResult | null>(null);
  const [musicCheck, setMusicCheck] = useState<LocalCheckResult | null>(null);

  /**
   * useEffect: Escucha de eventos del sistema (Tauri Events).
   * Registra un listener para 'download-progress' enviado desde el backend en Rust.
   * Esto permite actualizar la UI en tiempo real mientras yt-dlp trabaja en segundo plano.
   */
  useEffect(() => {
    const unlisten = listen<ProgressPayload>('download-progress', (event) => {
      setProgress(event.payload.progress);
      setStatusText(event.payload.status_text);
      
      // Manejo del fin de la descarga o errores/omisiones en listas.
      if (event.payload.progress >= 100) {
        if ((event.payload.skipped && event.payload.skipped.length > 0) || (event.payload.errors && event.payload.errors.length > 0)) {
           setDownloadSummary({
             skipped: event.payload.skipped || [],
             errors: event.payload.errors || []
           });
        }
        // Ocultamos la barra de progreso después de 5 segundos.
        setTimeout(() => setIsDownloading(false), 5000);
      }
    });

    // Cleanup: Elimina el listener cuando el componente se desmonta.
    return () => {
      unlisten.then(f => f());
    };
  }, []);

  /**
   * handleSearch: Procesa una URL introducida.
   * Llama al backend para extraer metadatos y decide si es un video, música o lista.
   */
  const handleSearch = async (searchUrl: string) => {
    setIsSearching(true);
    // Reiniciamos estados previos
    setMetadata(null);
    setScenario(null);
    setUrl(searchUrl);
    setVideoCheck(null);
    setMusicCheck(null);
    setDownloadSummary(null);
    
    try {
      /**
       * Invocamos 'get_metadata' en Rust.
       * Rust ejecuta 'yt-dlp --dump-json' y devuelve el objeto procesado.
       */
      const data = await invoke<YtMetadata>('get_metadata', { url: searchUrl });
      setMetadata(data);

      let detectedScenario: 'video' | 'music' | 'playlist' = 'video';
      
      // Lógica de detección de escenario (Diferencia entre Video regular, YT Music o Playlist)
      const isWatchUrl = searchUrl.includes('watch?v=') || searchUrl.includes('music.youtube.com/watch?v=');

      if ((data._type === 'playlist' || data.entries) && !isWatchUrl) {
        detectedScenario = 'playlist';
      } else if (searchUrl.includes('music.youtube.com') || (data.artist && data.album)) {
        detectedScenario = 'music';
      } else {
        detectedScenario = 'video';
      }
      
      setScenario(detectedScenario);

      /**
       * Verificación Local:
       * Si no es una lista, preguntamos a Rust si el archivo ya existe en el disco 
       * para evitar descargas redundantes.
       */
      if (detectedScenario !== 'playlist') {
        const vCheck = await invoke<LocalCheckResult>('check_local_video', { 
          title: data.title || 'Desconocido', 
          quality: '1080p' 
        });
        setVideoCheck(vCheck);

        const mCheck = await invoke<LocalCheckResult>('check_local_music', { 
          title: data.title || 'Desconocido', 
          artist: data.artist || data.uploader 
        });
        setMusicCheck(mCheck);
      }
    } catch (error) {
      // console.error("Error al buscar metadata:", error);
      alert(`Error al buscar la URL: ${error}`);
    } finally {
      setIsSearching(false);
    }
  };

  /**
   * handleQualityChange: Se dispara cuando el usuario cambia la resolución en el selector de video.
   * Re-verifica si esa calidad específica ya existe localmente.
   */
  const handleQualityChange = async (quality: string) => {
    if (!metadata) return;
    try {
      const vCheck = await invoke<LocalCheckResult>('check_local_video', { 
        title: metadata.title, 
        quality 
      });
      setVideoCheck(vCheck);
    } catch (error) {
      // console.error(error);
    }
  };

  /**
   * Funciones auxiliares para iniciar el estado de descarga y limpiar UI.
   */
  const startDownload = () => {
    setIsDownloading(true);
    setProgress(0);
    setStatusText("Iniciando...");
    setDownloadSummary(null);
  };

  const resetUI = () => {
    setUrl('');
    setMetadata(null);
    setScenario(null);
    setVideoCheck(null);
    setMusicCheck(null);
    setDownloadSummary(null);
  };

  // --- Manejadores de Descarga (Invocan comandos de Rust) ---

  const handleDownloadVideo = async (quality: string, ext: string, formatId: string) => {
    if (!metadata) return;
    startDownload();
    try {
      await invoke('download_video', {
        url,
        title: metadata.title,
        quality,
        ext,
        formatId: formatId
      });
      setTimeout(() => resetUI(), 3000);
    } catch (error) {
      // console.error("Error en descarga de video:", error);
      setStatusText(`Error: ${error}`);
      // No ocultamos inmediatamente para que el usuario vea el error en la barra.
      setTimeout(() => setIsDownloading(false), 10000);
    }
  };

  const handleDownloadMusic = async () => {
    if (!metadata) return;
    startDownload();
    try {
      await invoke('download_music', {
        url,
        title: metadata.title || 'Desconocido',
        artist: metadata.artist || metadata.uploader || 'Desconocido'
      });
      setTimeout(() => resetUI(), 3000);
    } catch (error) {
      // console.error("Error en descarga de música:", error);
      setStatusText(`Error: ${error}`);
      setTimeout(() => setIsDownloading(false), 10000);
    }
  };

  const handleDownloadPlaylist = async () => {
    startDownload();
    try {
      await invoke('download_playlist', { url });
    } catch (error) {
      setStatusText(`Error: ${error}`);
      setIsDownloading(false);
    }
  };

  /**
   * handleCancel: Envía una señal al backend para terminar el proceso de descarga.
   */
  const handleCancel = async () => {
    try {
      await invoke('cancel_download');
      setIsDownloading(false);
      setStatusText("Descarga cancelada.");
    } catch (error) {
      // console.error("Error cancelando:", error);
    }
  };

  const localExists = videoCheck?.exists || musicCheck?.exists;
  const localPath = videoCheck?.relative_path || musicCheck?.relative_path;

  return (
    <>
      <div className={`downloads-tab ${scenario === 'playlist' ? 'playlist-active' : ''}`}>
        <div className="downloads-main-area">
          {/* Componente de búsqueda superior */}
          <TopInputArea onSearch={handleSearch} url={url} onUrlChange={setUrl} disabled={isDownloading} />
          
          {/* Vista previa: Muestra cargando o los datos del video */}
          {isSearching ? (
            <div className="preview-container"><p>Cargando...</p></div>
          ) : (
            <PreviewVideoBox metadata={metadata} scenario={scenario} />
          )}
          
          {/* Controles de descarga (Video/Música) - Solo para tracks individuales */}
          {scenario !== 'playlist' && (
            <div className="controls-row">
              <DownloadControlsVideo 
                metadata={metadata} 
                localCheck={videoCheck}
                onQualityChange={handleQualityChange}
                onDownload={handleDownloadVideo}
                disabled={!metadata || isDownloading} 
              />
              <DownloadControlsMusic 
                localCheck={musicCheck}
                onDownload={handleDownloadMusic}
                disabled={!metadata || isDownloading}
              />
            </div>
          )}

          {/* Etiqueta informativa de archivo local existente */}
          {localExists && localPath && !isDownloading && (
            <div className="local-exists-label" style={{ 
              marginTop: '20px', 
              padding: '10px', 
              backgroundColor: 'rgba(76, 175, 80, 0.1)', 
              borderLeft: '4px solid #4CAF50',
              borderRadius: '4px',
              fontSize: '0.9rem',
              color: '#4CAF50',
              textAlign: 'center'
            }}>
              La canción o el video ya se descargó y se encuentra en: <strong>{localPath}</strong>
            </div>
          )}

          {/* Resumen post-descarga para listas de reproducción */}
          {downloadSummary && (
            <div className="download-summary-panel" style={{
              marginTop: '20px',
              padding: '15px',
              backgroundColor: '#2a2a2a',
              borderRadius: '8px',
              fontSize: '0.85rem',
              color: '#eee',
              border: '1px solid #444',
              maxHeight: '200px',
              overflowY: 'auto'
            }}>
              <h4 style={{ margin: '0 0 10px 0', color: '#ff9800' }}>Resumen de la Playlist:</h4>
              
              {downloadSummary.skipped.length > 0 && (
                <div style={{ marginBottom: '10px' }}>
                  <p style={{ fontWeight: 'bold', color: '#81c784', margin: '5px 0' }}>Omitidas (Ya existen):</p>
                  <ul style={{ margin: '0', paddingLeft: '20px' }}>
                    {downloadSummary.skipped.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}
              
              {downloadSummary.errors.length > 0 && (
                <div>
                  <p style={{ fontWeight: 'bold', color: '#e57373', margin: '5px 0' }}>Errores:</p>
                  <ul style={{ margin: '0', paddingLeft: '20px' }}>
                    {downloadSummary.errors.map((e, i) => <li key={i}>{e}</li>)}
                  </ul>
                </div>
              )}
              
              <button 
                onClick={() => setDownloadSummary(null)}
                style={{
                  marginTop: '10px',
                  padding: '5px 10px',
                  backgroundColor: '#444',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#fff',
                  cursor: 'pointer'
                }}
              >
                Cerrar resumen
              </button>
            </div>
          )}
        </div>

        {/* Panel lateral de Playlist: Se muestra si se detecta una lista de reproducción */}
        {scenario === 'playlist' && metadata?.entries && (
          <PlaylistPanel 
            entries={metadata.entries} 
            onDownloadAll={handleDownloadPlaylist} 
            isDownloading={isDownloading}
          />
        )}
      </div>

      {/* Barra de progreso global */}
      <GlobalProgressBar 
        isDownloading={isDownloading} 
        progress={progress} 
        statusText={statusText}
        onCancel={handleCancel}
      />
    </>
  );
};
