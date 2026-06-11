import React, { useState, useRef, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Song } from './Music';

/**
 * Interface Props
 * Define la comunicación entre la pestaña de música y el reproductor.
 */
interface Props {
  // La canción cargada actualmente.
  currentSong: Song | null;
  // Señal numérica para forzar la reproducción (incrementa con cada nueva selección).
  playSignal: number;
  // Indica si la canción debe reproducirse inmediatamente al cargar.
  autoPlay: boolean;
  onNext?: () => void;
  onPrev?: () => void;
  onRandom?: () => void;
}

/**
 * Componente MusicPlayer
 * 
 * Gestiona el elemento <audio> de HTML5 y toda la lógica de reproducción,
 * incluyendo el manejo de carátulas en base64 y la comunicación con la terminal de Rust.
 */
export const MusicPlayer: React.FC<Props> = ({ currentSong, playSignal, autoPlay, onNext, onPrev, onRandom }) => {
  // Referencia al elemento de audio nativo.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  
  // --- Estados Internos del Reproductor ---
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [volume, setVolume] = useState(80);
  const [coverBase64, setCoverBase64] = useState<string | null>(null);
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Función de utilidad para loguear eventos en la terminal de Tauri.
  const logToTerminal = (msg: string) => {
    invoke('log_terminal', { message: msg }).catch(_err => { /* console.error("Logger failed:", _err) */ });
  };

  /**
   * useEffect: Manejo del Cambio de Canción.
   * Se dispara cuando cambia currentSong, playSignal o autoPlay.
   */
  useEffect(() => {
    // Si no hay canción, detenemos y limpiamos el reproductor.
    if (!currentSong) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
      setIsPlaying(false);
      setProgress(0);
      setCoverBase64(null);
      setLoadedPath(null);
      return;
    }

    const triggerPlay = () => {
      if (audioRef.current && (autoPlay || playSignal > 0)) {
        audioRef.current.play()
          .catch(e => logToTerminal(`ERROR: Playback automático falló: ${e.message || e}`));
      }
    };

    /**
     * Si la ruta del archivo es distinta a la cargada actualmente:
     * 1. Pedimos a Rust la carátula embebida (ID3) en formato base64.
     * 2. Pedimos a Rust los datos binarios del audio convertidos a Data URL para evitar problemas de CORS/protocolo.
     */
    if (loadedPath !== currentSong.path) {
      logToTerminal(`Cambiando a canción: ${currentSong.title}`);
      
      // Obtener carátula
      invoke<string | null>('get_song_cover', { path: currentSong.path }).then(res => {
        setCoverBase64(res);
      }).catch(() => {
        setCoverBase64(null);
      });

      // Obtener datos de audio
      invoke<string>('get_audio_data', { path: currentSong.path })
        .then(dataUrl => {
          if (audioRef.current) {
            audioRef.current.src = dataUrl;
            audioRef.current.load();
            triggerPlay();
          }
          setLoadedPath(currentSong.path);
        })
        .catch(err => {
          logToTerminal(`FALLO AL CARGAR AUDIO: ${err}`);
        });
    } else {
      // Si es la misma canción pero se forzó una reproducción (playSignal).
      triggerPlay();
    }
  }, [currentSong, playSignal, autoPlay]);

  /**
   * Actualización del volumen nativo cuando cambia el estado local.
   */
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume / 100;
    }
  }, [volume]);

  // --- Controladores de Interfaz ---

  const togglePlayPause = () => {
    if (!audioRef.current || !currentSong) return;
    if (audioRef.current.paused) {
      audioRef.current.play().catch(e => logToTerminal(`ERROR: Fallo manual: ${e}`));
    } else {
      audioRef.current.pause();
    }
  };

  /**
   * Manejo de errores críticos del elemento <audio>.
   */
  const handleAudioError = (e: React.SyntheticEvent<HTMLAudioElement, Event>) => {
    const target = e.target as HTMLAudioElement;
    const error = target.error;
    let errorType = "DESCONOCIDO";
    if (error) {
      switch (error.code) {
        case 1: errorType = "ABORTADO"; break;
        case 2: errorType = "RED"; break;
        case 3: errorType = "DECODIFICACIÓN"; break;
        case 4: errorType = "FUENTE NO COMPATIBLE"; break;
      }
    }
    logToTerminal(`ERROR AUDIO CRÍTICO [${errorType}]: ${error?.message}`);
  };

  /**
   * Actualización de la barra de progreso mientras avanza la canción.
   */
  const handleTimeUpdate = () => {
    if (audioRef.current && audioRef.current.duration && !isDragging) {
      const currentProgress = (audioRef.current.currentTime / audioRef.current.duration) * 100;
      setProgress(currentProgress);
    }
  };

  /**
   * Cambiar posición de reproducción manualmente mediante el slider.
   */
  const handleProgressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newProgress = Number(e.target.value);
    setProgress(newProgress);
    if (audioRef.current && audioRef.current.duration) {
      audioRef.current.currentTime = (newProgress / 100) * audioRef.current.duration;
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setVolume(Number(e.target.value));
  };

  /**
   * Evento de finalización de pista.
   * Decide si repetir, pasar a la siguiente o aleatorio.
   */
  const handleEnded = () => {
    if (isDragging) return;
    if (!isRepeat) {
      if (isShuffle && onRandom) {
        onRandom();
      } else if (onNext) {
        onNext();
      } else {
        setIsPlaying(false);
        setProgress(0);
      }
    }
  };

  const handleNextClick = () => {
    if (isShuffle && onRandom) {
      onRandom();
    } else if (onNext) {
      onNext();
    }
  };

  /**
   * Soporte para teclas de acceso rápido (Espacio, Flechas).
   */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!audioRef.current || !currentSong) return;
    if (e.key === 'ArrowRight') {
      audioRef.current.currentTime += 5;
    } else if (e.key === 'ArrowLeft') {
      audioRef.current.currentTime -= 5;
    } else if (e.key === ' ') {
      togglePlayPause();
    }
  };

  return (
    <div className="music-player-view">
      {/* Elemento de Audio Oculto */}
      <audio 
        ref={audioRef} 
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={handleAudioError}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        loop={isRepeat}
      />

      {/* Visualización de la Carátula */}
      <div className="album-art-container">
        {coverBase64 ? (
          <img src={coverBase64} alt="Album Art" className="album-art-img" />
        ) : (
          <div className="album-art-placeholder">
            <span>🎵</span>
          </div>
        )}
      </div>

      {/* Información del Track Actual */}
      <div className="song-info-display">
        <h2 className="song-title">{currentSong?.title || "Sin selección"}</h2>
        <p className="song-artist-album">
          {currentSong ? `${currentSong.artist} - ${currentSong.album}` : "Selecciona una canción de la lista"}
        </p>
      </div>

      {/* Controles de Progreso y Transporte */}
      <div className="playback-section">
        <input 
          type="range" 
          className="music-progress-slider" 
          min="0" 
          max="100" 
          value={progress}
          onChange={handleProgressChange}
          onMouseDown={() => setIsDragging(true)}
          onMouseUp={() => setIsDragging(false)}
          onKeyDown={handleKeyDown}
          disabled={!currentSong}
        />
        
        <div className="transport-controls">
          <button 
            className={`icon-btn shuffle-btn ${isShuffle ? 'active-state' : ''}`}
            onClick={() => setIsShuffle(!isShuffle)}
          >🔀</button>
          <button 
            className={`icon-btn repeat-btn ${isRepeat ? 'active-state' : ''}`}
            onClick={() => setIsRepeat(!isRepeat)}
          >🔁</button>
          <button className="icon-btn prev-btn" onClick={onPrev}>⏮</button>
          <button className="icon-btn play-pause-btn main-action" onClick={togglePlayPause}>
            {isPlaying ? '⏸' : '▶'}
          </button>
          <button className="icon-btn next-btn" onClick={handleNextClick}>⏭</button>
        </div>
      </div>

      {/* Slider de Volumen */}
      <div className="volume-control-container">
        <span className="volume-icon">🔊</span>
        <input 
          type="range" 
          className="volume-slider" 
          min="0" 
          max="100" 
          value={volume}
          onChange={handleVolumeChange}
        />
      </div>
    </div>
  );
};
