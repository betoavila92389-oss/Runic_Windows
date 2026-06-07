import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import './Music.css';
import { MusicPlayer } from './MusicPlayer';
import { MusicLibrary } from './MusicLibrary';

export interface Song {
  title: string;
  artist: string;
  album: string;
  path: string;
}

/**
 * Componente principal de la pestaña "Mi música".
 * Gestiona el estado global de la biblioteca y la canción seleccionada.
 */
export const Music: React.FC = () => {
  const [songs, setSongs] = useState<Song[]>([]);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'artist' | 'album'>('name');
  
  const [playSignal, setPlaySignal] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  // Escaneo inicial
  useEffect(() => {
    handleUpdateLibrary();
  }, []);

  const handleUpdateLibrary = async () => {
    try {
      const scannedSongs = await invoke<Song[]>('scan_music_library');
      setSongs(scannedSongs);
      if (scannedSongs.length > 0 && !currentSong) {
        setCurrentSong(scannedSongs[0]);
      }
    } catch (error) {
      console.error("Error escaneando biblioteca:", error);
    }
  };

  const normalizeText = (text: string) => {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  };

  const normalizedQuery = normalizeText(searchQuery);

  let filteredSongs = songs.filter(s => 
    normalizeText(s.title).includes(normalizedQuery) || 
    normalizeText(s.artist).includes(normalizedQuery)
  );

  // Sorting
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

  let matchedArtist: string | null = null;
  if (normalizedQuery.trim().length > 0) {
    const artistMatch = filteredSongs.find(s => normalizeText(s.artist).includes(normalizedQuery));
    if (artistMatch) {
      matchedArtist = artistMatch.artist;
    }
  }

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

