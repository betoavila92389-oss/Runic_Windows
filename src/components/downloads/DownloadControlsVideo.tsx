import React, { useState, useEffect, useMemo } from 'react';
import { YtMetadata, LocalCheckResult } from './Downloads';

/**
 * Interface Props
 * Define las propiedades para el control de descargas de video.
 */
interface Props {
  // Metadatos del video cargado.
  metadata: YtMetadata | null;
  // Resultado de la verificación de archivos locales (si ya existe el archivo).
  localCheck: LocalCheckResult | null;
  // Callback para notificar cambios en la calidad seleccionada.
  onQualityChange: (quality: string) => void;
  // Callback principal para iniciar la descarga.
  onDownload: (quality: string, ext: string, formatId: string) => void;
  // Estado general de deshabilitación.
  disabled: boolean;
}

/**
 * Componente DownloadControlsVideo
 * 
 * Gestiona la selección de calidad y el inicio de la descarga para archivos de video (.mp4).
 * Extrae y procesa de forma inteligente las opciones de calidad disponibles en el JSON de metadatos.
 */
export const DownloadControlsVideo: React.FC<Props> = ({ 
  metadata, 
  localCheck, 
  onQualityChange, 
  onDownload, 
  disabled 
}) => {
  // Estado local para la calidad seleccionada en el menú desplegable.
  const [selectedQuality, setSelectedQuality] = useState('1080p');

  /**
   * videoFormats (useMemo)
   * 
   * Este hook procesa la lista cruda de formatos devuelta por yt-dlp para extraer solo
   * aquellos que son aptos para video, eliminando duplicados y ordenándolos.
   */
  const videoFormats = useMemo(() => {
    if (!metadata || !metadata.formats) return [];

    return metadata.formats
      /**
       * Filtrado inicial:
       * - vcodec != 'none': Asegura que el formato contenga flujo de video.
       * - height > 0: Asegura que tenga una resolución vertical válida.
       */
      .filter(f => f.vcodec && f.vcodec !== 'none' && f.height && f.height > 0)
      .map(f => {
        const resLabel = `${f.height}p`;
        return {
          id: f.format_id,
          ext: f.ext,
          label: resLabel,
          size: f.filesize || f.filesize_approx || 0,
          height: f.height || 0
        };
      })
      /**
       * Reducción de duplicados:
       * Si hay múltiples formatos con la misma etiqueta (ej. "1080p"), 
       * nos quedamos con el que tenga mayor tamaño de archivo (probablemente mejor bitrate).
       */
      .reduce((acc, curr) => {
        const existingIndex = acc.findIndex((item: any) => item.label === curr.label);
        if (existingIndex === -1) {
          return [...acc, curr];
        } else {
          const existing = acc[existingIndex];
          if (curr.size > existing.size) {
             acc[existingIndex] = curr;
          }
          return acc;
        }
      }, [] as any[])
      /**
       * Ordenamiento:
       * De mayor a menor resolución (ej. 4K -> 1080p -> 720p).
       */
      .sort((a: any, b: any) => {
        return b.height - a.height;
      });
  }, [metadata?.formats]);

  /**
   * useEffect para calidad por defecto.
   * Intenta seleccionar 1080p al cargar nuevos metadatos, o la mayor calidad disponible.
   */
  useEffect(() => {
    if (videoFormats.length > 0) {
      const defaultFormat = videoFormats.find((f: any) => f.label.includes('1080')) || videoFormats[0];
      setSelectedQuality(defaultFormat.label);
      onQualityChange(defaultFormat.label);
    }
  }, [videoFormats]);

  /**
   * Manejador de cambio en el selector de calidad.
   */
  const handleQualitySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const qualityLabel = e.target.value;
    setSelectedQuality(qualityLabel);
    onQualityChange(qualityLabel);
  };

  // Información del formato que el usuario ha seleccionado actualmente.
  const currentFormatInfo = videoFormats.find((f: any) => f.label === selectedQuality);
  
  // Verifica si el archivo ya fue descargado previamente en la calidad seleccionada.
  const isAlreadyDownloaded = localCheck?.exists;
  
  /**
   * Lógica de deshabilitación del panel:
   * Se deshabilita si la app está ocupada o si el contenido buscado no tiene pistas de video (es puramente audio).
   */
  const isPanelDisabled = disabled || (metadata !== null && videoFormats.length === 0);

  return (
    <div className={`control-box ${isPanelDisabled ? 'disabled-panel' : ''}`}>
      <h3 className="control-title video-title">Configuración Video</h3>
      
      {/* Selector de calidad. */}
      <div className="selectors">
        <select 
          onChange={handleQualitySelect} 
          value={selectedQuality}
          disabled={isPanelDisabled}
        >
          {videoFormats.length > 0 ? (
            videoFormats.map((f: any) => (
              <option key={f.label} value={f.label}>
                {f.label}
              </option>
            ))
          ) : (
            <option>{metadata ? 'Solo Audio' : 'Esperando enlace...'}</option>
          )}
        </select>
      </div>

      {/*
       * Advertencia de archivo local.
       * Se muestra si el sistema detecta que el video ya existe en el almacenamiento.
       */}
      {isAlreadyDownloaded && !isPanelDisabled && (
        <div className="local-warning" style={{ color: '#ffcc00', fontSize: '0.8rem', marginBottom: '10px' }}>
          El video ya existe en esta calidad. Selecciona otra si deseas descargar nuevamente.
        </div>
      )}

      {/*
       * Botón de descarga.
       * Se bloquea si el panel está deshabilitado o si el archivo ya existe.
       */ }
      <button 
        className="btn btn-download-video"
        disabled={isPanelDisabled || isAlreadyDownloaded}
        onClick={() => currentFormatInfo && onDownload(currentFormatInfo.label, 'mp4', currentFormatInfo.id)}
      >
        {isAlreadyDownloaded ? 'Ya Descargado' : 'Descargar Video'}
      </button>
    </div>
  );
};
