import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiHelper } from "@churchapps/helpers";
import { LoginPage } from "../LoginPage";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const context: any = { setUser: vi.fn(), setUserChurches: vi.fn(), setUserChurch: vi.fn(), setPerson: vi.fn() };
let container: HTMLDivElement | null = null;
let root: Root | null = null;
let observer: MutationObserver | null = null;
let sawCredentialField = false;
const CREDENTIAL_FIELDS = "#login-email-field, #login-password-field";

const mount = async (props: any = {}) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  sawCredentialField = false;
  // The bug is a field that is mounted and removed again before anyone looks, so check the
  // nodes each mutation removed as well as the ones it added; a detached subtree keeps its children.
  const check = (node: Node) => {
    if (node instanceof Element && (node.matches(CREDENTIAL_FIELDS) || node.querySelector(CREDENTIAL_FIELDS))) sawCredentialField = true;
  };
  observer = new MutationObserver((records) => {
    records.forEach(r => { r.addedNodes.forEach(check); r.removedNodes.forEach(check); });
  });
  observer.observe(container, { childList: true, subtree: true });
  root = createRoot(container);
  await act(async () => { root!.render(<LoginPage context={context} jwt="" auth="" {...props} />); });
  await act(async () => { await Promise.resolve(); });
};

afterEach(() => {
  observer?.disconnect();
  if (root) act(() => { root!.unmount(); });
  container?.remove();
  root = null;
  container = null;
  observer = null;
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("LoginPage automatic sign-in with a saved jwt", () => {
  it("never draws the email and password fields while the saved session is checked", async () => {
    vi.spyOn(ApiHelper, "postAnonymous").mockReturnValue(new Promise(() => {}) as any);
    await mount({ jwt: "saved-jwt" });
    expect(ApiHelper.postAnonymous).toHaveBeenCalledWith("/users/login", { jwt: "saved-jwt", churchMode: "selected", churchId: undefined }, "MembershipApi");
    expect(sawCredentialField).toBe(false);
    expect(container!.querySelector("#login-email-field")).toBeNull();
  });

  it("shows the sign-in form when there is no saved jwt", async () => {
    vi.spyOn(ApiHelper, "postAnonymous");
    await mount();
    expect(container!.querySelector("#login-email-field")).not.toBeNull();
    expect(container!.querySelector("#login-password-field")).not.toBeNull();
  });

  it("shows the sign-in form once a saved jwt is refused", async () => {
    vi.spyOn(ApiHelper, "postAnonymous").mockRejectedValue(new Error("expired"));
    await mount({ jwt: "expired-jwt" });
    expect(container!.querySelector("#login-email-field")).not.toBeNull();
  });

  it("refreshes a deferred remembered church before installing its credentials", async () => {
    window.history.replaceState(null, "", "/login?churchId=selected-church");
    const user = { id: "u1", email: "member@example.com", firstName: "A", lastName: "B", jwt: "user-jwt" };
    const deferred = { church: { id: "selected-church", subDomain: "selected" }, person: { id: "p1" }, apis: [], jwt: "", deferred: true };
    const selected = { ...deferred, apis: [{ keyName: "MembershipApi", jwt: "church-api-jwt", permissions: [{ contentType: "people", action: "view" }] }], jwt: "church-jwt", deferred: false };
    vi.spyOn(ApiHelper, "postAnonymous")
      .mockResolvedValueOnce({ user, userChurches: [deferred] } as any)
      .mockResolvedValueOnce({ user, userChurches: [selected] } as any);
    vi.spyOn(ApiHelper, "get").mockResolvedValue({ id: "p1", name: "A B" } as any);
    vi.spyOn(ApiHelper, "patch").mockResolvedValue({} as any);
    const handleRedirect = vi.fn();
    await mount({ jwt: "user-jwt", handleRedirect });

    expect(ApiHelper.postAnonymous).toHaveBeenNthCalledWith(2, "/users/login", { jwt: "user-jwt", churchMode: "selected", churchId: "selected-church" }, "MembershipApi");
    expect(context.setUserChurch).toHaveBeenCalledWith(selected);
    expect(handleRedirect).toHaveBeenCalled();
  });
});
