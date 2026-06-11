// Deshabilita la consola de Windows en compilaciones de lanzamiento (Release).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/**
 * main.rs
 * 
 * Punto de entrada del ejecutable binario de la aplicación.
 * Este archivo simplemente delega la ejecución a la función 'run' de la biblioteca.
 */

fn main() {
    // Inicia el proceso de Tauri configurado en lib.rs
    runic_stream_app_lib::run()
}
