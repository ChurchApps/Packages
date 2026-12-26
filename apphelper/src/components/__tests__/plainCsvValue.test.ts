import { expect, it } from "vitest";
import { plainCsvValue } from "../ExportLink";

it("shows formula-like text as text, also inside nested records", () => {
  expect(plainCsvValue({ name: "=1+1", contactInfo: { address: "@SUM(A1)" } })).toEqual({ name: "'=1+1", contactInfo: { address: "'@SUM(A1)" } });
});

it("leaves numbers and phone numbers alone", () => {
  expect(plainCsvValue({ total: -5, phone: "+1 (555) 123-4567", change: "-12.50", none: null })).toEqual({ total: -5, phone: "+1 (555) 123-4567", change: "-12.50", none: null });
});
