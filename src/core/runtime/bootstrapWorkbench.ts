import { isTauriRuntime, resetNativeRuntime } from "@/lib/platform/tauri";

/** A WebView reload does not restart the Rust process or its child windows. */
export async function bootstrapWorkbench(mount: () => void): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await resetNativeRuntime();
    } catch (error) {
      // Keep the launch screen available even if native recovery is unavailable.
      console.error("[Workbench] Native preview startup reset failed", error);
    }
  }
  mount();
}
