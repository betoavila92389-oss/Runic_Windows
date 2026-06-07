import React, { useEffect, useRef } from 'react';
import { Webview } from '@tauri-apps/api/webview';
import { getCurrentWindow, LogicalPosition, LogicalSize } from '@tauri-apps/api/window';

/**
 * Componente de la pestaña de Streaming.
 * Utiliza un Webview nativo de Tauri para cargar YouTube Music.
 */
export const Streaming: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const webviewRef = useRef<any>(null);

  useEffect(() => {
    let active = true;

    const initWebview = async () => {
      console.log("Streaming: Iniciando Webview...");
      const appWindow = getCurrentWindow();
      
      // Esperar a que el layout se asiente
      await new Promise(resolve => setTimeout(resolve, 300));

      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      console.log("Streaming: Rect del contenedor:", rect);

      try {
        // En Tauri 2, intentamos cerrar cualquier instancia previa con este label
        try {
          // @ts-ignore
          const oldWebview = await Webview.getByLabel('youtube-music-stream');
          if (oldWebview) {
            console.log("Streaming: Cerrando instancia previa");
            await oldWebview.close();
          }
        } catch (e) {}

        console.log("Streaming: Creando nueva instancia...");
        
        // Usamos la API de la ventana actual para crear el webview hijo
        // @ts-ignore - createWebview es el método correcto en Tauri 2 para adjuntar a la ventana
        const webview = await appWindow.createWebview('youtube-music-stream', {
          url: 'https://music.youtube.com/',
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
        });

        if (!active) {
          await webview.close();
          return;
        }

        webviewRef.current = webview;
        console.log("Streaming: Webview creado y adjuntado");
        
      } catch (e) {
        console.error("Streaming: Error al inicializar:", e);
      }
    };

    initWebview();

    return () => {
      active = false;
      if (webviewRef.current) {
        console.log("Streaming: Desmontando y cerrando webview");
        webviewRef.current.close();
        webviewRef.current = null;
      }
    };
  }, []);

  // Sincronizar tamaño en resize
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current && webviewRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        webviewRef.current.setSize(new LogicalSize(rect.width, rect.height));
        webviewRef.current.setPosition(new LogicalPosition(rect.x, rect.y));
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div 
      ref={containerRef} 
      className="streaming-tab-wrapper" 
      style={{ width: '100%', height: '100%', background: '#000', position: 'relative' }}
    >
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100%', 
        color: '#888',
        fontSize: '1.1rem'
      }}>
        Cargando YouTube Music...
      </div>
    </div>
  );
};
