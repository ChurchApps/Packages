import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiHelper } from "@churchapps/helpers";
import { NotificationService } from "../NotificationService";

describe("requests cancelled by leaving the page", () => {
  afterEach(() => {
    window.dispatchEvent(new Event("pageshow"));
    vi.restoreAllMocks();
  });

  it("logs a failed count load while the page is open, but not one cancelled by leaving it", async () => {
    vi.spyOn(ApiHelper, "get").mockRejectedValue(new TypeError("Failed to fetch"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    window.dispatchEvent(new Event("pagehide"));
    await NotificationService.getInstance().loadNotificationCounts();
    expect(logged).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("pageshow"));
    await NotificationService.getInstance().loadNotificationCounts();
    expect(logged).toHaveBeenCalledWith("❌ Failed to load notification counts:", expect.any(TypeError));
  });
});
