import React from 'react';
import { YtMetadata } from './Downloads';

interface Props {
  metadata: YtMetadata | null;
  scenario: 'video' | 'music' | 'playlist' | null;
}

/**
 * Componente que muestra la miniatura del video una vez procesado el link.
 */
export const PreviewVideoBox: React.FC<Props> = ({ metadata, scenario }) => {
  if (!metadata) {
    return (
      <div className="preview-container">
        <div className="preview-placeholder">
          <p>Vista previa del video</p>
          <span style={{ fontSize: '0.8rem', opacity: 0.5 }}>
            Introduce una URL y presiona Buscar
          </span>
        </div>
      </div>
    );
  }

  const rawArtist = metadata.artist || metadata.uploader || 'Artista desconocido';
  const primaryArtist = rawArtist.split(',')[0].trim();

  return (
    <div className="preview-container active-preview">
      {metadata.thumbnail && (
        <img src={metadata.thumbnail} alt="Thumbnail" className="preview-thumbnail" />
      )}
      <div className="preview-info">
        <h2 className="preview-title">{metadata.title}</h2>
        <p className="preview-artist">{primaryArtist}</p>
        <p className="preview-album">
          {scenario === 'playlist' ? 'Lista de Reproducción' : (metadata.album || 'Single/Video')}
        </p>
      </div>
    </div>
  );
};
