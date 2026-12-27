import { beforeEach, describe, expect, it, vi } from "vitest";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@churchapps/helpers", async (orig) => {
  const actual: any = await orig();
  return { ...actual, ApiHelper: { ...actual.ApiHelper, get, post } };
});

import { MobileMoneyPayment } from "../providers/pawapay/mobileMoneyPayment";
import type { ChargeContext } from "../providers/types";

let gift = 0;
const newGift = (over: Partial<ChargeContext> = {}): ChargeContext => ({
  provider: "pawapay",
  gatewayId: "G1",
  churchId: "CHU1",
  amount: 100,
  funds: [{ id: "F1", amount: 100 }],
  person: { id: "PER" + ++gift, email: "a@b.co", name: "Ama" },
  church: { name: "", subDomain: "", churchURL: "", logo: "" },
  recurring: false,
  currency: "zmw",
  captchaPass: "PASS1",
  ...over
});
const entry = { network: "MTN_MOMO_ZMB", phone: "0763456789" };
const pay = (ctx: ChargeContext, payment = new MobileMoneyPayment(), using = entry) => payment.pay(ctx, using, () => {});
const starts = () => post.mock.calls.filter((c) => c[0] === "/donate/mobile-money/start").map((c) => c[1]);
const answer = (...statuses: any[]) => { get.mockReset(); statuses.forEach((s) => (s instanceof Error ? get.mockRejectedValueOnce(s) : get.mockResolvedValueOnce(s))); };

describe("mobile money payment", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    post.mockResolvedValue({ status: "pending" });
    MobileMoneyPayment.pollMs = 1;
    MobileMoneyPayment.maxWaitMs = 15 * 60 * 1000;
  });

  it("starts once with a UUIDv4 and waits through a lost connection until it is approved", async () => {
    answer({ status: "pending" }, new Error("Failed to fetch"), { status: "complete", pass: "PASS2" });
    const token = await pay(newGift());
    expect(starts()).toHaveLength(1);
    expect(starts()[0]).toMatchObject({ churchId: "CHU1", gatewayId: "G1", purpose: "gift", amount: 100, network: "MTN_MOMO_ZMB", phone: "0763456789", captchaPass: "PASS1" });
    expect(starts()[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(token).toEqual({ id: starts()[0].id, type: "mobile", captchaPass: "PASS2" });
  });

  it("says why it was declined, and the next press is a new payment", async () => {
    const ctx = newGift();
    answer({ status: "failed", error: "Not enough money" });
    await expect(pay(ctx)).rejects.toThrow("Not enough money");
    answer({ status: "complete" });
    await pay(ctx);
    expect(starts()).toHaveLength(2);
    expect(starts()[0].id).not.toBe(starts()[1].id);
  });

  it("does not ask for the money again when the donor stopped waiting and then approved", async () => {
    const ctx = newGift();
    const payment = new MobileMoneyPayment();
    get.mockImplementation(async () => { payment.stop(); return { status: "pending" }; });
    await expect(pay(ctx, payment)).rejects.toThrow(/not finished yet/);
    // A new form for the same gift.
    get.mockReset();
    answer({ status: "complete" });
    const token = await pay(ctx);
    expect(starts()).toHaveLength(1);
    expect(token.id).toBe(starts()[0].id);
  });

  it("keeps waiting for the same prompt, but asks a corrected phone number again", async () => {
    const ctx = newGift();
    MobileMoneyPayment.maxWaitMs = -1;
    await expect(pay(ctx)).rejects.toThrow(/not finished yet/);
    MobileMoneyPayment.maxWaitMs = 60000;
    answer({ status: "pending" }, { status: "complete" });
    await pay(ctx);
    expect(starts()).toHaveLength(1);

    const other = newGift();
    MobileMoneyPayment.maxWaitMs = -1;
    await expect(pay(other)).rejects.toThrow();
    MobileMoneyPayment.maxWaitMs = 60000;
    answer({ status: "pending" }, { status: "complete" });
    await pay(other, undefined, { ...entry, phone: "0763456780" });
    expect(starts()).toHaveLength(3);
  });

  it("uses a paid gift again only until it is recorded", async () => {
    const ctx = newGift();
    answer({ status: "complete" });
    const first = await pay(ctx);
    // The charge request was lost, so the gift is not recorded.
    answer({ status: "complete", used: false });
    expect((await pay(ctx)).id).toBe(first.id);
    // Recorded: the same gift again is a second gift.
    answer({ status: "complete", used: true }, { status: "complete" });
    expect((await pay(ctx)).id).not.toBe(first.id);
    expect(starts()).toHaveLength(2);
  });

  it("asks about a start whose answer was lost, and forgets one the Api refused", async () => {
    const ctx = newGift();
    post.mockRejectedValueOnce(new Error("Failed to fetch"));
    await expect(pay(ctx)).rejects.toThrow(/could not be started/);
    answer({ status: "complete" });
    expect((await pay(ctx)).id).toBe(starts()[0].id);

    const refused = newGift();
    post.mockRejectedValueOnce(new Error(JSON.stringify({ error: "Too many requests." })));
    await expect(pay(refused)).rejects.toThrow("Too many requests.");
    answer({ status: "complete" });
    await pay(refused);
    expect(starts()).toHaveLength(3);
  });

  it("a registration's payment is not carried over to another sign-up form", async () => {
    const ctx = newGift({ funds: [] });
    const payment = new MobileMoneyPayment();
    answer({ status: "complete" });
    const first = await pay(ctx, payment);
    expect(starts()[0].purpose).toBe("registration");
    answer({ status: "complete" });
    expect((await pay(ctx, payment)).id).toBe(first.id);
    answer({ status: "complete" });
    expect((await pay(ctx)).id).not.toBe(first.id);
  });
});
