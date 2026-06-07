import React, { useRef, useEffect } from 'react';
import { VideoFile } from './Videos';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';

interface VideoLibraryProps {
  playlist: VideoFile[];
  onVideoSelect: (video: VideoFile) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  sortBy: 'name' | 'date';
  setSortBy: (sort: 'name' | 'date') => void;
  currentVideoPath?: string;
  onRefresh: () => void;
}

/**
 * Componente de la Biblioteca de Videos.
 * Replicando la estructura de MusicLibrary para consistencia y scroll funcional.
 */
export const VideoLibrary: React.FC<VideoLibraryProps> = ({
  playlist,
  onVideoSelect,
  searchQuery,
  setSearchQuery,
  sortBy,
  setSortBy,
  currentVideoPath,
  onRefresh
}) => {
  const activeItemRef = useRef<HTMLDivElement>(null);

  // Scroll automático al video activo
  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [currentVideoPath]);

  const handleVideoClick = (video: VideoFile) => {
    invoke('log_terminal', { message: `[FRONTEND PROCEDURE]: 1. Usuario selecciona video: ${video.title}` });
    invoke('log_terminal', { message: `[FRONTEND PROCEDURE]: 2. Ruta original: ${video.path}` });
    invoke('log_terminal', { message: `[FRONTEND PROCEDURE]: 3. Miniatura: ${video.thumbnail || 'Ninguna'}` });
    onVideoSelect(video);
  };

  return (
    <div className="music-library-view"> {/* Usamos las mismas clases de música para consistencia */}
      {/* Búsqueda superior */}
      <div className="library-header-actions">
        <div className="search-input-wrapper">
          <input 
            type="text" 
            placeholder="Buscar videos..." 
            className="music-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button 
              className="clear-search-btn" 
              onClick={() => {
                invoke('log_terminal', { message: '[FRONTEND]: Limpiando búsqueda de videos' });
                setSearchQuery('');
              }}
              title="Limpiar búsqueda"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Barra de Herramientas */}
      <div className="library-toolbar">
        <div className="toolbar-left">
          <span>Ordenar por</span>
          <select 
            className="music-sort-select" 
            value={sortBy} 
            onChange={(e) => {
              const val = e.target.value as 'name' | 'date';
              invoke('log_terminal', { message: `[FRONTEND]: Cambiando orden de videos a: ${val}` });
              setSortBy(val);
            }}
          >
            <option value="name">Nombre</option>
            <option value="date">Fecha</option>
          </select>
        </div>
        <button className="btn-update-library" onClick={onRefresh}>
          🔄 Actualizar
        </button>
      </div>

      {/* Lista de videos */}
      <div className="song-list-wrapper">
        <div className="list-header">Mi Biblioteca de Videos</div>
        <div className="song-items-container">
          {playlist.length === 0 ? (
            <div className="empty-list-msg">No se encontraron videos.</div>
          ) : (
            playlist.map((video) => (
              <div 
                key={video.path} 
                ref={currentVideoPath === video.path ? activeItemRef : null}
                className={`video-item ${currentVideoPath === video.path ? 'active' : ''}`}
                onClick={() => handleVideoClick(video)}
              >
                <div className="video-item-thumbnail">
                  {video.thumbnail ? (
                    <img src={convertFileSrc(video.thumbnail)} alt={video.title} className="video-thumb-img" />
                  ) : (
                    <div className="video-placeholder-thumb">▶</div>
                  )}
                </div>
                <div className="video-item-info">
                  <span className="video-item-title" title={video.title}>
                    {video.title}
                  </span>
                  <span className="video-item-meta">
                    {new Date(video.created_at * 1000).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
