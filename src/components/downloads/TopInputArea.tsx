import React from 'react';

interface Props {
  url: string;
  onUrlChange: (url: string) => void;
  onSearch: (url: string) => void;
  disabled?: boolean;
}

/**
 * Componente para el área de búsqueda superior.
 */
export const TopInputArea: React.FC<Props> = ({ url, onUrlChange, onSearch, disabled }) => {
  const handleSearch = () => {
    if (url.trim() && !disabled) {
      onSearch(url.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  return (
    <div className="top-input-area">
      <div className="search-input-wrapper">
        <input 
          type="text" 
          className="search-input" 
          placeholder="Pega el link de YouTube aquí..."
          value={url}
          onChange={(e) => onUrlChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
        />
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
      <button className="btn btn-search" onClick={handleSearch} disabled={disabled}>Buscar</button>
    </div>
  );
};


