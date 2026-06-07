import React, { useState, useRef, useEffect } from 'react';
import { VideoFile } from './Videos';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';

const getStreamUrl = (path: string) => {
  return `stream://localhost/${encodeURIComponent(path)}`;
};

interface VideoPlayerProps {
  currentVideo: VideoFile | null;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  isLoop: boolean;
  setIsLoop: (loop: boolean) => void;
  onNext: () => void;
  onPrev: () => void;
  isPanelVisible: boolean;
  setIsPanelVisible: (visible: boolean) => void;
  isFullscreen: boolean;
  setIsFullscreen: (fullscreen: boolean) => void;
}

/**
 * Componente del Reproductor de Video.
 * Optimizado para rendimiento nativo usando convertFileSrc.
 */
export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  currentVideo,
  isPlaying,
  setIsPlaying,
  isLoop,
  setIsLoop,
  onNext,
  onPrev,
  isPanelVisible,
  setIsPanelVisible,
  isFullscreen,
  setIsFullscreen
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [codecError, setCodecError] = useState(false);
  const [useStreamProtocol, setUseStreamProtocol] = useState(false);

  // Resetear estados cuando cambia el video
  useEffect(() => {
    setCodecError(false);
    setUseStreamProtocol(false);
  }, [currentVideo]);

  // Sincronizar estado de reproducción
  useEffect(() => {
    if (videoRef.current && currentVideo) {
      if (isPlaying) {
        videoRef.current.play().catch(() => {
          // Las interrupciones de carga son normales al cambiar rápido
        });
      } else {
        videoRef.current.pause();
      }
    }
  }, [isPlaying, currentVideo, useStreamProtocol]);

  // Manejo de tiempo y progreso
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const p = (videoRef.current.currentTime / videoRef.current.duration) * 100;
      setProgress(p || 0);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (videoRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = (e.clientX - rect.left) / rect.width;
      videoRef.current.currentTime = pos * videoRef.current.duration;
    }
  };

  const handleVideoEnded = () => {
    if (isLoop) {
      if (videoRef.current) {
        videoRef.current.currentTime = 0;
        videoRef.current.play();
      }
    } else {
      onNext();
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      playerContainerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [setIsFullscreen]);

  // Determinar la fuente del video
  const videoSrc = React.useMemo(() => {
    if (!currentVideo) return '';
    return useStreamProtocol 
      ? getStreamUrl(currentVideo.path) 
      : convertFileSrc(currentVideo.path);
  }, [currentVideo, useStreamProtocol]);

  return (
    <div className={`video-player-wrapper ${isFullscreen ? 'is-fs' : ''}`} ref={playerContainerRef}>
      <div className="video-display-area">
        {currentVideo ? (
          <>
            <video 
              ref={videoRef}
              key={videoSrc}
              src={videoSrc}
              className="main-video-element"
              onTimeUpdate={handleTimeUpdate}
              onEnded={handleVideoEnded}
              onClick={() => setIsPlaying(!isPlaying)}
              onError={(e) => {
                const err = (e.target as any).error;
                invoke('log_terminal', { message: `[FRONTEND]: Error de video (Código ${err?.code}). Src: ${useStreamProtocol ? 'Stream' : 'Native'}` });
                
                if (!useStreamProtocol) {
                  // Si falló el nativo, intentamos con el stream protocol (transcoding)
                  invoke('log_terminal', { message: `[FRONTEND]: Falló reproducción nativa. Intentando con Motor de Códecs (FFmpeg)...` });
                  setUseStreamProtocol(true);
                } else {
                  // Si el stream protocol también falló, entonces sí hay un error crítico
                  setCodecError(true);
                  invoke('log_terminal', { message: `[CRÍTICO]: Error de Decodificación persistente incluso con FFmpeg.` });
                }
              }}
            />
            
            {codecError && (
              <div className="video-error-overlay">
                <div className="error-content">
                  <span className="error-icon">🎬</span>
                  <h3>Error de Reproducción</h3>
                  <p>
                    {useStreamProtocol 
                      ? "El Motor de Códecs (FFmpeg) no pudo procesar este video." 
                      : "Tu sistema no soporta este formato de video de forma nativa."}
                  </p>
                  
                  {!useStreamProtocol && (
                    <div className="linux-advice" style={{ fontSize: '0.85rem', color: '#aaa', margin: '10px 0', textAlign: 'left', padding: '10px', background: '#222', borderRadius: '5px' }}>
                      <p><strong>Tip para Linux:</strong> Instala los plugins de GStreamer para soporte total:</p>
                      <code>sudo apt install gstreamer1.0-libav gstreamer1.0-plugins-bad gstreamer1.0-plugins-ugly</code>
                    </div>
                  )}

                  <div className="fallback-actions">
                    {!useStreamProtocol ? (
                      <button className="btn-fallback" onClick={() => setUseStreamProtocol(true)}>
                        ⚙️ Usar Motor FFmpeg
                      </button>
                    ) : (
                      <button 
                        className="btn-fallback" 
                        onClick={() => {
                          if (currentVideo) {
                            const query = encodeURIComponent(currentVideo.title);
                            window.open(`https://www.youtube.com/results?search_query=${query}`, '_blank');
                          }
                        }}
                      >
                        🌐 Ver en YouTube
                      </button>
                    )}
                    <button className="btn-retry-simple" onClick={() => window.location.reload()}>🔄 Reintentar</button>
                  </div>
                  {useStreamProtocol && !codecError && (
                    <p style={{ marginTop: '15px', fontSize: '0.8rem', color: '#ff9900' }}>
                      Si el video no carga, asegúrate de que FFmpeg esté en la carpeta <code>src-tauri/bin/</code>.
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="video-placeholder">
            <span>Selecciona un video de la biblioteca</span>
          </div>
        )}

        <div className="video-controls-overlay">
          <div className="video-progress-container" onClick={handleSeek}>
            <div className="video-progress-bar" style={{ width: `${progress}%` }}></div>
          </div>
          
          <div className="video-size-actions">
            <button 
              className={`size-btn ${!isPanelVisible ? 'active-toggle' : ''}`} 
              onClick={() => setIsPanelVisible(!isPanelVisible)}
              title={isPanelVisible ? "Ocultar panel" : "Mostrar panel"}
            >
              ↔
            </button>
            <button 
              className={`size-btn ${isFullscreen ? 'active-toggle' : ''}`} 
              onClick={toggleFullscreen}
              title="Pantalla completa"
            >
              ⛶
            </button>
          </div>
        </div>
      </div>

      {!isFullscreen && (
        <div className="playback-controls">
          <button 
            className={`control-btn repeat-btn ${isLoop ? 'loop-active' : ''}`} 
            onClick={() => setIsLoop(!isLoop)}
            title="Bucle"
          >
            🔄
          </button>
          <button className="control-btn" onClick={onPrev} title="Anterior">
            ⏮
          </button>
          <button 
            className="control-btn play-pause-btn" 
            onClick={() => setIsPlaying(!isPlaying)}
          >
            {isPlaying ? '⏸' : '▶'}
          </button>
          <button className="control-btn" onClick={onNext} title="Siguiente">
            ⏭
          </button>
        </div>
      )}
    </div>
  );
};
