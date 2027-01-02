import { test } from "node:test";
import assert from "node:assert/strict";

import { EmailHelper } from "../src/helpers/EmailHelper";

async function renderBody(...args: any[]) {
  const sent: any[] = [];
  const original = EmailHelper.sendEmail;
  (EmailHelper as any).sendEmail = async (payload: any) => { sent.push(payload); };
  try {
    await (EmailHelper.sendTemplatedEmail as any)(...args);
  } finally {
    (EmailHelper as any).sendEmail = original;
  }
  return sent[0].body as string;
}

test("sendTemplatedEmail renders a church logo as an image above the escaped app name", async () => {
  const body = await renderBody("from@x.com", "to@x.com", "Grace Church", "https://grace.b1.church", "Thanks", "<p>Hi</p>", "ChurchEmailTemplate.html", undefined, "https://content.churchapps.org/logo.png");
  assert.ok(body.includes("<img src=\"https://content.churchapps.org/logo.png\""), "logo should render as an <img> tag");
  assert.ok(!body.includes("&lt;img"), "logo markup should not be escaped into visible text");
  assert.ok(body.includes("Grace Church</a>"));
});

test("sendTemplatedEmail still escapes HTML in the app name and drops unsafe logo URLs", async () => {
  const body = await renderBody("from@x.com", "to@x.com", "<b>Grace</b>", "https://grace.b1.church", "Thanks", "<p>Hi</p>", "ChurchEmailTemplate.html", undefined, "javascript:alert(1)");
  assert.ok(body.includes("&lt;b&gt;Grace&lt;/b&gt;"));
  assert.ok(!body.includes("javascript:"));
  assert.ok(!body.includes("<img"));
});

for (const template of ["ChurchEmailTemplate.html", "EmailTemplate.html"]) {
  test(`${template} prints body text dark enough to read`, async () => {
    const body = await renderBody("from@x.com", "to@x.com", "Grace Church", "https://grace.b1.church", "Thanks", "<p>Hi</p>", template);
    assert.match(body, /<div class="text" style="[^"]*color: #222222;[^"]*">\s*<p>Hi<\/p>/);
    assert.match(body, /\.hero \.text \{\s*color: #222222;/);
    assert.ok(!body.includes("rgba(0, 0, 0, .3)"));
  });
}

test("extra headers go out on a raw SES message", async (t) => {
  const { SESClient } = await import("@aws-sdk/client-ses");
  const { EnvironmentBase } = await import("../src/helpers/EnvironmentBase");
  const commands: any[] = [];
  t.mock.method(SESClient.prototype, "send", async (command: any) => { commands.push(command); });
  const mailSystem = EnvironmentBase.mailSystem;
  EnvironmentBase.mailSystem = "SES";
  try {
    const url = "https://api.example.com/messaging/unsubscribe/CHURCH00001/PERSON00001/" + "a".repeat(43);
    const mail = { from: "\"=?UTF-8?B?SWdsZXNpYSBkZSBKZXPDunM=?=\" <support@example.com>", to: "a@example.com", subject: "Olá", body: "<p>Hi</p>", replyTo: "pastor@example.com" };
    await EmailHelper.sendEmail({ ...mail, headers: { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    await EmailHelper.sendEmail(mail);
    const raw = commands[0].input.RawMessage.Data.toString();
    const unfolded = raw.replace(/\r\n[ \t]+/g, " ");
    assert.deepEqual(commands[0].input.Destinations, ["a@example.com"]);
    assert.match(unfolded, new RegExp(`List-Unsubscribe: ?<${url}>\r\n`));
    assert.match(unfolded, /List-Unsubscribe-Post: List-Unsubscribe=One-Click\r\n/);
    assert.match(unfolded, /Reply-To: pastor@example.com\r\n/);
    assert.match(unfolded, /From: .*<support@example.com>\r\n/);
    assert.doesNotMatch(unfolded, /From: .*\?=\?=/);
    assert.equal(commands[1].constructor.name, "SendEmailCommand");
  } finally {
    EnvironmentBase.mailSystem = mailSystem;
  }
});
