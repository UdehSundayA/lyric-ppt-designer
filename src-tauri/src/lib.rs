use std::fs;
use std::path::PathBuf;

#[tauri::command]
fn save_binary_file(path: String, bytes: Vec<u8>) -> Result<String, String> {
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("Unable to create destination folder: {err}"))?;
        }
    }
    fs::write(&target, &bytes).map_err(|err| format!("Failed to write file: {err}"))?;
    Ok(path)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![save_binary_file])
        .run(tauri::generate_context!())
        .expect("error while running Lyric PPT Designer");
}
