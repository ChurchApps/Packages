import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { S3Client } from "@aws-sdk/client-s3";

// ChurchAppsStorageProvider resolves ./content from cwd at load; keep any disk writes in a temp dir.
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), "apihelper-public-")));

const { buildPresignedPostConditions, buildS3UploadPolicy, s3ObjectAcl } = await import("../src/helpers/S3UploadPolicy");
const { AwsHelper } = await import("../src/helpers/AwsHelper");
const { EnvironmentBase } = await import("../src/helpers/EnvironmentBase");
const { ChurchAppsStorageProvider } = await import("../src/helpers/ChurchAppsStorageProvider");
const { FileStorageHelper } = await import("../src/helpers/FileStorageHelper");
const { StorageProviderFactory } = await import("../src/helpers/StorageProviderFactory");

const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const hasAclCondition = (conditions: unknown[]) => conditions.some((c) => !Array.isArray(c) && (c as Record<string, string>).acl === "public-read");

// Swap AwsHelper's S3 client for one that records each command's input.
async function withFakeS3(run: (sent: any[]) => Promise<void>) {
  const sent: any[] = [];
  const client = (AwsHelper as any)._client;
  const bucket = EnvironmentBase.s3Bucket;
  const log = console.log;
  (AwsHelper as any)._client = { send: async (cmd: any) => { sent.push(cmd.input); return {}; } };
  EnvironmentBase.s3Bucket = "test-bucket";
  console.log = () => {};
  try { await run(sent); } finally {
    console.log = log;
    (AwsHelper as any)._client = client;
    EnvironmentBase.s3Bucket = bucket;
  }
}

// A real S3Client with dummy credentials, so createPresignedPost signs a policy without network access.
async function presign(key: string, contentType?: string, size?: number, options?: { public?: boolean }) {
  const client = (AwsHelper as any)._client;
  const bucket = EnvironmentBase.s3Bucket;
  (AwsHelper as any)._client = new S3Client({ region: "us-east-1", credentials: { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret" } });
  EnvironmentBase.s3Bucket = "test-bucket";
  try {
    const result = await AwsHelper.S3PresignedUrl(key, contentType, size, options);
    const policy = JSON.parse(Buffer.from(result.fields.Policy, "base64").toString("utf8"));
    return { ...result, policy };
  } finally {
    (AwsHelper as any)._client = client;
    EnvironmentBase.s3Bucket = bucket;
  }
}

// Minimal S3 POST policy check for single-valued form fields: every condition must hold, and
// every form field other than file/policy/signature must be covered by a condition.
function policyAccepts(policy: { conditions: any[] }, form: Record<string, string>, fileSize: number): boolean {
  const covered = new Set<string>(["file", "policy", "x-amz-signature"]);
  for (const c of policy.conditions) {
    if (Array.isArray(c)) {
      const [op, field, value] = c;
      if (op === "content-length-range") { if (fileSize < field || fileSize > value) return false; continue; }
      const name = String(field).replace(/^\$/, "").toLowerCase();
      covered.add(name);
      const actual = Object.entries(form).find(([k]) => k.toLowerCase() === name)?.[1];
      if (actual === undefined) return false;
      if (op === "eq" && actual !== value) return false;
      if (op === "starts-with" && !actual.startsWith(value)) return false;
    } else {
      for (const [k, v] of Object.entries(c)) {
        covered.add(k.toLowerCase());
        const actual = Object.entries(form).find(([f]) => f.toLowerCase() === k.toLowerCase())?.[1];
        if (actual !== v) return false;
      }
    }
  }
  return Object.keys(form).every((k) => covered.has(k.toLowerCase()));
}

test("s3ObjectAcl: default follows the allowlist, public: true is public-read for any type", () => {
  assert.equal(s3ObjectAcl(PPTX), undefined);
  assert.equal(s3ObjectAcl(PPTX, {}), undefined);
  assert.equal(s3ObjectAcl(PPTX, { public: false }), undefined);
  assert.equal(s3ObjectAcl("image/png"), "public-read");
  assert.equal(s3ObjectAcl(PPTX, { public: true }), "public-read");
  assert.equal(s3ObjectAcl("image/svg+xml", { public: true }), "public-read");
  assert.equal(s3ObjectAcl(undefined, { public: true }), "public-read");
});

test("buildPresignedPostConditions adds the acl condition only for allowlisted types or public: true", () => {
  assert.equal(hasAclCondition(buildPresignedPostConditions(PPTX)), false);
  assert.equal(hasAclCondition(buildPresignedPostConditions(PPTX, 10, { public: false })), false);
  const pub = buildPresignedPostConditions(PPTX, 10, { public: true });
  assert.equal(hasAclCondition(pub), true);
  assert.deepEqual(pub[0], ["eq", "$Content-Type", PPTX]);
  assert.deepEqual(pub[1], ["content-length-range", 1, 10]);
});

test("buildS3UploadPolicy default: a .pptx stays private exactly as before", () => {
  for (const policy of [buildS3UploadPolicy({ key: "files/lesson/l1/r1/deck.pptx" }), buildS3UploadPolicy({ key: "files/lesson/l1/r1/deck.pptx", contentType: PPTX })]) {
    assert.equal(policy.acl, undefined);
    assert.equal(hasAclCondition(policy.conditions), false);
  }
});

test("buildS3UploadPolicy public: true makes any type public-read but still pins Content-Type", () => {
  const inferred = buildS3UploadPolicy({ key: "files/lesson/l1/r1/deck.pptx", public: true });
  assert.equal(inferred.contentType, "application/octet-stream");
  assert.equal(inferred.acl, "public-read");
  assert.equal(hasAclCondition(inferred.conditions), true);
  assert.deepEqual(inferred.conditions[0], ["eq", "$Content-Type", "application/octet-stream"]);

  const typed = buildS3UploadPolicy({ key: "deck.pptx", contentType: PPTX, public: true });
  assert.equal(typed.acl, "public-read");
  assert.deepEqual(typed.conditions[0], ["eq", "$Content-Type", PPTX]);

  const svg = buildS3UploadPolicy({ key: "art.svg", public: true });
  assert.equal(svg.contentType, "image/svg+xml");
  assert.equal(svg.acl, "public-read");
});

test("buildS3UploadPolicy: a client acl still never makes an object public; only the server's public flag does", () => {
  const fromClient = buildS3UploadPolicy({ key: "x.html", contentType: "text/html", acl: "public-read" });
  assert.equal(fromClient.acl, undefined);
  const notTrue = buildS3UploadPolicy({ key: "x.html", contentType: "text/html", public: "yes" as unknown as boolean });
  assert.equal(notTrue.acl, undefined);
  const tooWide = buildS3UploadPolicy({ key: "x.pptx", public: true, acl: "public-read-write" });
  assert.equal(tooWide.acl, "public-read");
  assert.ok(!JSON.stringify(tooWide.conditions).includes("public-read-write"));
});

test("S3PresignedUrl default: .pptx signs a private policy with no acl field", async () => {
  const result = await presign("/files/lesson/l1/r1/deck.pptx");
  assert.equal(result.key, "files/lesson/l1/r1/deck.pptx");
  assert.equal(result.fields.acl, undefined);
  assert.equal(hasAclCondition(result.policy.conditions), false);
  assert.ok(result.policy.conditions.some((c: any) => Array.isArray(c) && c[0] === "eq" && c[1] === "$Content-Type" && c[2] === "application/octet-stream"));
});

test("S3PresignedUrl public: true: .pptx signs an acl=public-read policy that accepts the key, acl and Content-Type fields", async () => {
  const result = await presign("/files/lesson/l1/r1/deck.pptx", undefined, undefined, { public: true });
  assert.equal(result.fields.acl, "public-read");
  assert.equal(result.fields["Content-Type"], "application/octet-stream");
  assert.ok(result.policy.conditions.some((c: any) => !Array.isArray(c) && c.acl === "public-read"));
  assert.ok(result.policy.conditions.some((c: any) => !Array.isArray(c) && c.key === "files/lesson/l1/r1/deck.pptx"));

  // The server's own fields (key, acl=public-read, Content-Type) pass the policy.
  assert.equal(policyAccepts(result.policy, result.fields, 1000), true);
  // A different Content-Type or acl does not: the type stays pinned and the ACL is the server's.
  assert.equal(policyAccepts(result.policy, { ...result.fields, "Content-Type": "text/html" }, 1000), false);
  assert.equal(policyAccepts(result.policy, { ...result.fields, acl: "public-read-write" }, 1000), false);
  assert.equal(policyAccepts(result.policy, { ...result.fields, key: "files/other/evil.pptx" }, 1000), false);
});

test("S3PresignedUrl public: true with the browser's type accepts a form carrying that Content-Type and acl=public-read", async () => {
  const result = await presign("files/lesson/l1/r1/deck.pptx", PPTX, 5000, { public: true });
  const form = { ...result.fields, acl: "public-read", "Content-Type": PPTX };
  assert.equal(policyAccepts(result.policy, form, 5000), true);
  assert.equal(policyAccepts(result.policy, form, 5001), false);
});

test("S3Upload: default leaves a .docx private, public: true sends ACL public-read", async () => {
  await withFakeS3(async (sent) => {
    await AwsHelper.S3Upload("/c1/notes.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.from("x"));
    await AwsHelper.S3Upload("/c1/notes.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.from("x"), { public: true });
    await AwsHelper.S3Upload("/c1/notes.txt", "text/plain", Buffer.from("x"), { public: false });
    assert.equal(sent[0].ACL, undefined);
    assert.equal(sent[1].ACL, "public-read");
    assert.equal(sent[1].Key, "c1/notes.docx");
    assert.equal(sent[2].ACL, undefined);
  });
});

test("S3Copy: default ACL comes from the destination type, public: true forces public-read", async () => {
  await withFakeS3(async (sent) => {
    await AwsHelper.S3Copy("a/deck.pptx", "b/deck.pptx");
    await AwsHelper.S3Copy("a/deck.pptx", "b/deck.pptx", { public: true });
    await AwsHelper.S3Copy("a/p.png", "b/p.png");
    assert.equal(sent[0].ACL, undefined);
    assert.equal(sent[1].ACL, "public-read");
    assert.equal(sent[2].ACL, "public-read");
  });
});

test("S3Move and S3Rename pass public: true through to the copy", async () => {
  await withFakeS3(async (sent) => {
    await AwsHelper.S3Move("a/deck.key", "b/deck.key");
    await AwsHelper.S3Move("a/deck.key", "b/deck.key", { public: true });
    await AwsHelper.S3Rename("a/deck.key", "c/deck.key", { public: true });
    const copies = sent.filter((input) => input.CopySource);
    assert.equal(copies.length, 3);
    assert.equal(copies[0].ACL, undefined);
    assert.equal(copies[1].ACL, "public-read");
    assert.equal(copies[2].ACL, "public-read");
  });
});

test("ChurchAppsStorageProvider (S3) forwards options on store, getUploadUrl and move; unset stays unset", async () => {
  const calls: any[] = [];
  const orig = { up: AwsHelper.S3Upload, pre: AwsHelper.S3PresignedUrl, mv: AwsHelper.S3Move };
  AwsHelper.S3Upload = (async (...args: any[]) => { calls.push(["upload", args[3]]); }) as any;
  AwsHelper.S3PresignedUrl = (async (...args: any[]) => { calls.push(["presign", args[3]]); return { url: "u", fields: {}, key: args[0] }; }) as any;
  AwsHelper.S3Move = (async (...args: any[]) => { calls.push(["move", args[2]]); }) as any;
  EnvironmentBase.fileStore = "S3";
  try {
    const p = new ChurchAppsStorageProvider();
    await p.store("/k.pptx", PPTX, Buffer.from("x"));
    await p.store("/k.pptx", PPTX, Buffer.from("x"), { public: true });
    await p.getUploadUrl("/k.pptx", PPTX, 10);
    await p.getUploadUrl("/k.pptx", PPTX, 10, { public: true });
    await p.move("/a.pptx", "/b.pptx");
    await p.move("/a.pptx", "/b.pptx", { public: true });
  } finally {
    Object.assign(AwsHelper, { S3Upload: orig.up, S3PresignedUrl: orig.pre, S3Move: orig.mv });
    EnvironmentBase.fileStore = "";
  }
  assert.deepEqual(calls, [
    ["upload", undefined], ["upload", { public: true }],
    ["presign", undefined], ["presign", { public: true }],
    ["move", undefined], ["move", { public: true }]
  ]);
});

test("FileStorageHelper.store and move forward options to the default provider", async () => {
  const calls: any[] = [];
  const provider = StorageProviderFactory.getDefault();
  const orig = { store: provider.store, move: provider.move };
  provider.store = (async (...args: any[]) => { calls.push(["store", args[3]]); return ""; }) as any;
  provider.move = (async (...args: any[]) => { calls.push(["move", args[2]]); }) as any;
  try {
    await FileStorageHelper.store("/k.pptx", PPTX, Buffer.from("x"));
    await FileStorageHelper.store("/k.pptx", PPTX, Buffer.from("x"), { public: true });
    await FileStorageHelper.move("/a", "/b");
    await FileStorageHelper.move("/a", "/b", { public: true });
  } finally {
    provider.store = orig.store;
    provider.move = orig.move;
  }
  assert.deepEqual(calls, [["store", undefined], ["store", { public: true }], ["move", undefined], ["move", { public: true }]]);
});
