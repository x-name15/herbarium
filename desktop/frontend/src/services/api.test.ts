import { describe, expect, it, vi } from "vitest";
import {
  HerbariumApiError,
  fetchHealth,
  getStateExportUrl,
  setApiBaseUrl,
} from "./api";

describe("desktop api client", () => {
  it("builds state export URL with configured base URL", () => {
    setApiBaseUrl("http://127.0.0.1:4321/");
    expect(getStateExportUrl()).toBe("http://127.0.0.1:4321/api/v1/state/export");
    setApiBaseUrl("");
  });

  it("throws HerbariumApiError on non-2xx JSON error responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ error: { code: "page_not_found", message: "not found" } }),
      })
    );

    await expect(fetchHealth()).rejects.toBeInstanceOf(HerbariumApiError);
    vi.unstubAllGlobals();
  });
});
