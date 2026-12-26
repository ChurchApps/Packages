import ReactGA from "react-ga4";
import { CommonEnvironmentHelper, UserHelper } from "@churchapps/helpers";

export class AnalyticsHelper {

  // Invite and sign-in links carry a token in the address, and Google Analytics records the address on its own.
  private static hasTokenInUrl = () => /[?#&](jwt|auth)=[^&#]/.test(window.location.search + window.location.hash);

  static init = () => {
    if (CommonEnvironmentHelper.GoogleAnalyticsTag !== "" && typeof(window) !== "undefined" && !this.hasTokenInUrl()) {
      try {
        ReactGA.initialize([{ trackingId: CommonEnvironmentHelper.GoogleAnalyticsTag }]);
        AnalyticsHelper.logPageView();
      } catch (error) {
        console.warn("Analytics initialization failed:", error);
      }
    }
  };

  static logPageView = () => {
    if (CommonEnvironmentHelper.GoogleAnalyticsTag !== "" && typeof(window) !== "undefined" && !this.hasTokenInUrl()) {
      // init was skipped if the app opened on a link with a token; it logs this view itself.
      if (!ReactGA.isInitialized) { this.init(); return; }
      try {
        this.setChurchKey();
        ReactGA.send({ hitType: "pageview", page: window.location.pathname + window.location.search });
      } catch (error) {
        console.warn("Analytics page view logging failed:", error);
      }
    }
  };

  static logEvent = (category: string, action: string, label?:string) => {
    if (CommonEnvironmentHelper.GoogleAnalyticsTag !== "" && typeof(window) !== "undefined") {
      try {
        this.setChurchKey();
        ReactGA.event({ category, action, label });
      } catch (error) {
        console.warn("Analytics event logging failed:", error);
      }
    }
  };

  private static setChurchKey = () => {
    const churchKey = UserHelper?.currentUserChurch?.church?.subDomain;
    if (churchKey) ReactGA.set({ church_key: churchKey });
  };

}
