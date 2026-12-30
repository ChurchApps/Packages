import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { CookiesProvider } from "react-cookie";
import { ChurchList } from "../ChurchList";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

const userChurch = (id: string, name: string) => ({ church: { id, name }, person: { id: "p" + id } });
const render = (userChurches: any[]) => act(() => {
  root!.render(<CookiesProvider><ChurchList userChurches={userChurches} currentUserChurch={userChurches[0]} context={{} as any} /></CookiesProvider>);
});
const shownNames = () => {
  const text = container!.querySelector("#church-list")!.textContent || "";
  return ["Alpha", "church 2", "Church 10", "Bethel"].filter(name => text.includes(name)).sort((a, b) => text.indexOf(a) - text.indexOf(b));
};

it("lists churches A to Z by name, also after the list changes, without reordering the caller's array", () => {
  const churches = [userChurch("c10", "Church 10"), userChurch("c2", "church 2"), userChurch("c1", "Alpha")];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  render(churches);
  expect(shownNames()).toEqual(["Alpha", "church 2", "Church 10"]);
  expect(churches.map(uc => uc.church.id)).toEqual(["c10", "c2", "c1"]);

  render([...churches, userChurch("c3", "Bethel")]);
  expect(shownNames()).toEqual(["Alpha", "Bethel", "church 2", "Church 10"]);
});
