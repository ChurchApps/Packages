import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../public/locales/en.json";

const { post, stripe } = vi.hoisted(() => ({
  post: vi.fn(),
  stripe: { collectBankAccountForSetup: vi.fn(), confirmUsBankAccountSetup: vi.fn() }
}));
vi.mock("@churchapps/helpers", async (orig) => {
  const actual: any = await orig();
  return { ...actual, ApiHelper: { ...actual.ApiHelper, post } };
});
vi.mock("@stripe/react-stripe-js", async (orig) => ({ ...(await orig() as any), useStripe: () => stripe }));

import { BankForm } from "../providers/stripe/BankForm";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function connectBank(setupIntent: any) {
  stripe.confirmUsBankAccountSetup.mockResolvedValue({ setupIntent });
  const container = document.createElement("div");
  document.body.appendChild(container);
  const updateList = vi.fn();
  const person: any = { id: "P1", name: { display: "Donald Clark" }, contactInfo: { email: "donald@example.com" } };
  await act(async () => {
    createRoot(container).render(<BankForm bank={{} as any} showVerifyForm={false} customerId="cus_1" person={person} setMode={vi.fn()} deletePayment={vi.fn()} updateList={updateList} />);
  });
  const connect = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Connect Bank Account") as HTMLElement;
  await act(async () => { connect.click(); });
  return updateList;
}

describe("Adding a bank account", () => {
  beforeEach(() => {
    post.mockReset().mockResolvedValue({ clientSecret: "seti_secret" });
    stripe.collectBankAccountForSetup.mockReset().mockResolvedValue({ setupIntent: { payment_method: "pm_1" } });
  });

  it("says the account is not ready and how to confirm it when Stripe needs a small deposit verified", async () => {
    const updateList = await connectBank({ status: "requires_action", next_action: { type: "verify_with_microdeposits" } });
    expect(updateList).toHaveBeenCalledTimes(1);
    const message = updateList.mock.calls[0][0];
    expect(message).not.toMatch(/added/i);
    expect(message).toMatch(/not ready/i);
    expect(message).toMatch(/email/i);
    expect(message).toBe(en.donation.bankForm.microDeposits);
  });

  it("says the account was added when Stripe verified it on the spot", async () => {
    const updateList = await connectBank({ status: "succeeded" });
    expect(updateList.mock.calls[0][0]).toBe(en.donation.bankForm.added);
  });
});
