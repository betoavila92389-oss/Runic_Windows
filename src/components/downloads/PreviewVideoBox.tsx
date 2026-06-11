import React from 'react';
import { YtMetadata } from './Downloads';

/**
 * Interface Props
 * Define los datos necesarios para mostrar la vista previa del video.
 */
interface Props {
  // Metadatos obtenidos de yt-dlp. Puede ser null si aún no se ha buscado nada.
  metadata: YtMetadata | null;
  // Contexto de la descarga actual: video individual, música o lista de reproducción.
  scenario: 'video' | 'music' | 'playlist' | null;
}

/**
 * Componente PreviewVideoBox
 * 
 * Este componente es responsable de mostrar la información visual del video procesado.
 * Incluye la miniatura (thumbnail), el título, el artista y el nombre del álbum/lista.
 */
export const PreviewVideoBox: React.FC<Props> = ({ metadata, scenario }) => {
  
  /**
   * Estado inicial: Sin metadatos.
   * Si no hay información disponible, se muestra un marcador de posición (placeholder) 
   * invitando al usuario a realizar una búsqueda.
   */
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

  /**
   * Procesamiento de información del artista.
   * Se intenta obtener el nombre del artista, el cargador del video o se asigna un valor por defecto.
   * Se divide por comas para obtener solo el artista principal en caso de colaboraciones.
   */
  const rawArtist = metadata.artist || metadata.uploader || 'Artista desconocido';
  const primaryArtist = rawArtist.split(',')[0].trim();

  return (
    <div className="preview-container active-preview">
      {/*
       * Miniatura del video.
       * Se carga directamente desde la URL proporcionada por los metadatos de YouTube.
       */}
      {metadata.thumbnail && (
        <img src={metadata.thumbnail} alt="Thumbnail" className="preview-thumbnail" />
      )}
      
      {/*
       * Información textual del video.
       */}
      <div className="preview-info">
        {/* Título principal del contenido */}
        <h2 className="preview-title">{metadata.title}</h2>
        
        {/* Nombre del artista o canal */}
        <p className="preview-artist">{primaryArtist}</p>
        
        {/*
         * Información del álbum o tipo de contenido.
         * Si es una lista de reproducción, lo indica explícitamente.
         * De lo contrario, muestra el nombre del álbum o un valor genérico.
         */}
        <p className="preview-album">
          {scenario === 'playlist' ? 'Lista de Reproducción' : (metadata.album || 'Single/Video')}
        </p>
      </div>
    </div>
  );
};
