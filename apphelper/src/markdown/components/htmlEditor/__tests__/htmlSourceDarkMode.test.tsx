import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import HtmlEditorInner from "../HtmlEditorInner";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
Range.prototype.getBoundingClientRect = () => new DOMRect();

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  container?.remove();
  root = null;
  container = null;
});

const rgb = (value: string) => (value.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
const luminance = (value: string) => {
  const [r, g, b] = rgb(value).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const openSource = async (mode: "light" | "dark") => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <HtmlEditorInner value="<p>Hello</p>" onChange={() => {}} />
      </ThemeProvider>
    );
  });
  await act(async () => { (container!.querySelector("[aria-label='HTML Source']") as HTMLElement).click(); });
  return container!.querySelector<HTMLTextAreaElement>("textarea[placeholder='Enter HTML code...']")!;
};

// jsdom's getComputedStyle ignores selector specificity, so pick the winning
// background rule the way a browser would: highest specificity, then source order.
const specificity = (selector: string) => (selector.match(/#/g) || []).length * 100 + (selector.match(/[.:[]/g) || []).length * 10 + (selector.match(/(^|[\s>+~])[a-z]/gi) || []).length;
const sourceBackground = (el: HTMLElement) => {
  let best: { spec: number; value: string } | null = null;
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules) as CSSStyleRule[]) {
      if (!rule.selectorText) continue;
      for (const selector of rule.selectorText.split(",")) {
        let matches: boolean;
        try { matches = el.matches(selector); } catch { matches = false; }
        if (!matches) continue;
        const value = rule.style.getPropertyValue("background-color") || (rule.style.getPropertyValue("background") === "none" ? "transparent" : "");
        if (!value) continue;
        const spec = specificity(selector);
        if (!best || spec >= best.spec) best = { spec, value };
      }
    }
  }
  return best?.value || "transparent";
};

describe("HTML Source view colors", () => {
  it.each(["light", "dark"] as const)("keeps the source text readable in %s mode", async (mode) => {
    const textarea = await openSource(mode);
    const text = getComputedStyle(textarea).color;
    const background = sourceBackground(textarea);
    expect(background).toMatch(/^rgb\(/);
    expect(contrast(text, background)).toBeGreaterThan(4.5);
  });
});
