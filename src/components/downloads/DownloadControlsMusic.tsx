import React from 'react';
import { LocalCheckResult } from './Downloads';

/**
 * Interface Props
 * Define las propiedades necesarias para el control de descargas de música.
 */
interface Props {
  // Resultado de la comprobación local para saber si la pista ya existe.
  localCheck: LocalCheckResult | null;
  // Función callback para iniciar el proceso de descarga de audio.
  onDownload: () => void;
  // Estado para deshabilitar el panel (ej. si la app está ocupada).
  disabled: boolean;
}

/**
 * Componente DownloadControlsMusic
 * 
 * Este componente ofrece una interfaz simplificada para descargar únicamente el audio 
 * de un video o una pista de música. A diferencia del video, no ofrece selección 
 * de calidad manual, ya que busca siempre la mejor calidad de audio disponible.
 */
export const DownloadControlsMusic: React.FC<Props> = ({ 
  localCheck, 
  onDownload, 
  disabled 
}) => {
  // Variable booleana que indica si la canción ya se encuentra en la biblioteca local.
  const isAlreadyDownloaded = localCheck?.exists;

  return (
    <div className={`control-box music-control-box ${disabled ? 'disabled-panel' : ''}`}>
      <h3 className="control-title music-title">Configuración Música</h3>
      
      {/*
       * Información de calidad.
       * Se informa al usuario que se descargará en la calidad máxima posible.
       */}
      <div className="music-info-text">
        Calidad: Máxima (Audio Best)
      </div>

      {/*
       * Aviso de duplicado.
       * Se muestra si el sistema detecta que el archivo ya existe localmente.
       */}
      {isAlreadyDownloaded && !disabled && (
        <div className="local-warning" style={{ color: '#ffcc00', fontSize: '0.8rem', marginBottom: '10px' }}>
          La canción ya existe en tu biblioteca.
        </div>
      )}

      {/*
       * Botón de descarga de música.
       * Se bloquea si la descarga global está deshabilitada o si el archivo ya existe.
       */}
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
