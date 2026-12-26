import axios from "axios";
import { ITextingProvider, TextingProviderConfig, TextingSendResult, ProviderCapabilities, SubscriberResult, ListsResult } from "../../interfaces.js";
import { getCallingCode, toInternationalNumber } from "../../phone.js";

const TIMEOUT_MS = 15000;
const DEFAULT_BASE_URL = "https://graph.facebook.com/v26.0";
const CACHE_MS = 5 * 60 * 1000;
const PARALLEL = 10;
const MAX_BODY = 1024; // Meta's limit on a template body
const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/g;
// Reminders end with this; the starter templates already say it.
const STOP_SUFFIX = /\s*Reply STOP to opt out\.?$/i;

export interface WhatsAppTemplate {
  id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  body: string;
  rejectedReason?: string;
}

export interface WhatsAppNumber {
  displayNumber: string;
  verifiedName: string;
  /** Meta only sends from a number that is CONNECTED. */
  status: string;
}

/** General templates with one free-text blank, for messages that match none of the church's own templates. */
export type WhatsAppStarter = "notice" | "announcement";

const STARTERS: Record<WhatsAppStarter, { name: string; category: string; example: string; intro: Record<string, string> }> = {
  notice: {
    name: "b1_church_notice",
    category: "UTILITY",
    example: "You are serving at the 9:00 service on Sunday.",
    intro: { en: "Reminder from", fr: "Rappel de la part de", pt_PT: "Lembrete de", sw: "Kikumbusho kutoka" }
  },
  // Meta prices this as marketing, limits how many a person gets, and may reject it.
  announcement: {
    name: "b1_church_announcement",
    category: "MARKETING",
    example: "Join us for the harvest celebration on Sunday at 10:00.",
    intro: { en: "Message from", fr: "Message de la part de", pt_PT: "Mensagem de", sw: "Ujumbe kutoka" }
  }
};
// The reply word stays STOP in every language because that is the word the inbound webhook looks for.
const STOP_LINE: Record<string, string> = {
  en: "Reply STOP to stop these messages.",
  fr: "Répondez STOP pour ne plus recevoir ces messages.",
  pt_PT: "Responda STOP para deixar de receber estas mensagens.",
  sw: "Jibu STOP ili usipokee tena ujumbe huu."
};

interface Account { callingCode: string; templates: WhatsAppTemplate[] }

// Meta's Cloud API with the church's own number: apiKey is the access token, apiSecret the WhatsApp Business Account ID,
// fromNumber the phone number ID. A business can only write first with a template Meta approved, so each message is
// matched to the approved template with the same wording, or else goes in the blank of a starter template.
export class WhatsAppProvider implements ITextingProvider {
  readonly name = "WhatsApp";
  readonly capabilities: ProviderCapabilities = { addSubscriber: false, getLists: false };
  private accounts = new Map<string, { account: Promise<Account>; expires: number }>();

  /** The general templates a church can submit from its settings, and the languages they come in. */
  readonly starters = (Object.keys(STARTERS) as WhatsAppStarter[]).map((key) => ({ key, name: STARTERS[key].name, category: STARTERS[key].category }));
  readonly starterLanguages = Object.keys(STOP_LINE);

  static starterBody(starter: WhatsAppStarter, churchName: string, language: string): string {
    const name = churchName.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
    return `${STARTERS[starter].intro[language]} ${name}: {{1}}\n\n${STOP_LINE[language]}`;
  }

  /** The values that turn a template body into this message, keyed by blank, or null when the wording differs. */
  static matchTemplate(body: string, message: string): Record<string, string> | null {
    const names = [...body.matchAll(PLACEHOLDER)].map((m) => m[1]);
    if (new Set(names).size !== names.length) return null;
    const literals = body.replace(/\r\n/g, "\n").trim().replace(PLACEHOLDER, "\u0000").split("\u0000");
    const text = message.replace(/\r\n/g, "\n").trim();
    if (names.length === 0) return text === literals[0] ? {} : null;
    const last = literals[literals.length - 1];
    if (!text.startsWith(literals[0]) || !text.endsWith(last)) return null;
    const values: Record<string, string> = {};
    let start = literals[0].length;
    for (let i = 0; i < names.length; i++) {
      const isLast = i === names.length - 1;
      const end = isLast ? text.length - last.length : text.indexOf(literals[i + 1], start + 1);
      if (end <= start || !text.slice(start, end).trim()) return null;
      values[names[i]] = text.slice(start, end);
      start = end + literals[i + 1].length;
    }
    return values;
  }

  private baseUrl(config: TextingProviderConfig) {
    return config.baseUrl || DEFAULT_BASE_URL;
  }

  private options(config: TextingProviderConfig) {
    return { timeout: TIMEOUT_MS, headers: { Authorization: `Bearer ${config.apiKey}` } };
  }

  private errorText(error: any): string {
    const e = error.response?.data?.error;
    if (!e) return error.message;
    return `${e.code}: ${e.error_user_msg || e.error_data?.details || e.message || ""}`.trim();
  }

  /** Every template on the account whose blanks are all in the body. Others need media or button values we don't have. */
  async getTemplates(config: TextingProviderConfig): Promise<WhatsAppTemplate[]> {
    const templates: WhatsAppTemplate[] = [];
    let after: string | undefined;
    do {
      const { data } = await axios.get(`${this.baseUrl(config)}/${config.apiSecret}/message_templates`, {
        ...this.options(config),
        params: { fields: "id,name,language,category,status,components,rejected_reason", limit: 100, ...(after ? { after } : {}) }
      });
      for (const t of data?.data || []) {
        const components: any[] = t.components || [];
        const body = components.find((c) => c.type === "BODY")?.text;
        const others = components.filter((c) => c.type !== "BODY");
        const needsMore = others.some((c) => (c.type === "HEADER" && c.format !== "TEXT") || !["HEADER", "FOOTER", "BUTTONS"].includes(c.type) || JSON.stringify(c).includes("{{"));
        if (!body || needsMore || t.category === "AUTHENTICATION") continue;
        const rejectedReason = t.rejected_reason && t.rejected_reason !== "NONE" ? t.rejected_reason : undefined;
        templates.push({ id: t.id, name: t.name, language: t.language, category: t.category, status: t.status, body, ...(rejectedReason ? { rejectedReason } : {}) });
      }
      after = data?.paging?.next ? data.paging.cursors?.after : undefined;
    } while (after);
    return templates;
  }

  /** Sends a starter template to Meta for review, which can take a day. */
  async createStarter(config: TextingProviderConfig, starter: WhatsAppStarter, churchName: string, language: string): Promise<{ success: boolean; status?: string; error?: string }> {
    if (!STARTERS[starter] || !STOP_LINE[language]) return { success: false, error: "Unknown template or language" };
    if (!churchName.trim()) return { success: false, error: "The church needs a name first" };
    try {
      const { data } = await axios.post(`${this.baseUrl(config)}/${config.apiSecret}/message_templates`, {
        name: STARTERS[starter].name,
        language,
        category: STARTERS[starter].category,
        components: [{ type: "BODY", text: WhatsAppProvider.starterBody(starter, churchName, language), example: { body_text: [[STARTERS[starter].example]] } }]
      }, this.options(config));
      this.accounts.clear();
      return { success: true, status: data?.status };
    } catch (error: any) {
      return { success: false, error: this.errorText(error) };
    }
  }

  /** Meta only posts replies to the webhook once the app is subscribed to the account. */
  async subscribeWebhooks(config: TextingProviderConfig): Promise<{ success: boolean; error?: string }> {
    try {
      await axios.post(`${this.baseUrl(config)}/${config.apiSecret}/subscribed_apps`, {}, this.options(config));
      return { success: true };
    } catch (error: any) {
      return { success: false, error: this.errorText(error) };
    }
  }

  async getNumber(config: TextingProviderConfig): Promise<WhatsAppNumber> {
    const { data } = await axios.get(`${this.baseUrl(config)}/${config.fromNumber}`, { ...this.options(config), params: { fields: "display_phone_number,verified_name,status" } });
    return { displayNumber: data?.display_phone_number || "", verifiedName: data?.verified_name || "", status: data?.status || "" };
  }

  /**
   * Turns the number on for sending, which Meta only allows through its API. The PIN must be the number's two-step
   * verification PIN, or becomes it if there is none. Never retry: Meta blocks a number for 72 hours after 10 tries.
   */
  async registerNumber(config: TextingProviderConfig, pin: string): Promise<{ success: boolean; error?: string }> {
    if (typeof pin !== "string" || !/^\d{6}$/.test(pin)) return { success: false, error: "The PIN must be 6 digits" };
    try {
      await axios.post(`${this.baseUrl(config)}/${config.fromNumber}/register`, { messaging_product: "whatsapp", pin }, this.options(config));
      return { success: true };
    } catch (error: any) {
      return { success: false, error: this.errorText(error) };
    }
  }

  // Kept as a promise so messages sent side by side share one lookup.
  private async loadAccount(config: TextingProviderConfig): Promise<Account> {
    const key = [config.baseUrl, config.fromNumber, config.apiSecret, config.apiKey].join("|");
    const cached = this.accounts.get(key);
    if (cached && cached.expires > Date.now()) return cached.account;
    const loading = this.fetchAccount(config);
    this.accounts.set(key, { account: loading, expires: Date.now() + CACHE_MS });
    loading.catch(() => { if (this.accounts.get(key)?.account === loading) this.accounts.delete(key); });
    return loading;
  }

  private async fetchAccount(config: TextingProviderConfig): Promise<Account> {
    const [phone, templates] = await Promise.all([
      axios.get(`${this.baseUrl(config)}/${config.fromNumber}`, { ...this.options(config), params: { fields: "display_phone_number" } }),
      this.getTemplates(config)
    ]);
    return {
      callingCode: getCallingCode(phone.data?.display_phone_number || ""),
      templates: templates.filter((t) => t.status === "APPROVED")
    };
  }

  private pickTemplate(account: Account, config: TextingProviderConfig, message: string): { template: WhatsAppTemplate; values: Record<string, string> } | { error: string } {
    const plain = message.replace(STOP_SUFFIX, "").trim();
    let best: { template: WhatsAppTemplate; values: Record<string, string>; fixed: number } | undefined;
    for (const template of account.templates) {
      const values = WhatsAppProvider.matchTemplate(template.body, message) || WhatsAppProvider.matchTemplate(template.body, plain);
      // When several fit, the one with the most wording in common is the one that was meant.
      const fixed = template.body.replace(PLACEHOLDER, "").length;
      if (values && (!best || fixed > best.fixed)) best = { template, values, fixed };
    }
    if (best) return best;

    const find = (starter: WhatsAppStarter) => account.templates.find((t) => t.name === STARTERS[starter].name && [...t.body.matchAll(PLACEHOLDER)].length === 1);
    // A reminder may go out as an announcement, but Meta doesn't allow the reverse.
    const template = (config.purpose === "notice" && find("notice")) || find("announcement");
    if (!template) return { error: "No approved WhatsApp template fits this message" };
    const [intro] = template.body.split("{{");
    // Reminders start with the church name, and so does the template.
    const colon = plain.indexOf(": ") + 2;
    const text = colon > 2 && intro.endsWith(" " + plain.slice(0, colon)) ? plain.slice(colon) : plain;
    const blank = [...template.body.matchAll(PLACEHOLDER)][0][1];
    return { template, values: { [blank]: text } };
  }

  async sendMessage(config: TextingProviderConfig, to: string, message: string): Promise<TextingSendResult> {
    try {
      const account = await this.loadAccount(config);
      const picked = this.pickTemplate(account, config, message);
      if ("error" in picked) return { success: false, error: picked.error };
      const { template, values } = picked;
      // Meta refuses line breaks, tabs and long runs of spaces inside a blank.
      const blanks = Object.keys(values).map((name) => ({ name, text: values[name].replace(/\s+/g, " ").trim() }));
      const length = template.body.replace(PLACEHOLDER, "").length + blanks.reduce((sum, b) => sum + b.text.length, 0);
      if (length > MAX_BODY) return { success: false, error: `Message is ${length - MAX_BODY} characters too long for WhatsApp` };

      const positional = blanks.every((b) => /^\d+$/.test(b.name));
      if (positional) blanks.sort((a, b) => Number(a.name) - Number(b.name));
      const parameters = blanks.map((b) => ({ type: "text", ...(positional ? {} : { parameter_name: b.name }), text: b.text }));
      const { data } = await axios.post(`${this.baseUrl(config)}/${config.fromNumber}/messages`, {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toInternationalNumber(to, account.callingCode),
        type: "template",
        template: { name: template.name, language: { code: template.language }, ...(parameters.length ? { components: [{ type: "body", parameters }] } : {}) }
      }, this.options(config));
      return { success: true, providerMessageId: data?.messages?.[0]?.id };
    } catch (error: any) {
      return { success: false, error: this.errorText(error) };
    }
  }

  // Meta has no bulk endpoint, so each recipient is its own request.
  async sendBulk(config: TextingProviderConfig, recipients: string[], message: string): Promise<TextingSendResult[]> {
    const results: TextingSendResult[] = [];
    for (let i = 0; i < recipients.length; i += PARALLEL) {
      results.push(...(await Promise.all(recipients.slice(i, i + PARALLEL).map((to) => this.sendMessage(config, to, message)))));
    }
    return results;
  }

  async validateCredentials(config: TextingProviderConfig): Promise<boolean> {
    if (!config.apiKey || !config.apiSecret || !config.fromNumber) return false;
    try {
      this.accounts.clear();
      await this.loadAccount(config);
      return true;
    } catch {
      return false;
    }
  }

  async addSubscriber(): Promise<SubscriberResult> {
    return { success: false, error: "WhatsApp does not support subscriber management" };
  }

  async getLists(): Promise<ListsResult> {
    return { success: false, error: "WhatsApp does not support lists" };
  }
}
