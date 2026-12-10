import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiHelper } from "@churchapps/helpers";
import { EmailCode } from "../components/EmailCode";
import { Forgot } from "../components/Forgot";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// The Api answers "emailed" to /users/requestLoginCode and /users/forgot for every address and sends nothing when
// there is no account. The sign-in screens must not then ask for a code that will never arrive.
let container: HTMLDivElement | null = null;
let root: Root | null = null;

const mount = async (element: React.ReactElement) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root!.render(element); });
};

const setValue = async (selector: string, value: string) => {
  const input = container!.querySelector<HTMLInputElement>(selector)!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const submitFirstForm = async () => {
  await act(async () => { container!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
};

const answer = (exists: boolean) => vi.spyOn(ApiHelper, "postAnonymous").mockImplementation((async (path: string) => {
  if (path === "/users/checkEmail") return { exists, peopleMatches: [] };
  return { emailed: true };
}) as any);

const codeInputs = () => container!.querySelectorAll("input[inputmode='numeric'], input[type='text']").length;
const sentTo = (post: ReturnType<typeof answer>, path: string) => post.mock.calls.filter(([p]) => p === path).length;

afterEach(() => {
  if (root) act(() => { root!.unmount(); });
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

describe("Sign-in code screens for an email with no account", () => {
  it("Email me a code says there is no account instead of asking for a code", async () => {
    const post = answer(false);
    await mount(<EmailCode defaultEmail="nobody@example.com" isSubmitting={false} submit={vi.fn()} loginCallback={vi.fn()} />);
    await submitFirstForm();
    expect(container!.textContent).toMatch(/No account (was )?found/);
    expect(container!.querySelector("#email-code-verify-form")).toBeNull();
    expect(sentTo(post, "/users/requestLoginCode")).toBe(0);
  });

  it("Forgot password says there is no account instead of asking for a code", async () => {
    const post = answer(false);
    await mount(<Forgot registerCallback={vi.fn()} loginCallback={vi.fn()} onVerified={vi.fn()} />);
    await setValue("#forgot-email", "nobody@example.com");
    await submitFirstForm();
    expect(container!.textContent).toMatch(/No account (was )?found/);
    expect(codeInputs()).toBeLessThan(6);
    expect(sentTo(post, "/users/forgot")).toBe(0);
  });

  it("still sends the reset code when the account exists", async () => {
    const post = answer(true);
    await mount(<Forgot registerCallback={vi.fn()} loginCallback={vi.fn()} onVerified={vi.fn()} />);
    await setValue("#forgot-email", "member@example.com");
    await submitFirstForm();
    expect(sentTo(post, "/users/forgot")).toBe(1);
    expect(codeInputs()).toBe(6);
  });
});
