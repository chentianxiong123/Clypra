import { beforeEach, describe, expect, it, vi } from "vitest";
import { isTauriRuntime, resetNativeRuntime } from "@/lib/platform/tauri";
import { bootstrapWorkbench } from "../bootstrapWorkbench";

vi.mock("@/lib/platform/tauri", () => ({
  isTauriRuntime: vi.fn(() => true),
  resetNativeRuntime: vi.fn(async () => undefined),
}));

describe("workbench WebView startup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isTauriRuntime).mockReturnValue(true);
    vi.mocked(resetNativeRuntime).mockResolvedValue(undefined);
  });

  it("waits for native cleanup before mounting any new preview owner", async () => {
    let finish!: () => void;
    vi.mocked(resetNativeRuntime).mockImplementationOnce(() => new Promise<void>((resolve) => {
      finish = resolve;
    }));
    const mount = vi.fn();
    const startup = bootstrapWorkbench(mount);
    expect(resetNativeRuntime).toHaveBeenCalledTimes(1);
    expect(mount).not.toHaveBeenCalled();
    finish();
    await startup;
    expect(mount).toHaveBeenCalledTimes(1);
  });

  it("does not invoke desktop cleanup in a browser", async () => {
    vi.mocked(isTauriRuntime).mockReturnValue(false);
    const mount = vi.fn();
    await bootstrapWorkbench(mount);
    expect(resetNativeRuntime).not.toHaveBeenCalled();
    expect(mount).toHaveBeenCalledTimes(1);
  });

  it("reports cleanup failures and still mounts the launch screen", async () => {
    const error = new Error("native reset unavailable");
    vi.mocked(resetNativeRuntime).mockRejectedValueOnce(error);
    const report = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const mount = vi.fn();
      await bootstrapWorkbench(mount);
      expect(report).toHaveBeenCalledWith("[Workbench] Native preview startup reset failed", error);
      expect(mount).toHaveBeenCalledTimes(1);
    } finally {
      report.mockRestore();
    }
  });
});
