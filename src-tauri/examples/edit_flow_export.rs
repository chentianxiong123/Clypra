//! Headless bridge for tests/e2e/bcut-edit.spec.ts. No desktop window required.
use tauri::ipc::Channel;
use tauri_app_lib::commands::native_export::{
    finalize_native_timeline_export, start_native_timeline_export, NativeTimelineExportPlan,
};

#[tokio::main]
async fn main() -> Result<(), String> {
    let plan: NativeTimelineExportPlan =
        serde_json::from_reader(std::io::stdin()).map_err(|err| err.to_string())?;
    if std::path::Path::new(&plan.output_path).exists() {
        return Err("Refusing to overwrite an existing export".into());
    }
    let session = start_native_timeline_export(plan, Channel::new(|_| Ok(()))).await?;
    let result = finalize_native_timeline_export(session).await?;
    println!("Exported {} frames", result.total_frames);
    Ok(())
}
