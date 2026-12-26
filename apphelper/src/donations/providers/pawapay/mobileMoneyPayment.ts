import { ApiHelper } from "@churchapps/helpers";
import { Locale } from "../../helpers";
import type { ChargeContext, PaymentToken } from "../types";

export interface MobileNetwork {
  code: string;
  name: string;
  country: string;
  countryName: string;
  prefix: string;
  // PREAUTH networks want a code the donor gets by USSD; REDIRECT_AUTH ones are approved in the network's own app or page.
  authType: "PROVIDER_AUTH" | "PREAUTH" | "REDIRECT_AUTH";
  decimals: 0 | 2;
  min: number;
  max: number;
  available: boolean;
  instructions: Record<string, string[]>;
}

export interface MobilePaymentStatus {
  status: "pending" | "complete" | "failed";
  error?: string;
  used?: boolean;
  pass?: string;
  authorizationUrl?: string;
}

export interface MobilePaymentEntry {
  network: string;
  phone: string;
  code?: string;
}

interface OpenPayment { id: string; phone: string; network: string }

// Payments whose gift is not recorded yet. A gift outlives its form, so closing and reopening it does not ask for the money twice.
const openGifts = new Map<string, OpenPayment>();

// crypto.randomUUID only exists on https pages.
const newId = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

export function buildPawaPayBody(ctx: ChargeContext, token: PaymentToken): any {
  return {
    provider: "pawapay",
    gatewayId: ctx.gatewayId,
    churchId: ctx.churchId,
    amount: ctx.amount,
    currency: ctx.currency,
    funds: ctx.funds,
    person: ctx.person,
    notes: ctx.notes || "",
    anonymous: ctx.anonymous,
    church: ctx.church,
    type: token.type,
    id: token.id
  };
}

// Asks the donor's phone for the money and waits until they approve it.
export class MobileMoneyPayment {
  static pollMs = 2000;
  static maxWaitMs = 15 * 60 * 1000;

  // A registration's payment belongs to one form: once that sign-up is done, the same amount is a new payment.
  private openHere = new Map<string, OpenPayment>();
  private stopped = false;
  private wake = () => {};

  static async loadNetworks(churchId: string, gatewayId?: string): Promise<MobileNetwork[]> {
    const data: any = await ApiHelper.get(`/donate/mobile-money/networks/${churchId}?gatewayId=${encodeURIComponent(gatewayId || "")}`, "GivingApi");
    return Array.isArray(data?.networks) ? data.networks : [];
  }

  stop() {
    this.stopped = true;
    this.wake();
  }

  async pay(ctx: ChargeContext, entry: MobilePaymentEntry, onStatus: (status: MobilePaymentStatus) => void): Promise<PaymentToken> {
    this.stopped = false;
    const isGift = (ctx.funds || []).length > 0;
    const open = isGift ? openGifts : this.openHere;
    const key = JSON.stringify([ctx.churchId, ctx.gatewayId, ctx.amount, (ctx.funds || []).map((f) => [f.id, f.amount]), ctx.person?.id, ctx.person?.email]);

    // An earlier press of Give may have been paid after the donor stopped waiting.
    const earlier = open.get(key);
    let id = "";
    if (earlier) {
      const status = await this.check(ctx, earlier.id);
      const samePhone = earlier.phone === entry.phone && earlier.network === entry.network;
      if (status.status === "complete" && !status.used) return this.toToken(earlier.id, status);
      if (status.status === "pending" && samePhone) id = earlier.id;
      else open.delete(key);
    }

    if (!id) {
      id = newId();
      open.set(key, { id, phone: entry.phone, network: entry.network });
      const started = await this.start(ctx, id, isGift, entry);
      // Without an answer the prompt may still be on its way, so the id stays and the next press asks about it.
      if (started.error && !started.unanswered) open.delete(key);
      if (started.error) throw new Error(started.error);
    }

    onStatus({ status: "pending" });
    const until = Date.now() + MobileMoneyPayment.maxWaitMs;
    while (!this.stopped && Date.now() < until) {
      const status = await this.check(ctx, id);
      if (this.stopped) break;
      if (status.status === "complete") return this.toToken(id, status);
      if (status.status === "failed") {
        open.delete(key);
        throw new Error(status.error || Locale.label("donation.mobileMoney.failed", "The payment did not go through. Please try again."));
      }
      onStatus(status);
      await new Promise<void>((resolve) => {
        this.wake = resolve;
        setTimeout(resolve, MobileMoneyPayment.pollMs);
      });
    }
    throw new Error(Locale.label("donation.mobileMoney.stopped", "The payment is not finished yet. If you approve it on your phone, press the button again with the same details to finish."));
  }

  private async start(ctx: ChargeContext, id: string, isGift: boolean, entry: MobilePaymentEntry): Promise<{ error?: string; unanswered?: boolean }> {
    const failed = Locale.label("donation.mobileMoney.startFailed", "The payment could not be started. Please try again.");
    try {
      const started: MobilePaymentStatus = await ApiHelper.post("/donate/mobile-money/start", {
        id,
        churchId: ctx.churchId,
        gatewayId: ctx.gatewayId,
        purpose: isGift ? "gift" : "registration",
        amount: ctx.amount,
        funds: ctx.funds,
        person: ctx.person,
        notes: ctx.notes,
        anonymous: ctx.anonymous,
        returnUrl: typeof window !== "undefined" ? window.location.href : undefined,
        captchaPass: ctx.captchaPass || undefined,
        ...entry
      }, "GivingApi");
      return started.status === "failed" ? { error: started.error || failed } : {};
    } catch (e: any) {
      // The Api rejects with its JSON body as the message; anything else is no answer.
      try {
        return { error: JSON.parse(e?.message).error || failed };
      } catch {
        return { error: failed, unanswered: true };
      }
    }
  }

  // A page that lost its connection for a moment keeps waiting.
  private async check(ctx: ChargeContext, id: string): Promise<MobilePaymentStatus> {
    try {
      const status: any = await ApiHelper.get(`/donate/mobile-money/status/${ctx.churchId}/${id}?gatewayId=${encodeURIComponent(ctx.gatewayId || "")}`, "GivingApi");
      return ["complete", "failed"].includes(status?.status) ? status : { status: "pending", authorizationUrl: status?.authorizationUrl };
    } catch {
      return { status: "pending" };
    }
  }

  private toToken(id: string, status: MobilePaymentStatus): PaymentToken {
    return { id, type: "mobile", captchaPass: status.pass };
  }
}
