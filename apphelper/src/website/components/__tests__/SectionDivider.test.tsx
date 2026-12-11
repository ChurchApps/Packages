import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SectionDivider, parseDividerConfig } from "../SectionDivider";

describe("SectionDivider", () => {
  it("keeps the filled shape by default", () => {
    const html = renderToStaticMarkup(<SectionDivider shape="wave" position="bottom" color="#fff" />);
    expect(html).toContain("M0,40 C480,120 960,-40 1440,40 L1440,100 L0,100 Z");
    expect(html).not.toContain("sectionDividerLines");
  });

  it("draws three strokes in lines style", () => {
    const config = parseDividerConfig({ shape: "wave", color: "#19b9f3", color2: "#ff6729", style: "lines" })!;
    const html = renderToStaticMarkup(<SectionDivider position="bottom" {...config} />);
    expect(html).toContain("sectionDividerLines");
    expect(html.match(/<path/g)?.length).toBe(3);
    expect(html).toContain("#ff6729");
  });

  it("ignores unknown styles", () => {
    expect(parseDividerConfig({ shape: "wave", style: "zigzag" })?.style).toBeUndefined();
  });
});
