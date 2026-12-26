import { ITextingProvider, ProviderInfo } from "../interfaces.js";
import { TextInChurchProvider } from "./textInChurch/index.js";
import { ClearstreamProvider } from "./clearstream/index.js";
import { MutualMinistryProvider } from "./mutualMinistry/index.js";
import { MinistryStuffProvider } from "./ministryStuff/index.js";
import { NaloProvider } from "./nalo/index.js";
import { TwilioProvider } from "./twilio/index.js";
import { WhatsAppProvider } from "./whatsApp/index.js";

const providers = new Map<string, ITextingProvider>();

// Register built-in providers
providers.set("textinchurch", new TextInChurchProvider());
providers.set("clearstream", new ClearstreamProvider());
providers.set("mutualministry", new MutualMinistryProvider());
providers.set("ministrystuff", new MinistryStuffProvider());
providers.set("nalo", new NaloProvider());
providers.set("twilio", new TwilioProvider());
providers.set("whatsapp", new WhatsAppProvider());

const providerMeta: Record<string, Omit<ProviderInfo, "id">> = {
  clearstream: {
    name: "Clearstream",
    requiresApiKey: true,
    requiresSecret: false,
    settingsUrl: "https://app.clearstream.io/settings/api/keys",
    helpText: "Create an API Key in your Clearstream Account Settings under API Keys."
  },
  textinchurch: {
    name: "Text In Church",
    requiresApiKey: true,
    requiresSecret: false,
    settingsUrl: "https://textinchurch.com/support",
    helpText: "Visit Text In Church Support to request developer API access. Once approved, create an API Key in your Account Settings > Developer API section."
  },
  mutualministry: {
    name: "Mutual Ministry",
    requiresApiKey: false,
    requiresSecret: false,
    settingsUrl: "",
    helpText: "Uses AWS End User Messaging for SMS delivery. No API keys required - authentication is handled via AWS IAM roles. Requires a Mutual Ministry texting subscription with available credits."
  },
  ministrystuff: {
    name: "MinistryStuff",
    requiresApiKey: false,
    requiresSecret: false,
    settingsUrl: "https://ministrystuff.org",
    helpText: "Flat-rate monthly texting credits. No API key needed - your MinistryStuff subscription is linked to your church automatically."
  },
  nalo: {
    name: "Nalo Solutions",
    requiresApiKey: true,
    requiresSecret: false,
    settingsUrl: "https://www.nalosolutions.com",
    helpText: "Ghana SMS gateway. Enter the auth key from your Nalo account and a sender ID that Nalo has approved for your account."
  },
  twilio: {
    name: "Twilio",
    requiresApiKey: true,
    requiresSecret: true,
    settingsUrl: "https://console.twilio.com",
    helpText: "Enter the Account SID and Auth Token from your Twilio Console and a Twilio phone number (or Messaging Service SID) registered for A2P 10DLC."
  },
  whatsapp: {
    name: "WhatsApp",
    requiresApiKey: true,
    requiresSecret: true,
    settingsUrl: "https://business.facebook.com/wa/manage/home/",
    helpText: "Enter a permanent access token, the WhatsApp Business Account ID and the phone number ID from your church's own Meta business account. Messages go out as templates that Meta has approved."
  }
};

export function getProvider(providerName: string): ITextingProvider {
  const provider = providers.get(providerName.toLowerCase());
  if (!provider) {
    throw new Error(`Unsupported texting provider: ${providerName}. Available: ${getSupportedProviders().join(", ")}`);
  }
  return provider;
}

export function getSupportedProviders(): string[] {
  return Array.from(providers.keys());
}

export function registerProvider(name: string, provider: ITextingProvider): void {
  providers.set(name.toLowerCase(), provider);
}

export function isProviderAvailable(providerName: string): boolean {
  return providers.has(providerName.toLowerCase());
}

export function getProviderInfo(): ProviderInfo[] {
  return Array.from(providers.keys()).map((id) => ({
    id,
    ...(providerMeta[id] || { name: providers.get(id)!.name, requiresApiKey: true, requiresSecret: false, settingsUrl: "", helpText: "" })
  }));
}
