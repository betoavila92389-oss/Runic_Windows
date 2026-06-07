import React, { useRef, useEffect } from 'react';
import { Song } from './Music';

interface Props {
  songs: Song[];
  currentSong: Song | null;
  onSongSelect: (song: Song) => void;
  onSongDoubleClick?: (song: Song) => void;
  onUpdate: () => void;
  onSearch: (query: string) => void;
  matchedArtist?: string | null;
  sortBy?: 'name' | 'artist' | 'album';
  onSortChange?: (sort: 'name' | 'artist' | 'album') => void;
}

/**
 * Columna Derecha: Biblioteca y Lista.
 */
export const MusicLibrary: React.FC<Props> = ({ songs, currentSong, onSongSelect, onSongDoubleClick, onUpdate, onSearch, matchedArtist, sortBy = 'name', onSortChange }) => {
  const activeItemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [currentSong]);

  const renderSongs = () => {
    if (songs.length === 0) {
      return <div className="empty-list-msg">No se encontraron canciones. Haz clic en Actualizar.</div>;
    }

    if (sortBy === 'artist') {
      const elements: React.ReactNode[] = [];
      let currentArtist = "";

      songs.forEach((song, index) => {
        if (song.artist !== currentArtist) {
          currentArtist = song.artist;
          elements.push(
            <div key={`artist-header-${currentArtist}-${index}`} className="group-header">
              {currentArtist}
            </div>
          );
        }
        elements.push(
          <div 
            key={`song-${index}`} 
            ref={currentSong?.path === song.path ? activeItemRef : null}
            className={`song-list-item ${currentSong?.path === song.path ? 'active' : ''}`}
            onClick={() => onSongSelect(song)}
            onDoubleClick={() => onSongDoubleClick && onSongDoubleClick(song)}
          >
            {song.title}
          </div>
        );
      });
      return elements;
    }

    // Default render for name or album (or we could group by album too, but we keep it simple as requested)
    return songs.map((song, index) => (
      <div 
        key={index} 
        ref={currentSong?.path === song.path ? activeItemRef : null}
        className={`song-list-item ${currentSong?.path === song.path ? 'active' : ''}`}
        onClick={() => onSongSelect(song)}
        onDoubleClick={() => onSongDoubleClick && onSongDoubleClick(song)}
      >
        {song.title}
      </div>
    ));
  };

  return (
    <div className="music-library-view">
      {/* Búsqueda */}
      <div className="library-header-actions">
        <div className="search-input-wrapper">
          <input 
            type="text" 
            className="music-search-input" 
            placeholder="Buscar por canción o artista..."
            value={songs.length === 0 && !currentSong ? '' : undefined} // This is just a fallback, ideally we need state for the input
            onChange={(e) => onSearch(e.target.value)}
          />
          <button 
            className="clear-search-btn" 
            title="Limpiar búsqueda"
            onClick={() => {
              const input = document.querySelector('.music-search-input') as HTMLInputElement;
              if (input) {
                input.value = '';
                onSearch('');
              }
            }}
          >
            ✕
          </button>
        </div>
        {matchedArtist && (
          <div style={{ color: '#888', fontSize: '0.9rem', marginTop: '5px' }}>
            Artista coincidente: <strong style={{ color: 'white' }}>{matchedArtist}</strong>
          </div>
        )}
      </div>

      {/* Barra de Herramientas */}
      <div className="library-toolbar">
        <div className="toolbar-left">
          <span>Ordenar y Agrupar</span>
          <select 
            className="music-sort-select"
            value={sortBy}
            onChange={(e) => onSortChange && onSortChange(e.target.value as any)}
          >
            <option value="name">Nombre</option>
            <option value="artist">Artista</option>
            <option value="album">Álbum</option>
          </select>
        </div>
        <button className="btn-update-library" onClick={onUpdate}>
          🔄 Actualizar
        </button>
      </div>

      {/* Lista de Canciones */}
      <div className="song-list-wrapper">
        <div className="list-header">Biblioteca de Música Descargada</div>
        <div className="song-items-container">
          {renderSongs()}
        </div>
      </div>
    </div>
  );
};
