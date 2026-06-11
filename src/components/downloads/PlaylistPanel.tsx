import React from 'react';
import { YtMetadata } from './Downloads';

/**
 * Interface Props
 * Define las propiedades para el panel lateral de listas de reproducción.
 */
interface Props {
  // Lista de metadatos de las canciones contenidas en la playlist.
  entries: YtMetadata[];
  // Función para iniciar la descarga de todas las pistas en lote.
  onDownloadAll: () => void;
  // Estado que indica si hay una descarga en curso.
  isDownloading: boolean;
}

/**
 * Componente PlaylistPanel
 * 
 * Este componente se muestra cuando el usuario introduce una URL de lista de reproducción.
 * Permite previsualizar todas las pistas de la lista y descargarlas todas con un clic.
 */
export const PlaylistPanel: React.FC<Props> = ({ entries, onDownloadAll, isDownloading }) => {
  return (
    <div className="playlist-panel">
      {/*
       * Cabecera del Panel.
       * Muestra el conteo de pistas y el botón de descarga masiva.
       */}
      <div className="playlist-header">
        <h3>Lista de Reproducción ({entries.length} pistas)</h3>
        <button 
          className="btn btn-download-playlist" 
          onClick={onDownloadAll}
          disabled={isDownloading || entries.length === 0}
        >
          {isDownloading ? 'Descargando...' : 'Descargar Todo (Lote)'}
        </button>
      </div>

      {/*
       * Lista de pistas (Scrollable).
       */}
      <div className="playlist-items">
        {entries.map((entry, index) => {
          // Determinamos el autor principal (uploader o artista).
          const author = entry.uploader || entry.artist || 'Desconocido';
          const primaryAuthor = author.split(',')[0].trim();
          
          /**
           * Lógica de Miniaturas:
           * Se intenta obtener la miniatura desde los metadatos.
           * Si falla, se construye una URL de miniatura estándar de YouTube basada en el ID del video.
           */
          let thumbnailUrl = entry.thumbnail;
          
          if (!thumbnailUrl && entry.thumbnails && entry.thumbnails.length > 0) {
            thumbnailUrl = entry.thumbnails[0].url;
          }
          
          if (!thumbnailUrl && entry.id) {
            thumbnailUrl = `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`;
          }
          
          return (
            <div key={entry.id || index} className="playlist-item">
              {/* Índice de la canción en la lista */}
              <div className="playlist-item-index">{index + 1}</div>
              
              {/* Contenedor de la miniatura con fallback visual */}
              <div className="playlist-item-thumb-wrapper">
                {thumbnailUrl ? (
                  <img src={thumbnailUrl} alt={entry.title} className="playlist-item-thumb" />
                ) : (
                  <div className="playlist-item-thumb-fallback">🎵</div>
                )}
              </div>

              {/* Información textual de la pista */}
              <div className="playlist-item-info">
                <div className="playlist-item-title">{entry.title || 'Pista desconocida'}</div>
                <div className="playlist-item-artist">{primaryAuthor}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
