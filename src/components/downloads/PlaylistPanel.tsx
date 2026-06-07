import React from 'react';
import { YtMetadata } from './Downloads';

interface Props {
  entries: YtMetadata[];
  onDownloadAll: () => void;
  isDownloading: boolean;
}

export const PlaylistPanel: React.FC<Props> = ({ entries, onDownloadAll, isDownloading }) => {
  return (
    <div className="playlist-panel">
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
      <div className="playlist-items">
        {entries.map((entry, index) => {
          const author = entry.uploader || entry.artist || 'Desconocido';
          const primaryAuthor = author.split(',')[0].trim();
          
          // Fallback para miniaturas de YouTube si no vienen en la metadata flat
          let thumbnailUrl = entry.thumbnail;
          
          if (!thumbnailUrl && entry.thumbnails && entry.thumbnails.length > 0) {
            thumbnailUrl = entry.thumbnails[0].url;
          }
          
          if (!thumbnailUrl && entry.id) {
            thumbnailUrl = `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`;
          }
          
          return (
            <div key={entry.id || index} className="playlist-item">
              <div className="playlist-item-index">{index + 1}</div>
              
              <div className="playlist-item-thumb-wrapper">
                {thumbnailUrl ? (
                  <img src={thumbnailUrl} alt={entry.title} className="playlist-item-thumb" />
                ) : (
                  <div className="playlist-item-thumb-fallback">🎵</div>
                )}
              </div>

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
