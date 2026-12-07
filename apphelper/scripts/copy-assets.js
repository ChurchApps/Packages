// Copies non-TypeScript assets (locales, CSS, images) into dist after tsc.
import fs from "fs";
import path from "path";

// [glob, number of leading path segments to strip, destination dir]
const rules = [
  ["public/**", 0, "dist"],
  ["src/markdown/components/**/*.css", 1, "dist"],
  ["src/markdown/components/**/images/**/*", 1, "dist"],
  ["src/markdown/components/markdownEditor/images/**/*", 5, "dist/markdown/components/htmlEditor/images"],
  ["src/website/styles/**/*.css", 1, "dist"]
];

for (const [pattern, strip, destDir] of rules) {
  for (const file of fs.globSync(pattern)) {
    if (!fs.statSync(file).isFile()) continue;
    const rel = file.split(path.sep).slice(strip).join(path.sep);
    const dest = path.join(destDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file, dest);
  }
}
