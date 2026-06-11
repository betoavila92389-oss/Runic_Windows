import React from 'react';

/**
 * Interface Props
 * Estructura de datos para controlar la barra de progreso global.
 */
interface Props {
  // Valor numérico del progreso (0 a 100).
  progress?: number;
  // Indica si hay un proceso de descarga activo.
  isDownloading: boolean;
  // Texto informativo sobre el estado actual (ej. "Descargando audio...").
  statusText?: string;
  // Función opcional para cancelar el proceso en curso.
  onCancel?: () => void;
}

/**
 * Componente GlobalProgressBar
 * 
 * Una barra de progreso persistente que se muestra en la parte inferior de la interfaz.
 * Recibe actualizaciones en tiempo real desde el backend a través de eventos.
 */
export const GlobalProgressBar: React.FC<Props> = ({ 
  progress = 0, 
  isDownloading, 
  statusText = "Preparando descarga...",
  onCancel
}) => {
  
  /**
   * Renderizado condicional.
   * Si no hay ninguna descarga activa, el componente no se dibuja en el DOM.
   */
  if (!isDownloading) return null;

  return (
    <div className="global-progress-wrapper">
      {/*
       * Etiquetas de estado.
       * Muestran la descripción del proceso actual y el porcentaje numérico.
       */}
      <div className="progress-status-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>{statusText}</span>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <span>{typeof progress === 'number' ? progress.toFixed(1) : progress}%</span>
          
          {/*
           * Botón de cancelación.
           * Permite al usuario interrumpir el proceso de yt-dlp de forma segura.
           */}
          {onCancel && (
            <button 
              onClick={onCancel} 
              style={{ padding: '2px 8px', background: '#e74c3c', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
            >
              Cancelar
            </button>
          )}
        </div>
      </div>

      {/*
       * Contenedor visual de la barra.
       */}
      <div className="progress-container">
        <div 
          className="progress-bar" 
          // El ancho de la barra interna se ajusta proporcionalmente al progreso.
          style={{ width: `${progress}%` }}
        ></div>
      </div>
    </div>
  );
};
