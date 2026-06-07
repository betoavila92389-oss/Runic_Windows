import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { TopInputArea } from './TopInputArea';
import { PreviewVideoBox } from './PreviewVideoBox';
import { DownloadControlsVideo } from './DownloadControlsVideo';
import { DownloadControlsMusic } from './DownloadControlsMusic';
import { PlaylistPanel } from './PlaylistPanel';
import { GlobalProgressBar } from './GlobalProgressBar';

// Tipos reflejando el backend de Rust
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
  entries?: YtMetadata[];
}

export interface LocalCheckResult {
  exists: boolean;
  filename?: string;
  size_bytes?: number;
}

interface ProgressPayload {
  progress: number;
  status_text: string;
}

export const Downloads: React.FC = () => {
  const [url, setUrl] = useState('');
  const [metadata, setMetadata] = useState<YtMetadata | null>(null);
  const [scenario, setScenario] = useState<'video' | 'music' | 'playlist' | null>(null);
  
  // Estados de carga y progreso
  const [isSearching, setIsSearching] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');

  // Estados para validación local
  const [videoCheck, setVideoCheck] = useState<LocalCheckResult | null>(null);
  const [musicCheck, setMusicCheck] = useState<LocalCheckResult | null>(null);

  // Escuchar eventos de progreso desde Rust
  useEffect(() => {
    const unlisten = listen<ProgressPayload>('download-progress', (event) => {
      setProgress(event.payload.progress);
      setStatusText(event.payload.status_text);
      if (event.payload.progress >= 100) {
        setTimeout(() => setIsDownloading(false), 3000); // Ocultar después de 3s
      }
    });

    return () => {
      unlisten.then(f => f());
    };
  }, []);

  const handleSearch = async (searchUrl: string) => {
    setIsSearching(true);
    setMetadata(null);
    setScenario(null);
    setUrl(searchUrl);
    setVideoCheck(null);
    setMusicCheck(null);
    
    try {
      // Llamada al backend de Rust para obtener metadata usando yt-dlp
      const data = await invoke<YtMetadata>('get_metadata', { url: searchUrl });
      setMetadata(data);

      let detectedScenario: 'video' | 'music' | 'playlist' = 'video';
      
      const isPlaylistUrl = searchUrl.includes('list=');

      if (data._type === 'playlist' || data.entries || isPlaylistUrl) {
        detectedScenario = 'playlist';
      } else if (searchUrl.includes('music.youtube.com') || (data.artist && data.album)) {
        // Si el enlace es de YT Music explícitamente, o tiene metadatos oficiales musicales, lo tratamos como Música.
        detectedScenario = 'music';
      } else {
        detectedScenario = 'video';
      }
      
      setScenario(detectedScenario);

      if (detectedScenario !== 'playlist') {
        // Ejecutar comprobaciones locales asíncronas

        const vCheck = await invoke<LocalCheckResult>('check_local_video', { 
          title: data.title || 'Desconocido', 
          quality: '1080p' // Por defecto revisamos 1080p, esto cambiará si el usuario cambia el select
        });
        setVideoCheck(vCheck);

        const mCheck = await invoke<LocalCheckResult>('check_local_music', { 
          title: data.title || 'Desconocido', 
          artist: data.artist || data.uploader 
        });
        setMusicCheck(mCheck);
      }
    } catch (error) {
      console.error("Error al buscar metadata:", error);
      alert(`Error al buscar la URL: ${error}`);
    } finally {
      setIsSearching(false);
    }
  };

  // Función para re-verificar video cuando el usuario cambia la calidad
  const handleQualityChange = async (quality: string) => {
    if (!metadata) return;
    try {
      const vCheck = await invoke<LocalCheckResult>('check_local_video', { 
        title: metadata.title, 
        quality 
      });
      setVideoCheck(vCheck);
    } catch (error) {
      console.error(error);
    }
  };

  const startDownload = () => {
    setIsDownloading(true);
    setProgress(0);
    setStatusText("Iniciando...");
  };

  const resetUI = () => {
    setUrl('');
    setMetadata(null);
    setScenario(null);
    setVideoCheck(null);
    setMusicCheck(null);
  };

  const handleDownloadVideo = async (quality: string, ext: string, formatId: string) => {
    if (!metadata) return;
    startDownload();
    try {
      await invoke('download_video', {
        url,
        title: metadata.title,
        quality,
        ext,
        formatId
      });
      setTimeout(() => resetUI(), 3000);
    } catch (error) {
      setStatusText(`Error: ${error}`);
      setIsDownloading(false);
    }
  };

  const handleDownloadMusic = async () => {
    if (!metadata) return;
    startDownload();
    try {
      await invoke('download_music', {
        url,
        title: metadata.title || 'Desconocido'
      });
      setTimeout(() => resetUI(), 3000);
    } catch (error) {
      setStatusText(`Error: ${error}`);
      setIsDownloading(false);
    }
  };

  const handleDownloadPlaylist = async () => {
    startDownload();
    try {
      await invoke('download_playlist', { url });
      setTimeout(() => resetUI(), 3000);
    } catch (error) {
      setStatusText(`Error: ${error}`);
      setIsDownloading(false);
    }
  };

  const handleCancel = async () => {
    try {
      await invoke('cancel_download');
      setIsDownloading(false);
      setStatusText("Descarga cancelada.");
    } catch (error) {
      console.error("Error cancelando:", error);
    }
  };

  return (
    <>
      <div className={`downloads-tab ${scenario === 'playlist' ? 'playlist-active' : ''}`}>
        <div className="downloads-main-area">
          <TopInputArea onSearch={handleSearch} url={url} onUrlChange={setUrl} disabled={isDownloading} />
          
          {isSearching ? (
            <div className="preview-container"><p>Cargando...</p></div>
          ) : (
            <PreviewVideoBox metadata={metadata} scenario={scenario} />
          )}
          
          {scenario !== 'playlist' && (
            <div className="controls-row">
              <DownloadControlsVideo 
                metadata={metadata} 
                localCheck={videoCheck}
                onQualityChange={handleQualityChange}
                onDownload={handleDownloadVideo}
                disabled={!metadata || scenario === 'music' || isDownloading} 
              />
              <DownloadControlsMusic 
                localCheck={musicCheck}
                onDownload={handleDownloadMusic}
                disabled={!metadata || isDownloading}
              />
            </div>
          )}
        </div>

        {scenario === 'playlist' && metadata?.entries && (
          <PlaylistPanel 
            entries={metadata.entries} 
            onDownloadAll={handleDownloadPlaylist} 
            isDownloading={isDownloading}
          />
        )}
      </div>

      <GlobalProgressBar 
        isDownloading={isDownloading} 
        progress={progress} 
        statusText={statusText}
        onCancel={handleCancel}
      />
    </>
  );
};
