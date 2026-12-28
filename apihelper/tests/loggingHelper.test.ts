import { test } from "node:test";
import assert from "node:assert/strict";

import { LoggingHelper } from "../src/helpers/LoggingHelper";

function capture(t: any, run: (logger: LoggingHelper) => void) {
  const lines: string[] = [];
  const spy = t.mock.method(console, "log", (line: string) => { lines.push(line); });
  try { run(LoggingHelper.getCurrent()); } finally { spy.mock.restore(); }
  return lines;
}

test("info and log write one JSON line each, even when the text has line breaks", (t) => {
  const lines = capture(t, (logger) => {
    logger.info("hello");
    logger.log("B1Admin", "error", "bad\nforged line");
    logger.log("B1Admin", "warning", { a: 1 });
  });
  assert.ok(lines.every((line) => !line.includes("\n")));
  assert.deepEqual(lines.map((line) => JSON.parse(line)), [
    { level: "info", message: "hello" },
    { level: "error", stream: "B1Admin", message: "bad\nforged line" },
    { level: "error", stream: "B1Admin", message: { a: 1 } }
  ]);
});

test("Error objects and circular objects are logged, not thrown", (t) => {
  const circular: any = { name: "loop" };
  circular.self = circular;
  const lines = capture(t, (logger) => {
    logger.info(new Error("boom"));
    logger.info(circular);
  });
  assert.match(JSON.parse(lines[0]).message, /Error: boom/);
  assert.match(JSON.parse(lines[1]).message, /loop/);
});

test("error throws what it is given, and flush resolves", async () => {
  const logger = LoggingHelper.getCurrent();
  const original = new Error("original");
  assert.throws(() => logger.error(original), (e) => e === original);
  assert.throws(() => logger.error("text"), /text/);
  assert.throws(() => logger.error({ code: 5 }), /\{"code":5\}/);
  await logger.flush();
});
