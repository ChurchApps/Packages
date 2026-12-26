import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";

import { WhatsAppProvider } from "../src/providers/whatsApp/index.js";
import { getProvider, getProviderInfo } from "../src/providers/index.js";
import { getCallingCode, getLocalForms, toInternationalNumber } from "../src/phone.js";

const config = { churchId: "church1", apiKey: "token", apiSecret: "WABA1", fromNumber: "PHONE1" };
let provider: WhatsAppProvider;
beforeEach(() => { provider = new WhatsAppProvider(); });

const template = (name: string, text: string, extra = {}) => ({ id: name, name, language: "en", category: "UTILITY", status: "APPROVED", components: [{ type: "BODY", text }], ...extra });
const announcement = template("b1_church_announcement", WhatsAppProvider.starterBody("announcement", "Grace Church", "en"));
const notice = template("b1_church_notice", WhatsAppProvider.starterBody("notice", "Grace Church", "en"));

function mockMeta(t: any, templates: any[]) {
  const get = t.mock.method(axios, "get", async (url: string) => (url.endsWith("/message_templates") ? { data: { data: templates } } : { data: { display_phone_number: "+234 803 000 0000" } }) as any);
  const post = t.mock.method(axios, "post", async () => ({ data: { messages: [{ id: "wamid.1" }] } }) as any);
  return { get, post, sent: () => post.mock.calls.map((c: any) => c.arguments[1]) };
}

test("registered as whatsapp with key and secret required", () => {
  assert.ok(getProvider("WhatsApp") instanceof WhatsAppProvider);
  const info = getProviderInfo().find((p) => p.id === "whatsapp");
  assert.equal(info?.requiresApiKey, true);
  assert.equal(info?.requiresSecret, true);
});

test("phone numbers take the calling code of the church's own number", () => {
  assert.equal(getCallingCode("+1 555 010 1000"), "1");
  assert.equal(getCallingCode("+27 82 000 0000"), "27");
  assert.equal(getCallingCode("+254 712 000000"), "254");
  assert.equal(toInternationalNumber("0803 123 4567", "234"), "+2348031234567");
  assert.equal(toInternationalNumber("803 123 4567", "234"), "+2348031234567");
  assert.equal(toInternationalNumber("2348031234567", "234"), "+2348031234567");
  assert.equal(toInternationalNumber("00254712000000", "234"), "+254712000000");
  assert.equal(toInternationalNumber("+44 20 7946 0958", "234"), "+442079460958");
  assert.equal(toInternationalNumber("07 01 02 03 04", "225"), "+2250701020304");
  assert.equal(toInternationalNumber("(217) 555-2502", "1"), "+12175552502");
  assert.deepEqual(getLocalForms("+2348031234567"), ["8031234567", "08031234567"]);
  assert.deepEqual(getLocalForms("2250701020304"), ["0701020304"]);
});

test("matchTemplate reads the blanks back out of the finished text", () => {
  assert.deepEqual(WhatsAppProvider.matchTemplate("Hi {{1}}, see you at {{2}}!", "Hi Ada, see you at 9:00, main hall!"), { 1: "Ada", 2: "9:00, main hall" });
  assert.deepEqual(WhatsAppProvider.matchTemplate("Hi {{first_name}}.", "Hi Ada."), { first_name: "Ada" });
  assert.deepEqual(WhatsAppProvider.matchTemplate("No service today.", "No service today."), {});
  assert.equal(WhatsAppProvider.matchTemplate("No service today.", "No service today"), null);
  assert.equal(WhatsAppProvider.matchTemplate("Hi {{1}}, welcome.", "Hi , welcome."), null);
  assert.equal(WhatsAppProvider.matchTemplate("Hi {{1}}, welcome.", "Hello Ada, welcome."), null);
  assert.equal(WhatsAppProvider.matchTemplate("aXbX{{1}}Xb", "aXbXb"), null);
});

test("a message with a template's wording is sent as that template", async (t) => {
  const meta = mockMeta(t, [announcement, template("welcome", "Hi {{first_name}}, thanks for visiting {{church}}.")]);
  const result = await provider.sendMessage(config, "0803 123 4567", "Hi Ada, thanks for visiting Grace.");
  assert.deepEqual(result, { success: true, providerMessageId: "wamid.1" });
  const [url, body, opts] = meta.post.mock.calls[0].arguments as any[];
  assert.equal(url, "https://graph.facebook.com/v26.0/PHONE1/messages");
  assert.equal(opts.headers.Authorization, "Bearer token");
  assert.equal(body.to, "+2348031234567");
  assert.deepEqual(body.template, {
    name: "welcome",
    language: { code: "en" },
    components: [{ type: "body", parameters: [{ type: "text", parameter_name: "first_name", text: "Ada" }, { type: "text", parameter_name: "church", text: "Grace" }] }]
  });
});

test("positional blanks are sent in number order", async (t) => {
  const meta = mockMeta(t, [template("order", "At {{2}} we meet {{1}} again.")]);
  await provider.sendMessage(config, "+2348031234567", "At noon we meet Ada again.");
  assert.deepEqual(meta.sent()[0].template.components[0].parameters.map((p: any) => p.text), ["Ada", "noon"]);
});

test("other wording goes in the announcement blank, on one line", async (t) => {
  const meta = mockMeta(t, [notice, announcement]);
  await provider.sendMessage(config, "+2348031234567", "Picnic\n\non Sunday");
  assert.equal(meta.sent()[0].template.name, "b1_church_announcement");
  assert.equal(meta.sent()[0].template.components[0].parameters[0].text, "Picnic on Sunday");
});

test("a reminder uses the notice without repeating the church name or the STOP line", async (t) => {
  const meta = mockMeta(t, [announcement, notice]);
  await provider.sendMessage({ ...config, purpose: "notice" }, "+2348031234567", "Grace Church: Choir at 7: bring music Reply STOP to opt out.");
  assert.equal(meta.sent()[0].template.name, "b1_church_notice");
  assert.equal(meta.sent()[0].template.components[0].parameters[0].text, "Choir at 7: bring music");
});

test("an announcement is never sent as a notice, but a notice may fall back to an announcement", async (t) => {
  const meta = mockMeta(t, [notice]);
  assert.equal((await provider.sendMessage(config, "+2348031234567", "Picnic")).success, false);
  assert.equal(meta.post.mock.callCount(), 0);
  provider = new WhatsAppProvider();
  const other = mockMeta(t, [announcement]);
  assert.equal((await provider.sendMessage({ ...config, purpose: "notice" }, "+2348031234567", "Choir")).success, true);
  assert.equal(other.sent().at(-1).template.name, "b1_church_announcement");
});

test("templates that are pending or need media are not used", async (t) => {
  const meta = mockMeta(t, [{ ...announcement, status: "PENDING" }, template("flyer", "Picnic", { components: [{ type: "HEADER", format: "IMAGE" }, { type: "BODY", text: "Picnic" }] })]);
  const result = await provider.sendMessage(config, "+2348031234567", "Picnic");
  assert.deepEqual(result, { success: false, error: "No approved WhatsApp template fits this message" });
  assert.equal(meta.post.mock.callCount(), 0);
});

test("a message over Meta's limit fails instead of being cut", async (t) => {
  const meta = mockMeta(t, [announcement]);
  assert.match((await provider.sendMessage(config, "+2348031234567", "x".repeat(1024))).error || "", /too long/);
  assert.equal(meta.post.mock.callCount(), 0);
});

test("sendBulk sends one request each, in order, and reads the account once", async (t) => {
  const meta = mockMeta(t, [announcement]);
  const phones = Array.from({ length: 12 }, (_, i) => "+23480312345" + String(i).padStart(2, "0"));
  const results = await provider.sendBulk(config, phones, "Picnic");
  assert.equal(results.length, 12);
  assert.deepEqual(meta.sent().map((b: any) => b.to), phones);
  assert.equal(meta.get.mock.callCount(), 2);
});

test("Meta's error detail is passed on", async (t) => {
  mockMeta(t, [announcement]);
  t.mock.method(axios, "post", async () => { throw { response: { data: { error: { code: 131026, message: "(#131026)", error_data: { details: "Unable to deliver message." } } } }, message: "400" }; });
  assert.deepEqual(await provider.sendMessage(config, "+2348031234567", "Picnic"), { success: false, error: "131026: Unable to deliver message." });
});

test("getTemplates follows pages", async (t) => {
  const get = t.mock.method(axios, "get", async (_url: string, opts: any) => (opts.params.after ? { data: { data: [notice] } } : { data: { data: [announcement], paging: { next: "x", cursors: { after: "A" } } } }) as any);
  assert.deepEqual((await provider.getTemplates(config)).map((x) => x.name), ["b1_church_announcement", "b1_church_notice"]);
  assert.equal(get.mock.callCount(), 2);
});

test("createStarter submits a body with the church name, text at both ends and a sample", async (t) => {
  const post = t.mock.method(axios, "post", async () => ({ data: { status: "PENDING" } }) as any);
  assert.deepEqual(await provider.createStarter(config, "announcement", "Grace {{Church}}", "fr"), { success: true, status: "PENDING" });
  const [url, body] = post.mock.calls[0].arguments as any[];
  assert.equal(url, "https://graph.facebook.com/v26.0/WABA1/message_templates");
  assert.equal(body.category, "MARKETING");
  assert.equal(body.components[0].text, "Message de la part de Grace Church: {{1}}\n\nRépondez STOP pour ne plus recevoir ces messages.");
  assert.equal(body.components[0].example.body_text[0].length, 1);
  assert.equal((await provider.createStarter(config, "announcement", "Grace", "xx")).success, false);
  assert.equal(post.mock.callCount(), 1);
});

test("getNumber reads the number's name and status", async (t) => {
  const get = t.mock.method(axios, "get", async () => ({ data: { display_phone_number: "+234 803 000 0000", verified_name: "Grace Church", status: "PENDING" } }) as any);
  assert.deepEqual(await provider.getNumber(config), { displayNumber: "+234 803 000 0000", verifiedName: "Grace Church", status: "PENDING" });
  assert.equal(get.mock.calls[0].arguments[0], "https://graph.facebook.com/v26.0/PHONE1");
});

test("registerNumber sends the PIN once, and never a malformed one", async (t) => {
  const post = t.mock.method(axios, "post", async () => ({ data: { success: true } }) as any);
  assert.deepEqual(await provider.registerNumber(config, "012345"), { success: true });
  const [url, body] = post.mock.calls[0].arguments as any[];
  assert.equal(url, "https://graph.facebook.com/v26.0/PHONE1/register");
  assert.deepEqual(body, { messaging_product: "whatsapp", pin: "012345" });
  for (const pin of ["12345", "1234567", "12a456", undefined, 123456]) assert.equal((await provider.registerNumber(config, pin as string)).success, false);
  assert.equal(post.mock.callCount(), 1);

  const failing = t.mock.method(axios, "post", async () => { throw { response: { data: { error: { code: 133005, message: "Two-step verification PIN mismatch" } } }, message: "400" }; });
  assert.deepEqual(await provider.registerNumber(config, "012345"), { success: false, error: "133005: Two-step verification PIN mismatch" });
  assert.equal(failing.mock.callCount(), 1);
});

test("validateCredentials needs all three fields and a readable account", async (t) => {
  mockMeta(t, []);
  assert.equal(await provider.validateCredentials(config), true);
  assert.equal(await provider.validateCredentials({ ...config, apiSecret: "" }), false);
  t.mock.method(axios, "get", async () => { throw new Error("401"); });
  assert.equal(await provider.validateCredentials(config), false);
});
