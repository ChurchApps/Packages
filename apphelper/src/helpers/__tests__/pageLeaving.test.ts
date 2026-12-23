import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiHelper } from "@churchapps/helpers";
import { Locale } from "../Locale";
import { NotificationService } from "../NotificationService";
import { SocketHelper } from "../SocketHelper";
import { SubscriptionManager } from "../SubscriptionManager";

const requests: { name: string; message: string; send: () => unknown }[] = [
  { name: "count load", message: "❌ Failed to load notification counts:", send: () => NotificationService.getInstance().loadNotificationCounts() },
  { name: "alerts join", message: "SocketHelper.createAlertConnection failed:", send: () => SocketHelper.createAlertConnection() },
  {
    name: "room join",
    message: "SubscriptionManager.postConnection(room1) failed:",
    send: () => { SubscriptionManager.reset(); return SubscriptionManager.joinRoom("room1", "church1"); }
  },
  { name: "translation load", message: "Failed to load translations from /locales/en.json:", send: () => Locale.init(["/locales/{{lng}}.json"]) }
];

describe("requests cancelled by leaving the page", () => {
  beforeEach(() => {
    const cancelled = new TypeError("Failed to fetch");
    vi.spyOn(ApiHelper, "get").mockRejectedValue(cancelled);
    vi.spyOn(ApiHelper, "postAnonymous").mockRejectedValue(cancelled);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(cancelled));
    SocketHelper.setPersonChurch({ personId: "person1", churchId: "church1" });
    SocketHelper.socketId = "socket1";
  });

  afterEach(() => {
    window.dispatchEvent(new Event("pageshow"));
    SubscriptionManager.reset();
    SocketHelper.socketId = null;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(requests)("logs a failed $name while the page is open, but not one cancelled by leaving it", async ({ message, send }) => {
    const logged = vi.fn();
    vi.spyOn(console, "error").mockImplementation(logged);
    vi.spyOn(console, "warn").mockImplementation(logged);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

    window.dispatchEvent(new Event("pagehide"));
    await send();
    await settle();
    expect(logged).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("pageshow"));
    await send();
    await settle();
    expect(logged).toHaveBeenCalledWith(message, expect.any(TypeError));
  });
});
