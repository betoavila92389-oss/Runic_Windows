import React, { useState, useRef, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Song } from './Music';

interface Props {
  currentSong: Song | null;
  playSignal: number;
  autoPlay: boolean;
  onNext?: () => void;
  onPrev?: () => void;
  onRandom?: () => void;
}

/**
 * Columna Izquierda: Reproductor.
 */
export const MusicPlayer: React.FC<Props> = ({ currentSong, playSignal, autoPlay, onNext, onPrev, onRandom }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [volume, setVolume] = useState(80);
  const [coverBase64, setCoverBase64] = useState<string | null>(null);
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const logToTerminal = (msg: string) => {
    invoke('log_terminal', { message: msg }).catch(err => console.error("Logger failed:", err));
  };

  useEffect(() => {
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

    if (loadedPath !== currentSong.path) {
      logToTerminal(`Cambiando a canción: ${currentSong.title}`);
      
      invoke<string | null>('get_song_cover', { path: currentSong.path }).then(res => {
        setCoverBase64(res);
      }).catch(() => {
        setCoverBase64(null);
      });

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
      triggerPlay();
    }
  }, [currentSong, playSignal, autoPlay]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume / 100;
    }
  }, [volume]);

  const togglePlayPause = () => {
    if (!audioRef.current || !currentSong) return;
    if (audioRef.current.paused) {
      audioRef.current.play()
        .catch(e => logToTerminal(`ERROR: Fallo al reproducir manualmente: ${e.message || e}`));
    } else {
      audioRef.current.pause();
    }
  };

  const handleAudioError = (e: React.SyntheticEvent<HTMLAudioElement, Event>) => {
    const target = e.target as HTMLAudioElement;
    const error = target.error;
    let errorType = "DESCONOCIDO";
    if (error) {
      switch (error.code) {
        case 1: errorType = "ABORTADO (MEDIA_ERR_ABORTED)"; break;
        case 2: errorType = "RED (MEDIA_ERR_NETWORK)"; break;
        case 3: errorType = "DECODIFICACIÓN (MEDIA_ERR_DECODE)"; break;
        case 4: errorType = "FUENTE NO COMPATIBLE (MEDIA_ERR_SRC_NOT_SUPPORTED)"; break;
      }
    }
    const msg = `ERROR AUDIO CRÍTICO [${errorType}]: ${error?.message || "Sin mensaje"}`;
    logToTerminal(msg);
  };

  const handleTimeUpdate = () => {
    if (audioRef.current && audioRef.current.duration && !isDragging) {
      const currentProgress = (audioRef.current.currentTime / audioRef.current.duration) * 100;
      setProgress(currentProgress);
    }
  };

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

  const handleEnded = () => {
    if (isDragging) return; // Ignorar si el usuario está arrastrando la barra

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!audioRef.current || !currentSong) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (audioRef.current.duration) {
        audioRef.current.currentTime = Math.min(audioRef.current.duration, audioRef.current.currentTime + 5);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (audioRef.current.duration) {
        audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 5);
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      togglePlayPause();
    }
  };

  return (
    <div className="music-player-view">
      <audio 
        ref={audioRef} 
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={handleAudioError}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        loop={isRepeat}
      />
      {/* Carátula */}
      <div className="album-art-container">
        {coverBase64 ? (
          <img src={coverBase64} alt="Album Art" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div className="album-art-placeholder">
            <span>🎵</span>
          </div>
        )}
      </div>

      {/* Información de la canción */}
      <div className="song-info-display">
        <h2 className="song-title">{currentSong?.title || "Sin selección"}</h2>
        <p className="song-artist-album">
          {currentSong ? `${currentSong.artist} - ${currentSong.album}` : "Selecciona una canción de la lista"}
        </p>
      </div>

      {/* Controles de Reproducción */}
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
          onTouchStart={() => setIsDragging(true)}
          onTouchEnd={() => setIsDragging(false)}
          onKeyDown={handleKeyDown}
          disabled={!currentSong}
        />
        
        <div className="transport-controls">
          <button 
            className={`icon-btn shuffle-btn ${isShuffle ? 'active-state' : ''}`}
            title="Shuffle" 
            onClick={() => setIsShuffle(!isShuffle)}
          >🔀</button>
          <button 
            className={`icon-btn repeat-btn ${isRepeat ? 'active-state' : ''}`}
            title="Repeat" 
            onClick={() => setIsRepeat(!isRepeat)}
          >🔁</button>
          <button className="icon-btn prev-btn" title="Anterior" onClick={onPrev}>⏮</button>
          <button className="icon-btn play-pause-btn main-action" title="Play/Pause" onClick={togglePlayPause}>
            {isPlaying ? '⏸' : '▶'}
          </button>
          <button className="icon-btn next-btn" title="Siguiente" onClick={handleNextClick}>⏭</button>
        </div>
      </div>

      {/* Control de Volumen */}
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
