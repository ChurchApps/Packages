/** @churchapps/texting - SMS texting provider abstraction for ChurchApps */

// Injected from package.json by tsup at build time so it can't drift
declare const __PACKAGE_VERSION__: string;
export const VERSION = __PACKAGE_VERSION__;

export * from "./interfaces.js";

export {
  getProvider,
  getSupportedProviders,
  registerProvider,
  isProviderAvailable,
  getProviderInfo
} from "./providers/index.js";

export { TextInChurchProvider } from "./providers/textInChurch/index.js";
export { ClearstreamProvider } from "./providers/clearstream/index.js";
export { MutualMinistryProvider } from "./providers/mutualMinistry/index.js";
export { NaloProvider } from "./providers/nalo/index.js";
export { TwilioProvider } from "./providers/twilio/index.js";
export { WhatsAppProvider } from "./providers/whatsApp/index.js";
export type { WhatsAppTemplate, WhatsAppStarter } from "./providers/whatsApp/index.js";
export { getLocalForms } from "./phone.js";
