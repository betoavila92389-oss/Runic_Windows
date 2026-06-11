/**
 * App.tsx
 * 
 * Este es el componente principal de la aplicación Runic Stream.
 * Actúa como el orquestador global, gestionando la navegación entre las secciones
 * principales (Descargas y Mi Música) y manteniendo el estado de la interfaz de usuario.
 */

import { useState, useEffect } from "react";
import "./App.css";
import { Downloads } from "./components/downloads/Downloads";
import { Music } from "./components/music/Music";

/**
 * Definición de tipos para las pestañas de navegación.
 * "Descargas": Sección para buscar y descargar contenido desde URLs.
 * "Mi música": Sección para gestionar y reproducir la biblioteca local.
 */
type Tab = "Descargas" | "Mi música";

/**
 * Componente funcional App.
 * 
 * Implementa la estructura base de la aplicación Tauri.
 */
function App() {
  // Estado para controlar qué pestaña está seleccionada actualmente.
  // Por defecto, la aplicación inicia en la sección de "Descargas".
  const [activeTab, setActiveTab] = useState<Tab>("Descargas");

  /**
   * Hook useEffect para el registro de eventos de redimensionamiento.
   * 
   * Este efecto se encarga de monitorear el tamaño de la ventana y registrarlo
   * tanto en la consola del navegador como en la terminal del proceso de Rust (Tauri).
   * Es útil para depurar el comportamiento responsivo en diferentes plataformas.
   */
  useEffect(() => {
    const handleResize = () => {
      // Obtenemos las dimensiones actuales de la ventana.
      const size = `${window.innerWidth}x${window.innerHeight}px`;
      // console.log(`[DEV WINDOW SIZE]: ${size}`);
      
      /**
       * Invocamos un comando de Rust ('log_terminal') para imprimir el tamaño
       * de la ventana directamente en la terminal donde se ejecuta Tauri.
       * Utilizamos importación dinámica para cargar las APIs de Tauri solo cuando sea necesario.
       */
      import("@tauri-apps/api/core").then(({ invoke }) => {
        invoke('log_terminal', { message: `WINDOW RESIZE: ${size}` }).catch(() => {});
      });
    };

    // Escuchamos el evento 'resize' del objeto window.
    window.addEventListener("resize", handleResize);
    // Realizamos un registro inicial al montar el componente.
    handleResize();

    // Limpiamos el event listener cuando el componente se desmonte para evitar fugas de memoria.
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div className="app-container">
      {/*
       * Cabecera de la aplicación (Header).
       * Contiene la barra de navegación principal con pestañas estilizadas.
       */}
      <header className="app-header">
        <nav className="tabs-container">
          {/* Mapeamos las pestañas disponibles para generar los elementos de navegación dinámicamente */}
          {(["Descargas", "Mi música"] as Tab[]).map((tab) => (
            <div
              key={tab}
              // Aplicamos una clase 'active' si la pestaña coincide con el estado actual
              className={`tab-item ${activeTab === tab ? "active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </div>
          ))}
        </nav>
      </header>

      {/*
       * Área de contenido principal (Main).
       * Aquí se renderizan los componentes correspondientes a cada sección.
       */}
      <main className="main-content">
        {/* Renderizado condicional para la pestaña de Descargas */}
        {activeTab === "Descargas" && <Downloads />}
        
        {/*
         * Manejo especial para la pestaña de Música.
         * Utilizamos la propiedad CSS 'display' en lugar de un renderizado condicional (&&).
         * Esto garantiza que el componente Music permanezca montado en el DOM, permitiendo
         * que la reproducción de audio continúe incluso si el usuario cambia a la pestaña de Descargas.
         */}
        <div style={{ display: activeTab === "Mi música" ? "contents" : "none" }}>
          <Music />
        </div>
      </main>
    </div>
  );
}

export default App;
