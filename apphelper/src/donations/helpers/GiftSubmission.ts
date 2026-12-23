import { ApiHelper } from "@churchapps/helpers";

interface GiftAnswer { error?: string; uncertain?: boolean }

// Sends a gift with a key for this press of Give. If the answer is lost, or says the gift may have gone through, pressing
// Give again for the same gift sends the same key, and the Api charges only once. A clear answer ends the attempt.
export class GiftSubmission {
  // Outlives the form, so closing and reopening it does not forget a gift that is still in doubt.
  private static open = new Map<string, string>();

  static async post(endpoint: "/donate/charge" | "/donate/subscribe", body: any): Promise<any> {
    const gift = this.describe(endpoint, body);
    const idempotencyKey = this.open.get(gift) || this.newKey();
    this.open.set(gift, idempotencyKey);
    try {
      const result = await ApiHelper.post(endpoint, { ...body, idempotencyKey }, "GivingApi");
      this.open.delete(gift);
      return result;
    } catch (e: any) {
      const answer = this.readAnswer(e);
      if (!answer?.error) throw e;
      if (!answer.uncertain) this.open.delete(gift);
      throw new Error(answer.error);
    }
  }

  // The payment method is left out: a new card token is made on every press, and switching cards must not charge twice.
  private static describe(endpoint: string, body: any): string {
    const { gatewayId, churchId, amount, funds, person, interval } = body;
    return JSON.stringify([
      endpoint, gatewayId, churchId, amount, (funds || []).map((f: any) => [f.id, f.amount]), person?.id, person?.email, interval
    ]);
  }

  // ApiHelper throws the Api's JSON body as the message. Anything else (offline, a timeout page) is no answer at all.
  private static readAnswer(e: any): GiftAnswer | null {
    try {
      const answer = JSON.parse(e?.message);
      return typeof answer?.error === "string" ? answer : null;
    } catch {
      return null;
    }
  }

  private static newKey(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  }
}
