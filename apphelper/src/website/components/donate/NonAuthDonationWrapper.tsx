"use client";

import { useState } from "react";
import { NonAuthDonation } from "../../../donations";
import { EnvironmentHelper } from "../../helpers";
import type { PaperProps } from "@mui/material/Paper";
import { Box, Typography } from "@mui/material";
import { Locale } from "../../../helpers/Locale";

interface Props {
  churchId?: string;
  mainContainerCssProps?: PaperProps;
  showHeader?: boolean;
  recaptchaSiteKey?: string;
  churchLogo?: string;
  allowSingleGift?: boolean;
  allowRecurring?: boolean;
  showFundSelector?: boolean;
  allowedFundIds?: string[];
  defaultFundId?: string;
}

export const NonAuthDonationWrapper: React.FC<Props> = (props) => {
  const [initialized, setInitialized] = useState(false);
  const [siteKey, setSiteKey] = useState<string>("");

  // Initialize on mount, not in useEffect to ensure it happens before child renders
  if (typeof window !== "undefined" && !initialized) {
    EnvironmentHelper.init();
    // Access env var only on client to avoid SSR/hydration issues
    setSiteKey(props.recaptchaSiteKey || process.env.NEXT_PUBLIC_GOOGLE_RECAPTCHA_SITE_KEY || "");
    setInitialized(true);
  }

  // Don't render until initialized to avoid API errors
  if (!initialized) return null;

  // Same flag the guest donation forms honour to skip the captcha (dev/test).
  const bypassRecaptcha = typeof process !== "undefined" && process.env?.NEXT_PUBLIC_BYPASS_RECAPTCHA === "true";

  if (!siteKey && !bypassRecaptcha) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">
          {Locale.label("websiteElement.donation.missingCaptchaKey", "Unable to load donation form: reCAPTCHA site key is missing")}
        </Typography>
      </Box>
    );
  }

  return <NonAuthDonation {...props} churchId={props.churchId || ""} recaptchaSiteKey={siteKey} />;
};
