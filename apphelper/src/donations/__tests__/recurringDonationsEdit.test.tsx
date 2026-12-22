import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@churchapps/helpers", async (orig) => {
  const actual: any = await orig();
  return { ...actual, ApiHelper: { ...actual.ApiHelper, post } };
});

import { RecurringDonationsEdit } from "../components/RecurringDonationsEdit";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const methods: any[] = [
  { id: "pm_first", type: "card", name: "visa", last4: "1111" },
  { id: "pm_second", type: "card", name: "visa", last4: "2222" },
  { id: "ba_1", type: "bank", name: "Bank", last4: "3333" }
];

async function render(sub: any) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => {
    createRoot(container).render(<RecurringDonationsEdit subscriptionUpdated={vi.fn()} customerId="cus_1" paymentMethods={methods} editSubscription={{ id: "sub_1", plan: { interval: "month", interval_count: 1 }, ...sub }} />);
  });
  return container;
}

async function choose(container: HTMLElement, name: string, value: string) {
  const input = container.querySelector(`input[name='${name}']`) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function save(container: HTMLElement) {
  const button = Array.from(container.querySelectorAll("button")).find((b) => b.getAttribute("aria-label") === "save-button" || b.textContent === "Save") as HTMLElement;
  await act(async () => { button.click(); });
  return post.mock.calls[0][1][0];
}

describe("Editing a recurring gift", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    post.mockReset().mockResolvedValue([]);
  });

  it("keeps the payment method when only the frequency changes", async () => {
    const container = await render({ default_payment_method: "pm_second" });
    await choose(container, "interval", "one_week");
    const sent = await save(container);
    expect(sent.default_payment_method).toBe("pm_second");
    expect(sent.plan).toMatchObject({ interval: "week", interval_count: 1 });
  });

  it("sends the chosen bank account as the default payment method", async () => {
    const container = await render({ default_payment_method: "pm_second" });
    await choose(container, "method", "ba_1");
    expect((await save(container)).default_payment_method).toBe("ba_1");
  });
});
