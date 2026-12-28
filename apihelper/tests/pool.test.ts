import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { EnvironmentBase } from "../src/helpers/EnvironmentBase";
import { Pool } from "../src/helpers/Pool";

test("initPool still builds a mysql2 pool from the connection string", async () => {
  EnvironmentBase.connectionString = "mysql://user:secret@db.example.com:3307/church";
  Pool.initPool();
  try {
    const { connectionConfig } = (Pool.current as any).config;
    assert.equal(connectionConfig.host, "db.example.com");
    assert.equal(connectionConfig.port, 3307);
    assert.equal(connectionConfig.user, "user");
    assert.equal(connectionConfig.database, "church");
  } finally {
    await new Promise((resolve) => Pool.current.end(resolve));
  }
});

test("importing Pool loads .env without overriding variables that are already set", () => {
  const dir = mkdtempSync(join(tmpdir(), "apihelper-env-"));
  try {
    writeFileSync(join(dir, ".env"), "FROM_FILE=file\nALREADY_SET=file\n");
    const script = `await import(${JSON.stringify(new URL("../src/helpers/Pool.ts", import.meta.url).href)}); console.log(process.env.FROM_FILE + "," + process.env.ALREADY_SET);`;
    const out = execFileSync(process.execPath, ["--import", import.meta.resolve("tsx"), "--input-type=module", "-e", script], { cwd: dir, env: { ...process.env, ALREADY_SET: "shell" }, encoding: "utf8" });
    assert.equal(out.trim(), "file,shell");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
