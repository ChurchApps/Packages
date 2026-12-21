import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiHelper } from "@churchapps/helpers";

// The NMI Collect.js iframe form is not under test here.
vi.mock("../KingdomFundingTokenForm", () => ({ KingdomFundingTokenForm: () => null }));
vi.mock("react-google-recaptcha", () => ({ default: () => null }));

const { KingdomFundingNonAuthDonationInner } = await import("../KingdomFundingNonAuthDonationInner");

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// A Kingdom Funding church that makes donors cover the fee: card gifts carry 3.40 on $100, bank gifts 1.00.
let container: HTMLDivElement | null = null;
let root: Root | null = null;
let feePost: ReturnType<typeof vi.spyOn>;

const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); }); };

const mount = async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root!.render(<KingdomFundingNonAuthDonationInner churchId="CHU1" recaptchaSiteKey="" />); });
  await flush();
};

const click = async (label: string) => {
  await act(async () => { container!.querySelector<HTMLButtonElement>(`button[aria-label='${label}']`)!.click(); });
  await flush();
};

const feeBodies = () => feePost.mock.calls.filter(([path]) => String(path).startsWith("/donate/fee")).map(([, body]) => body as Record<string, unknown>);

beforeEach(() => {
  window.history.pushState({}, "", "/donate?fundId=FUN1&amount=100");
  vi.spyOn(ApiHelper, "get").mockImplementation((async (path: string) => {
    if (path.startsWith("/funds/")) return [{ id: "FUN1", name: "General Fund" }];
    if (path.startsWith("/donate/gateways/")) return { gateways: [{ id: "GAT1", provider: "kingdomfunding", publicKey: "pub", payFees: true }] };
    return {};
  }) as any);
  feePost = vi.spyOn(ApiHelper, "post").mockImplementation((async (path: string, body: any) => {
    if (path.startsWith("/donate/fee")) return { calculatedFee: body?.type === "ach" ? 1 : 3.4 };
    return {};
  }) as any);
});

afterEach(() => {
  if (root) act(() => { root!.unmount(); });
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

describe("Kingdom Funding public giving form fee by payment method", () => {
  it("asks for the ACH fee and updates the total when the donor picks Bank", async () => {
    await mount();
    expect(container!.textContent).toContain("fees of $3.40");

    await click("pay-bank");
    expect(feeBodies().at(-1)).toMatchObject({ amount: 100, provider: "kingdomfunding", type: "ach" });
    expect(container!.textContent).toContain("fees of $1.00");
    expect(container!.textContent).toContain("Total Donation Amount: $101.00");
  });

  it("goes back to the card fee when the donor switches back to Card", async () => {
    await mount();
    await click("pay-bank");
    await click("pay-card");
    expect(feeBodies().at(-1)).not.toHaveProperty("type");
    expect(container!.textContent).toContain("fees of $3.40");
    expect(container!.textContent).toContain("Total Donation Amount: $103.40");
  });
});
