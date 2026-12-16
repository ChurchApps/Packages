import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ApiHelper } from "@churchapps/helpers";
import { SelectChurchModal } from "../components/SelectChurchModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

it("sorts church names naturally and loads logos for deferred churches", async () => {
  const first = { church: { id: "c10", name: "Church 10" }, deferred: true };
  const second = { church: { id: "c2", name: "church 2" }, deferred: true };
  const third = { church: { id: "c1", name: "Alpha" }, deferred: true };
  vi.spyOn(ApiHelper, "getAnonymous").mockImplementation(async (path: string) => {
    if (path.endsWith("c2")) return { logoLight: "https://img.test/church-2.png" } as any;
    return { logoDark: "https://img.test/church.png" } as any;
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<SelectChurchModal show appName="B1" userChurches={[first, second, third] as any} selectChurch={() => {}} />);
  });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  const names = Array.from(document.body.querySelectorAll("h3")).map(el => el.textContent);
  expect(names).toEqual(["Alpha", "church 2", "Church 10"]);
  expect(document.body.querySelector('img[alt="church 2 logo"]')?.getAttribute("src")).toBe("https://img.test/church-2.png");
  expect(ApiHelper.getAnonymous).toHaveBeenCalledTimes(3);
});
