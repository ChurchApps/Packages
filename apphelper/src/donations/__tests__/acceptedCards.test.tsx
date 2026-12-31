import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiHelper } from "@churchapps/helpers";

vi.mock("react-google-recaptcha", () => ({ default: () => null }));
vi.mock("@stripe/stripe-js", () => ({ loadStripe: () => Promise.resolve({}) }));
vi.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }: any) => children,
  CardElement: () => null,
  CardNumberElement: () => <div data-testid="stripe-card-number" />,
  CardExpiryElement: () => null,
  CardCvcElement: () => null,
  ExpressCheckoutElement: () => null,
  useElements: () => null,
  useStripe: () => null
}));

import { AcceptedCards } from "../components/AcceptedCards";
import { KingdomFundingTokenForm } from "../providers/kingdomfunding/KingdomFundingTokenForm";
import { NonAuthDonationInner } from "../providers/stripe/NonAuthDonationInner";
import { StripeProvider } from "../providers/stripe/StripeProvider";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const mount = async (element: React.ReactElement) => {
  await act(async () => { root.render(element); });
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
};

const row = () => container.querySelector("[data-testid='accepted-cards']");

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.spyOn(ApiHelper, "get").mockImplementation((async (path: string) => {
    if (path.startsWith("/funds/")) return [{ id: "FUN1", name: "General Fund" }];
    if (path.startsWith("/donate/gateways/")) return { gateways: [{ id: "GAT1", provider: "stripe", publicKey: "pk_test", currency: "usd" }] };
    return {};
  }) as any);
  vi.spyOn(ApiHelper, "post").mockResolvedValue({ calculatedFee: 0 });
  vi.spyOn(ApiHelper, "postAnonymous").mockResolvedValue({});
});

afterEach(() => {
  act(() => { root.unmount(); });
  container.remove();
  vi.restoreAllMocks();
});

describe("Accepted card logos on the giving form", () => {
  it("names the row and shows the four card brands in order", async () => {
    await mount(<AcceptedCards />);
    expect(row()?.getAttribute("role")).toBe("group");
    expect(row()?.getAttribute("aria-label")).toBe("Accepted cards");
    const names = Array.from(row()!.querySelectorAll("svg[role='img']")).map((el) => el.getAttribute("aria-label"));
    expect(names).toEqual(["Visa", "Mastercard", "American Express", "Discover"]);
  });

  it("shows under the Kingdom Funding card fields", async () => {
    await mount(<KingdomFundingTokenForm tokenizationKey="pub" paymentMethod="card" />);
    expect(container.querySelector("#kf-ccnumber")).not.toBeNull();
    expect(row()).not.toBeNull();
  });

  it("stays off the Kingdom Funding bank fields", async () => {
    await mount(<KingdomFundingTokenForm tokenizationKey="pub" paymentMethod="ach" />);
    expect(container.querySelector("#kf-checkaccount")).not.toBeNull();
    expect(row()).toBeNull();
  });

  it("shows on the Stripe card entry for signed-in donors", async () => {
    const Entry = StripeProvider.MemberEntry!;
    await mount(<Entry gateway={{ id: "GAT1", provider: "stripe", publicKey: "pk_test" } as any} getContext={() => ({}) as any} />);
    expect(row()).not.toBeNull();
  });

  it("shows under the Stripe guest card fields", async () => {
    await mount(<NonAuthDonationInner churchId="CHU1" recaptchaSiteKey="" paymentType="card" />);
    expect(container.querySelector("[data-testid='stripe-card-number']")).not.toBeNull();
    expect(row()).not.toBeNull();
  });

  it("stays off the Stripe guest bank form", async () => {
    await mount(<NonAuthDonationInner churchId="CHU1" recaptchaSiteKey="" paymentType="bank" />);
    expect(container.textContent).toContain("Financial Connections");
    expect(row()).toBeNull();
  });
});
