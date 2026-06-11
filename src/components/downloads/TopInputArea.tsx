import React from 'react';

/**
 * Interface Props
 * Define las propiedades que recibe el componente TopInputArea.
 */
interface Props {
  // La URL actual ingresada por el usuario.
  url: string;
  // Función callback que se ejecuta cuando el texto del input cambia.
  onUrlChange: (url: string) => void;
  // Función callback que se ejecuta al iniciar una búsqueda.
  onSearch: (url: string) => void;
  // Estado opcional para deshabilitar los controles (por ejemplo, durante una búsqueda activa).
  disabled?: boolean;
}

/**
 * Componente TopInputArea
 * 
 * Este componente proporciona la interfaz de búsqueda principal en la parte superior.
 * Permite al usuario pegar enlaces de YouTube y disparar el proceso de obtención de metadatos.
 */
export const TopInputArea: React.FC<Props> = ({ url, onUrlChange, onSearch, disabled }) => {
  
  /**
   * handleSearch
   * Lógica interna para ejecutar la búsqueda. Valida que la URL no esté vacía
   * y que el componente no esté en estado deshabilitado.
   */
  const handleSearch = () => {
    if (url.trim() && !disabled) {
      onSearch(url.trim());
    }
  };

  /**
   * handleKeyDown
   * Permite al usuario iniciar la búsqueda presionando la tecla "Enter" 
   * mientras el foco está en el campo de texto.
   */
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  return (
    <div className="top-input-area">
      <div className="search-input-wrapper">
        {/*
         * Campo de entrada de texto (Input).
         * Muestra la URL actual y actualiza el estado del padre mediante 'onUrlChange'.
         */}
        <input 
          type="text" 
          className="search-input" 
          placeholder="Pega el link de YouTube aquí..."
          value={url}
          onChange={(e) => onUrlChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
        />
        
        {/*
         * Botón de limpieza rápida.
         * Aparece solo cuando hay texto en el input y no está deshabilitado.
         */}
        {url && !disabled && (
          <button 
            className="clear-input-btn" 
            onClick={() => onUrlChange('')}
            title="Limpiar"
          >
            ✕
          </button>
        )}
      </div>
      
      {/*
       * Botón principal de búsqueda.
       * Dispara la función 'handleSearch'.
       */}
      <button className="btn btn-search" onClick={handleSearch} disabled={disabled}>Buscar</button>
    </div>
  );
};
