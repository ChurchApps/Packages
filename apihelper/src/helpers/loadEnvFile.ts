import fs from "fs";

/** Reads ./.env into process.env when the file exists. Variables that are already set win. */
export function loadEnvFile() {
  if (!fs.existsSync(".env")) return;
  try {
    process.loadEnvFile();
  } catch (e) {
    console.warn("Could not read .env: " + (e as Error).message);
  }
}
