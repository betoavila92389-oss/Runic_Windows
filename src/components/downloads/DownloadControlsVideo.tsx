import React, { useState, useEffect, useMemo } from 'react';
import { YtMetadata, LocalCheckResult } from './Downloads';

interface Props {
  metadata: YtMetadata | null;
  localCheck: LocalCheckResult | null;
  onQualityChange: (quality: string) => void;
  onDownload: (quality: string, ext: string, formatId: string) => void;
  disabled: boolean;
}

/**
 * Controles específicos para la descarga de video.
 * Extrae calidades disponibles del JSON de yt-dlp y fuerza la descarga en formato mp4.
 */
export const DownloadControlsVideo: React.FC<Props> = ({ 
  metadata, 
  localCheck, 
  onQualityChange, 
  onDownload, 
  disabled 
}) => {
  const [selectedQuality, setSelectedQuality] = useState('1080p');

  // Filtrar y deducir calidades de video del array de formatos
  const videoFormats = useMemo(() => {
    if (!metadata || !metadata.formats) return [];

    return metadata.formats
      // Queremos formatos que tengan video (vcodec distinto de 'none') y una altura definida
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
      // Filtrar repetidos por resolución
      .reduce((acc, curr) => {
        const existingIndex = acc.findIndex((item: any) => item.label === curr.label);
        if (existingIndex === -1) {
          return [...acc, curr];
        } else {
          const existing = acc[existingIndex];
          // Priorizar el de mayor tamaño si la calidad es la misma
          if (curr.size > existing.size) {
             acc[existingIndex] = curr;
          }
          return acc;
        }
      }, [] as any[])
      .sort((a: any, b: any) => {
        return b.height - a.height; // Orden descendente por altura real
      });
  }, [metadata?.formats]);

  useEffect(() => {
    if (videoFormats.length > 0) {
      const defaultFormat = videoFormats.find((f: any) => f.label.includes('1080')) || videoFormats[0];
      setSelectedQuality(defaultFormat.label);
      onQualityChange(defaultFormat.label);
    }
  }, [videoFormats]);

  const handleQualitySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const qualityLabel = e.target.value;
    setSelectedQuality(qualityLabel);
    onQualityChange(qualityLabel);
  };

  const currentFormatInfo = videoFormats.find((f: any) => f.label === selectedQuality);
  const isAlreadyDownloaded = localCheck?.exists;
  
  // El panel se desactiva si está explícitamente deshabilitado o si se detecta que es puramente música (0 formatos de video tras buscar)
  const isPanelDisabled = disabled || (metadata !== null && videoFormats.length === 0);

  return (
    <div className={`control-box ${isPanelDisabled ? 'disabled-panel' : ''}`}>
      <h3 className="control-title video-title">Configuración Video</h3>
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

      {isAlreadyDownloaded && !isPanelDisabled && (
        <div className="local-warning" style={{ color: '#ffcc00', fontSize: '0.8rem', marginBottom: '10px' }}>
          El video ya existe en esta calidad. Selecciona otra si deseas descargar nuevamente.
        </div>
      )}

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

