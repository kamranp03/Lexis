// Lexis desktop shell.
//
// 1. Starts the bundled backend (Python, PyInstaller build) on a free local port.
// 2. Opens the app window and tells the page where the backend is, plus a random
//    token the backend requires on every call (so other programs can't use it).
// 3. Stops the backend when the app exits. If the app crashes, the backend sees its
//    stdin pipe close and exits by itself.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::error::Error;
use std::fs::File;
use std::net::TcpListener;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use tauri::{App, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

struct Backend(Mutex<Option<Child>>);

fn free_port() -> std::io::Result<u16> {
    Ok(TcpListener::bind("127.0.0.1:0")?.local_addr()?.port())
}

fn start_backend(app: &App, port: u16, token: &str) -> Result<Child, Box<dyn Error>> {
    let exe = if cfg!(windows) { "lexis-backend.exe" } else { "lexis-backend" };
    let path = app.path().resource_dir()?.join("backend").join(exe);

    // Same folder the backend uses by default: %APPDATA%\Lexis, ~/Library/Application Support/Lexis
    let data_dir = app.path().data_dir()?.join("Lexis");
    std::fs::create_dir_all(&data_dir)?;
    let log = File::create(data_dir.join("backend.log"))?;

    let mut cmd = Command::new(path);
    cmd.arg("--port")
        .arg(port.to_string())
        .env("APP_MODE", "desktop")
        .env("DATA_DIR", &data_dir)
        .env("DESKTOP_TOKEN", token)
        // Page origin of the app window: Windows / macOS + Linux
        .env("CORS_ORIGINS", "http://tauri.localhost,https://tauri.localhost,tauri://localhost")
        .stdin(Stdio::piped())
        .stdout(log.try_clone()?)
        .stderr(log);

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    Ok(cmd.spawn()?)
}

fn main() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let port = free_port()?;
            let token = uuid::Uuid::new_v4().simple().to_string();
            let child = start_backend(app, port, &token)?;
            app.manage(Backend(Mutex::new(Some(child))));

            let init = format!(
                "window.__LEXIS__ = {{ apiUrl: 'http://127.0.0.1:{port}', token: '{token}' }};"
            );
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Lexis")
                .inner_size(1280.0, 820.0)
                .min_inner_size(960.0, 640.0)
                .initialization_script(&init)
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to start Lexis");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(backend) = handle.try_state::<Backend>() {
                if let Some(mut child) = backend.0.lock().unwrap().take() {
                    let _ = child.kill();
                }
            }
        }
    });
}
