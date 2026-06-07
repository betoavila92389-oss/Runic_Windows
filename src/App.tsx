import { useState } from "react";
import "./App.css";
import { Downloads } from "./components/downloads/Downloads";
import { Videos } from "./components/videos/Videos";
import { Music } from "./components/music/Music";
import { Streaming } from "./components/streaming/Streaming";

// Tipos para las pestañas disponibles
type Tab = "Descargas" | "Mis Videos" | "Mi música" | "Streaming";

/**
 * Componente principal de la aplicación.
 * Gestiona el estado de la pestaña activa y la estructura global.
 */
function App() {
  const [activeTab, setActiveTab] = useState<Tab>("Descargas");

  return (
    <div className="app-container">
      {/* Barra superior con navegación */}
      <header className="app-header">
        <nav className="tabs-container">
          {(["Descargas", "Mis Videos", "Mi música", "Streaming"] as Tab[]).map((tab) => (
            <div
              key={tab}
              className={`tab-item ${activeTab === tab ? "active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </div>
          ))}
        </nav>
      </header>

      {/* Área de contenido dinámica */}
      <main className="main-content">
        {activeTab === "Descargas" && <Downloads />}
        {activeTab === "Mis Videos" && <Videos />}
        
        {/* Siempre montado para que la música no se detenga */}
        <div style={{ display: activeTab === "Mi música" ? "contents" : "none" }}>
          <Music />
        </div>

        {activeTab === "Streaming" && <Streaming />}
      </main>
    </div>
  );
}

export default App;
