import React from 'react';
import { LocalCheckResult } from './Downloads';

interface Props {
  localCheck: LocalCheckResult | null;
  onDownload: () => void;
  disabled: boolean;
}

/**
 * Controles simplificados para la descarga de música.
 * Valida si la pista ya existe.
 */
export const DownloadControlsMusic: React.FC<Props> = ({ 
  localCheck, 
  onDownload, 
  disabled 
}) => {
  const isAlreadyDownloaded = localCheck?.exists;

  return (
    <div className={`control-box music-control-box ${disabled ? 'disabled-panel' : ''}`}>
      <h3 className="control-title music-title">Configuración Música</h3>
      <div className="music-info-text">
        Calidad: Máxima (Audio Best)
      </div>

      {isAlreadyDownloaded && !disabled && (
        <div className="local-warning" style={{ color: '#ffcc00', fontSize: '0.8rem', marginBottom: '10px' }}>
          La canción ya existe en tu biblioteca.
        </div>
      )}

      <button 
        className="btn btn-download-music"
        disabled={disabled || isAlreadyDownloaded}
        onClick={onDownload}
      >
        {isAlreadyDownloaded ? 'Ya Descargado' : 'Descargar Música'}
      </button>
    </div>
  );
};
