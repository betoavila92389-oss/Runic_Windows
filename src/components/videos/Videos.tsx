import React, { useState, useEffect, useMemo, useCallback } from 'react';
import './Videos.css';
import { VideoPlayer } from './VideoPlayer';
import { VideoLibrary } from './VideoLibrary';
import { invoke } from '@tauri-apps/api/core';

export interface VideoFile {
  title: string;
  path: string;
  thumbnail?: string;
  created_at: number;
}

/**
 * Pestaña "Mis Videos".
 * Gestiona el estado global de la biblioteca de videos y reproducción.
 */
export const Videos: React.FC = () => {
  const [playlist, setPlaylist] = useState<VideoFile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'date'>('name');
  const [currentVideo, setCurrentVideo] = useState<VideoFile | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoop, setIsLoop] = useState(false);
  const [isPanelVisible, setIsPanelVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Cargar videos al montar (cuando se enfoca la pestaña)
  const refreshLibrary = useCallback(async () => {
    try {
      invoke('log_terminal', { message: '[FRONTEND]: Solicitando escaneo de biblioteca de videos...' });
      const videos = await invoke<VideoFile[]>('scan_video_library');
      invoke('log_terminal', { message: `[FRONTEND]: Recibidos ${videos.length} videos.` });
      setPlaylist(videos);
    } catch (error) {
      invoke('log_terminal', { message: `[FRONTEND ERROR]: Error cargando biblioteca de videos: ${error}` });
      console.error('Error cargando biblioteca de videos:', error);
    }
  }, []);

  useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary]);

  // Filtrar y ordenar la lista
  const filteredPlaylist = useMemo(() => {
    let result = [...playlist].filter((v) =>
      v.title.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (sortBy === 'name') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'date') {
      result.sort((a, b) => b.created_at - a.created_at);
    }

    return result;
  }, [playlist, searchQuery, sortBy]);

  // Manejo de reproducción
  const handleSelectVideo = (video: VideoFile) => {
    invoke('log_terminal', { message: `[FRONTEND]: Iniciando reproducción de: ${video.title}` });
    setCurrentVideo(video);
    setIsPlaying(true);
  };

  const handleNext = () => {
    if (!currentVideo) return;
    const currentIndex = filteredPlaylist.findIndex((v) => v.path === currentVideo.path);
    if (currentIndex < filteredPlaylist.length - 1) {
      handleSelectVideo(filteredPlaylist[currentIndex + 1]);
    }
  };

  const handlePrev = () => {
    if (!currentVideo) return;
    const currentIndex = filteredPlaylist.findIndex((v) => v.path === currentVideo.path);
    if (currentIndex > 0) {
      handleSelectVideo(filteredPlaylist[currentIndex - 1]);
    } else {
      // Si es el primero, reiniciar desde el principio
      const videoElement = document.querySelector('video');
      if (videoElement) {
        videoElement.currentTime = 0;
        setIsPlaying(true);
      }
    }
  };

  // Atajos de teclado (Barra espaciadora)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Solo si no estamos escribiendo en un input
      if (e.code === 'Space' && e.target instanceof HTMLBodyElement) {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className={`videos-tab-container ${!isPanelVisible ? 'panel-hidden' : ''} ${isFullscreen ? 'fullscreen-mode' : ''}`}>
      <div className="video-player-section">
        <VideoPlayer 
          currentVideo={currentVideo}
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          isLoop={isLoop}
          setIsLoop={setIsLoop}
          onNext={handleNext}
          onPrev={handlePrev}
          isPanelVisible={isPanelVisible}
          setIsPanelVisible={setIsPanelVisible}
          isFullscreen={isFullscreen}
          setIsFullscreen={setIsFullscreen}
        />
      </div>
      {isPanelVisible && (
        <div className="video-library-section">
          <VideoLibrary 
            playlist={filteredPlaylist}
            onVideoSelect={handleSelectVideo}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            sortBy={sortBy}
            setSortBy={setSortBy}
            currentVideoPath={currentVideo?.path}
            onRefresh={refreshLibrary}
          />
        </div>
      )}
    </div>
  );
};
