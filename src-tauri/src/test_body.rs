/**
 * test_body.rs
 * 
 * Archivo de utilidad para pruebas de tipos. 
 * En este caso, simplemente verifica la visibilidad del tipo Body en el plugin HTTP de Tauri.
 */

use tauri::http::Body;

fn main() {
    // Variable no utilizada, solo para comprobar compilación de tipos.
    let _b: Body;
}
