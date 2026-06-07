import React from 'react';

interface Props {
  progress?: number;
  isDownloading: boolean;
  statusText?: string;
  onCancel?: () => void;
}

/**
 * Barra de progreso con etiqueta de estado.
 * Aparece y desaparece según el estado de descarga.
 */
export const GlobalProgressBar: React.FC<Props> = ({ 
  progress = 0, 
  isDownloading, 
  statusText = "Preparando descarga...",
  onCancel
}) => {
  // Si no se está descargando, no renderizamos el contenedor para ahorrar espacio
  if (!isDownloading) return null;

  return (
    <div className="global-progress-wrapper">
      <div className="progress-status-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>{statusText}</span>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <span>{typeof progress === 'number' ? progress.toFixed(1) : progress}%</span>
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
      <div className="progress-container">
        <div 
          className="progress-bar" 
          style={{ width: `${progress}%` }}
        ></div>
      </div>
    </div>
  );
};

