import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const srcDir = join(dirname(fileURLToPath(import.meta.url)), "../..");
const load = (lang: string) => JSON.parse(readFileSync(join(srcDir, "../public/locales", lang + ".json"), "utf8"));
const lookup = (labels: any, key: string) => key.split(".").reduce((node, part) => node?.[part], labels);

const usedKeys = () => {
  const keys = new Set<string>();
  readdirSync(srcDir, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__"))
    .forEach((file) => {
      for (const match of readFileSync(join(srcDir, file), "utf8").matchAll(/Locale\.(?:label|t)\(\s*"([\w.]+)"\s*[,)]/g)) keys.add(match[1]);
    });
  return [...keys];
};

describe("locale keys", () => {
  it.each(["en", "nl"])("%s has every label the source asks for", (lang) => {
    const labels = load(lang);
    expect(usedKeys().filter((key) => typeof lookup(labels, key) !== "string")).toEqual([]);
  });
});
