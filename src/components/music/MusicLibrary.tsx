import React, { useRef, useEffect } from 'react';
import { Song } from './Music';

/**
 * Interface Props
 * Propiedades para gestionar la visualización de la biblioteca musical.
 */
interface Props {
  // Lista de canciones filtradas y ordenadas para mostrar.
  songs: Song[];
  // Canción que se está reproduciendo actualmente.
  currentSong: Song | null;
  // Callback al seleccionar una canción (un clic).
  onSongSelect: (song: Song) => void;
  // Callback para iniciar reproducción inmediata (doble clic).
  onSongDoubleClick?: (song: Song) => void;
  // Función para re-escanear archivos locales.
  onUpdate: () => void;
  // Callback al escribir en la barra de búsqueda.
  onSearch: (query: string) => void;
  // Texto opcional que indica si hay un artista específico que coincide con la búsqueda.
  matchedArtist?: string | null;
  // Criterio de ordenamiento actual.
  sortBy?: 'name' | 'artist' | 'album';
  onSortChange?: (sort: 'name' | 'artist' | 'album') => void;
}

/**
 * Componente MusicLibrary
 * 
 * Este componente muestra la lista de canciones disponibles localmente.
 * Incluye funcionalidades de búsqueda, ordenamiento por diferentes criterios 
 * y desplazamiento automático a la canción activa.
 */
export const MusicLibrary: React.FC<Props> = ({ songs, currentSong, onSongSelect, onSongDoubleClick, onUpdate, onSearch, matchedArtist, sortBy = 'name', onSortChange }) => {
  // Referencia para mantener el scroll sincronizado con la canción seleccionada.
  const activeItemRef = useRef<HTMLDivElement>(null);

  /**
   * useEffect: Auto-scroll.
   * Cada vez que cambia la canción actual, nos aseguramos de que sea visible en la lista.
   */
  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [currentSong]);

  /**
   * renderSongs: Lógica de renderizado dinámico.
   * Si el ordenamiento es por artista, agrupa las canciones bajo cabeceras de artista.
   * De lo contrario, muestra una lista plana.
   */
  const renderSongs = () => {
    if (songs.length === 0) {
      return <div className="empty-list-msg">No se encontraron canciones. Haz clic en Actualizar.</div>;
    }

    if (sortBy === 'artist') {
      const elements: React.ReactNode[] = [];
      let currentArtistName = "";

      songs.forEach((song, index) => {
        // Agregamos una cabecera de grupo si el artista cambia.
        if (song.artist !== currentArtistName) {
          currentArtistName = song.artist;
          elements.push(
            <div key={`artist-header-${currentArtistName}-${index}`} className="group-header">
              {currentArtistName}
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

    // Renderizado estándar por nombre o álbum.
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
      {/* Sección de Búsqueda y Filtros */}
      <div className="library-header-actions">
        <div className="search-input-wrapper">
          <input 
            type="text" 
            className="music-search-input" 
            placeholder="Buscar por canción o artista..."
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
          <div className="matched-artist-label">
            Artista coincidente: <strong>{matchedArtist}</strong>
          </div>
        )}
      </div>

      {/* Barra de Herramientas: Ordenamiento y Actualización */}
      <div className="library-toolbar">
        <div className="toolbar-left">
          <span>Ordenar por</span>
          <select 
            className="music-sort-select"
            value={sortBy}
            onChange={(e) => onSortChange && onSortChange(e.target.value as any)}
          >
            <option value="name">Título</option>
            <option value="artist">Artista</option>
            <option value="album">Álbum</option>
          </select>
        </div>
        <button className="btn-update-library" onClick={onUpdate}>
          🔄 Actualizar
        </button>
      </div>

      {/* Contenedor de la Lista Scrolleable */}
      <div className="song-list-wrapper">
        <div className="list-header">Biblioteca Descargada</div>
        <div className="song-items-container">
          {renderSongs()}
        </div>
      </div>
    </div>
  );
};
