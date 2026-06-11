/**
 * main.tsx
 * 
 * Punto de entrada principal de la aplicación en el lado del frontend (React).
 * Este archivo se encarga de inicializar React y montar el componente raíz App
 * en el DOM de la página HTML.
 */

import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

/**
 * ReactDOM.createRoot:
 * Crea la raíz del árbol de React utilizando el elemento con ID 'root' definido en index.html.
 * 
 * Se utiliza el operador de aserción 'as HTMLElement' para asegurar a TypeScript que
 * el elemento 'root' existe en el documento.
 */
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  /**
   * React.StrictMode:
   * Es una herramienta para destacar problemas potenciales en la aplicación.
   * No renderiza ninguna interfaz de usuario visible, pero activa comprobaciones y
   * advertencias adicionales para sus descendientes durante el desarrollo.
   */
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
