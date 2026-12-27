"use client";

import React from "react";
import { MobileMoneyEntry } from "./MobileMoneyEntry";
import { PawaPayGuestForm } from "./PawaPayGuestForm";
import { buildPawaPayBody } from "./mobileMoneyPayment";
import type { ChargeRequest, PaymentProvider } from "../types";

// Mobile money through PawaPay. The donor pays on their phone inside tokenize(); the charge only reports the payment.
export const PawaPayProvider: PaymentProvider = {
  key: "pawapay",
  descriptor: {
    adminValue: "PawaPay",
    label: "PawaPay",
    keyLabels: { private: "settings.givingSettingsEdit.apiToken" },
    feeFields: ["mobile"],
    currencies: [
      "zmw", "ugx", "tzs", "rwf", "kes", "ghs", "ngn", "mwk", "mzn", "xof", "xaf", "cdf", "etb", "lsl", "sle", "usd"
    ],
    selectableInAdmin: true,
    environments: true,
    setupInstructionsKey: "settings.givingSettingsEdit.pawapaySetup",
    webhookInstructionsKey: "settings.givingSettingsEdit.pawapayWebhookInstructions",
    signupUrl: () => "https://dashboard.sandbox.pawapay.io/#/merchant-signup",
    currencyHelpUrl: "https://dashboard.pawapay.io/"
  },
  capabilities: { savedCard: false, savedBank: false, guestAch: false, memberNewCard: false, recurring: false, editRecurring: false, pauseRecurring: false },
  entryLabelKey: "donation.mobileMoney.title",

  MemberEntry: MobileMoneyEntry,
  buildChargeRequest: (ctx, token): ChargeRequest => ({ endpoint: "/donate/charge", body: buildPawaPayBody(ctx, token) }),
  GuestForm: (props) => <PawaPayGuestForm {...props} />
};
