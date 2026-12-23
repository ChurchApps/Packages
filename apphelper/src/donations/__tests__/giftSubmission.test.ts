import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@churchapps/helpers", () => ({ ApiHelper: { post: (...args: any[]) => post(...args) } }));

const { GiftSubmission } = await import("../helpers/GiftSubmission");

let amount = 10;
const gift = (extra: object = {}) => ({ provider: "stripe", gatewayId: "GAT1", churchId: "CHU1", id: "pm_1", amount, funds: [{ id: "F1", amount }], person: { id: "P1", email: "d@example.com" }, ...extra });
const keys = () => post.mock.calls.map((c) => c[1].idempotencyKey);
const give = (extra?: object) => GiftSubmission.post("/donate/charge", gift(extra)).catch((e) => e);

describe("GiftSubmission", () => {
  beforeEach(() => {
    post.mockReset().mockResolvedValue({ status: "succeeded" });
    amount++;
  });

  it("keeps the key when the answer was lost, even with a new card token", async () => {
    post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await give()).toBeInstanceOf(TypeError);
    await give({ id: "pm_2", type: "bank" });
    expect(keys()[0]).toMatch(/^[0-9a-f]{32}$/);
    expect(keys()[1]).toBe(keys()[0]);
  });

  it("keeps the key while the Api says the gift may have gone through, and shows why", async () => {
    post.mockRejectedValueOnce(new Error(JSON.stringify({ error: "Please check first.", uncertain: true })));
    expect((await give()).message).toBe("Please check first.");
    await give();
    expect(keys()[1]).toBe(keys()[0]);
  });

  it("keeps the key on a gateway timeout page", async () => {
    post.mockRejectedValueOnce(new Error(JSON.stringify({ message: "Endpoint request timed out" })));
    await give();
    await give();
    expect(keys()[1]).toBe(keys()[0]);
  });

  it("starts over after a decline or a finished gift", async () => {
    post.mockRejectedValueOnce(new Error(JSON.stringify({ error: "Card declined" })));
    expect((await give()).message).toBe("Card declined");
    await give();
    await give();
    expect(new Set(keys()).size).toBe(3);
  });

  it("does not share a key between different gifts", async () => {
    post.mockRejectedValue(new TypeError("Failed to fetch"));
    await give();
    await give({ amount: 999 });
    await give({ person: { id: "P2", email: "e@example.com" } });
    expect(new Set(keys()).size).toBe(3);
  });
});
