import React from "react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { ExportLink } from "../ExportLink";

it("shows a disabled button until the download code has loaded", () => {
  const html = renderToString(<ExportLink data={[{ id: "1" }]} text="Export" />);
  expect(html).toContain("Export");
  expect(html).toMatch(/<button[^>]*\sdisabled=""/);
});
