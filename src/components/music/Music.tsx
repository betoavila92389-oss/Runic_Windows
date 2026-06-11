/**
 * Music.tsx
 * 
 * Componente principal de la pestaña de Música.
 * Orquesta la biblioteca musical local y el reproductor de audio.
 * Gestiona el filtrado, ordenamiento y navegación entre canciones.
 */

import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import './Music.css';
import { MusicPlayer } from './MusicPlayer';
import { MusicLibrary } from './MusicLibrary';

/**
 * Interface Song
 * Representa la estructura de metadatos de una canción local.
 */
export interface Song {
  title: string;
  artist: string;
  album: string;
  path: string; // Ruta absoluta en el sistema de archivos.
}

export const Music: React.FC = () => {
  // --- Estados de la Biblioteca ---
  const [songs, setSongs] = useState<Song[]>([]);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'artist' | 'album'>('name');
  
  // --- Señales de Control de Reproducción ---
  // playSignal se incrementa para forzar al reproductor a iniciar una canción.
  const [playSignal, setPlaySignal] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  /**
   * Escaneo inicial al montar el componente.
   */
  useEffect(() => {
    handleUpdateLibrary();
  }, []);

  /**
   * handleUpdateLibrary: Llama a Rust para escanear la carpeta de descargas 
   * y extraer los metadatos ID3 de los archivos .mp3 encontrados.
   */
  const handleUpdateLibrary = async () => {
    try {
      const scannedSongs = await invoke<Song[]>('scan_music_library');
      setSongs(scannedSongs);
    } catch (error) {
      // console.error("Error escaneando biblioteca:", error);
    }
  };

  /**
   * normalizaText: Elimina tildes y convierte a minúsculas para búsquedas más precisas.
   */
  const normalizeText = (text: string) => {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  };

  const normalizedQuery = normalizeText(searchQuery);

  /**
   * Filtrado de canciones basado en la búsqueda.
   */
  let filteredSongs = songs.filter(s => 
    normalizeText(s.title).includes(normalizedQuery) || 
    normalizeText(s.artist).includes(normalizedQuery)
  );

  /**
   * Ordenamiento dinámico de la lista filtrada.
   */
  filteredSongs.sort((a, b) => {
    let valA = '';
    let valB = '';
    if (sortBy === 'name') {
      valA = a.title.toLowerCase();
      valB = b.title.toLowerCase();
    } else if (sortBy === 'artist') {
      valA = a.artist.toLowerCase();
      valB = b.artist.toLowerCase();
    } else if (sortBy === 'album') {
      valA = a.album.toLowerCase();
      valB = b.album.toLowerCase();
    }
    return valA.localeCompare(valB);
  });

  // Auto-selecciona la primera canción de la lista renderizada si no hay ninguna seleccionada
  useEffect(() => {
    if (filteredSongs.length > 0 && !currentSong) {
      setCurrentSong(filteredSongs[0]);
    }
  }, [filteredSongs, currentSong]);

  // Identificación de artista coincidente para mostrar en la UI de búsqueda.
  let matchedArtist: string | null = null;
  if (normalizedQuery.trim().length > 0) {
    const artistMatch = filteredSongs.find(s => normalizeText(s.artist).includes(normalizedQuery));
    if (artistMatch) {
      matchedArtist = artistMatch.artist;
    }
  }

  // --- Manejadores de Navegación ---

  const handleNext = () => {
    if (!currentSong || filteredSongs.length === 0) return;
    const idx = filteredSongs.findIndex(s => s.path === currentSong.path);
    const nextIdx = (idx + 1) % filteredSongs.length;
    setCurrentSong(filteredSongs[nextIdx]);
    setAutoPlay(true);
    setPlaySignal(p => p + 1);
  };

  const handlePrev = () => {
    if (!currentSong || filteredSongs.length === 0) return;
    const idx = filteredSongs.findIndex(s => s.path === currentSong.path);
    const prevIdx = (idx - 1 + filteredSongs.length) % filteredSongs.length;
    setCurrentSong(filteredSongs[prevIdx]);
    setAutoPlay(true);
    setPlaySignal(p => p + 1);
  };

  const handleRandom = () => {
    if (filteredSongs.length === 0) return;
    const randomIdx = Math.floor(Math.random() * filteredSongs.length);
    setCurrentSong(filteredSongs[randomIdx]);
    setAutoPlay(true);
    setPlaySignal(p => p + 1);
  };

  const handleSongSelect = (song: Song) => {
    setCurrentSong(song);
    setAutoPlay(false);
  };

  const handleSongDoubleClick = (song: Song) => {
    setCurrentSong(song);
    setAutoPlay(true);
    setPlaySignal(p => p + 1);
  };

  return (
    <div className="music-tab-container">
      {/* Columna Izquierda: El reproductor con carátula y controles */}
      <div className="music-left-col">
        <MusicPlayer 
          currentSong={currentSong} 
          playSignal={playSignal}
          autoPlay={autoPlay}
          onNext={handleNext} 
          onPrev={handlePrev}
          onRandom={handleRandom}
        />
      </div>
      {/* Columna Derecha: Lista de canciones, búsqueda y ordenamiento */}
      <div className="music-right-col">
        <MusicLibrary 
          songs={filteredSongs} 
          currentSong={currentSong}
          onSongSelect={handleSongSelect}
          onSongDoubleClick={handleSongDoubleClick}
          onUpdate={handleUpdateLibrary}
          onSearch={setSearchQuery}
          matchedArtist={matchedArtist}
          sortBy={sortBy}
          onSortChange={setSortBy}
        />
      </div>
    </div>
  );
};
