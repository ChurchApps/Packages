import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import HtmlEditorInner from "../HtmlEditorInner";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no layout; Lexical measures the caret when it restores the selection.
Range.prototype.getBoundingClientRect = () => new DOMRect();

const STYLED = "<table style=\"background:#0f3d5c\"><tbody><tr><td style=\"padding:24px\"><h1 style=\"color:#f5c451\">Welcome</h1><img src=\"https://example.com/logo.png\"></td></tr></tbody></table>";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let onChange = vi.fn();

const mount = async (value: string, preserveHtml = true) => {
  onChange = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root!.render(<HtmlEditorInner value={value} onChange={onChange} preserveHtml={preserveHtml} />); });
};

const toggleSource = async () => {
  await act(async () => { (container!.querySelector("[aria-label='HTML Source'], [aria-label='Visual Editor']") as HTMLElement).click(); });
};
const source = () => container!.querySelector<HTMLTextAreaElement>("textarea[placeholder='Enter HTML code...']")!;
const typeSource = async (html: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(source(), html);
    source().dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const preview = () => container!.querySelector<HTMLIFrameElement>("iframe");
const lastChange = () => onChange.mock.calls.at(-1)?.[0];

afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  container?.remove();
  root = null;
  container = null;
});

describe("HtmlEditor with preserveHtml", () => {
  it("keeps a styled table exactly as pasted when leaving HTML Source", async () => {
    await mount("<p>Hello</p>");
    await toggleSource();
    await typeSource(STYLED);
    expect(lastChange()).toBe(STYLED);
    await toggleSource();
    expect(lastChange()).toBe(STYLED);
    expect(preview()!.getAttribute("srcdoc")).toBe(STYLED);
    expect(preview()!.getAttribute("sandbox")).toBe("");
    expect(container!.textContent).toContain("This email uses custom HTML. Use HTML Source to edit it.");
  });

  it("does not rewrite a stored custom design on load and shows it unchanged in HTML Source", async () => {
    await mount(STYLED);
    expect(onChange).not.toHaveBeenCalled();
    expect(preview()).not.toBeNull();
    await toggleSource();
    expect(source().value).toBe(STYLED);
    await toggleSource();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("goes back to visual editing once the source is simple again", async () => {
    await mount(STYLED);
    await toggleSource();
    await typeSource("<p>Plain again</p>");
    await toggleSource();
    expect(preview()).toBeNull();
    expect(container!.querySelector(".editor-input")!.textContent).toBe("Plain again");
    expect(lastChange()).toContain("Plain again");
  });

  it("clears the body when the source is emptied", async () => {
    await mount("<p>Old text</p>");
    await toggleSource();
    await typeSource("");
    expect(lastChange()).toBe("");
    await toggleSource();
    expect(container!.querySelector(".editor-input")!.textContent).toBe("");
    expect(lastChange()).not.toContain("Old text");
  });

  it("ignores the editor it replaces when a design is loaded over it", async () => {
    await mount("");
    onChange.mockClear();
    await act(async () => { root!.render(<HtmlEditorInner key="template" value={STYLED} onChange={onChange} preserveHtml />); });
    expect(preview()!.getAttribute("srcdoc")).toBe(STYLED);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves simple emails in the visual editor", async () => {
    await mount("<h2 style=\"text-align: center\">Hi</h2><p>See <a href=\"https://example.com\">this</a> and <strong style=\"color: red\">that</strong></p><ul><li>One</li></ul>");
    expect(preview()).toBeNull();
    expect(container!.querySelector(".editor-input h2")!.textContent).toBe("Hi");
  });
});

describe("HtmlEditor text styles", () => {
  it("keeps color, highlight and size set on text when the content is loaded again", async () => {
    await mount("<p><span style=\"color: rgb(255, 0, 0); font-size: 24px\">red <span style=\"background-color: yellow; font-weight: bold\">both</span></span> plain</p>", false);
    const body = new DOMParser().parseFromString(lastChange(), "text/html").body;
    const styled = Array.from(body.querySelectorAll<HTMLElement>("[style]"));
    expect(body.textContent).toBe("red both plain");
    expect(styled.map(e => [e.textContent, e.style.color, e.style.fontSize, e.style.backgroundColor])).toEqual([
      ["red ", "rgb(255, 0, 0)", "24px", ""],
      ["both", "rgb(255, 0, 0)", "24px", "yellow"]
    ]);
    expect(body.querySelector("strong, b")!.textContent).toBe("both");
  });

  it("still edits a design visually when preserveHtml is off", async () => {
    await mount(STYLED, false);
    expect(preview()).toBeNull();
    expect(container!.querySelector(".editor-input h1")!.textContent).toBe("Welcome");
  });
});
