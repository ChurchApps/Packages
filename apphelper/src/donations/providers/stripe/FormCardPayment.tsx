"use client";

import { forwardRef, useImperativeHandle, useState, useEffect, useMemo, useRef } from "react";
import ReCAPTCHA from "react-google-recaptcha";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, CardElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Box, Grid, InputAdornment, TextField } from "@mui/material";
import { CurrencyHelper } from "@churchapps/helpers";
import { ApiHelper, UserInterface, PersonInterface, StripeDonationInterface, ChurchInterface, FundInterface, ArrayHelper, UserHelper } from "@churchapps/helpers";
import { Locale } from "../../helpers";
import { handle3DSIfRequired } from "./stripe3DS";
import { GuestCaptcha } from "../../helpers/GuestCaptcha";
import { GiftSubmission } from "../../helpers/GiftSubmission";
import type { FormPaymentHandle, FormPaymentProps } from "../types";

const FormCardPaymentInner = forwardRef<FormPaymentHandle, FormPaymentProps>((props, ref) => {
  const formStyling = { style: { base: { fontSize: "18px" } } };
  const elements = useElements();
  const stripe = useStripe();
  const [email, setEmail] = useState<string>((ApiHelper.isAuthenticated && UserHelper.user?.email) ? UserHelper.user.email : "");
  const [firstName, setFirstName] = useState<string>((ApiHelper.isAuthenticated && UserHelper.user?.firstName) ? UserHelper.user.firstName : "");
  const [lastName, setLastName] = useState<string>((ApiHelper.isAuthenticated && UserHelper.user?.lastName) ? UserHelper.user.lastName : "");
  const [church, setChurch] = useState<ChurchInterface>();
  const [fund, setFund] = useState<FundInterface | undefined>(undefined);
  const gateway = props.gateway;
  const fixedAmount = props.question.choices?.find(c => c.text === "Amount")?.value || "";
  const fundId = props.question.choices?.find(c => c.text === "FundId")?.value || "";
  // With CustomAmount the admin's amount is only a suggestion; zero or blank submits the form without a charge.
  const customAmount = props.question.choices?.find(c => c.text === "CustomAmount")?.value === "true";
  const [enteredAmount, setEnteredAmount] = useState<string>(fixedAmount);
  const amt = Number((customAmount ? enteredAmount : fixedAmount) || 0);
  // Guests must pass the captcha; the Api refuses guest card saves and charges without its pass.
  const isGuest = !ApiHelper.isAuthenticated;
  const bypassRecaptcha = typeof process !== "undefined" && process.env?.NEXT_PUBLIC_BYPASS_RECAPTCHA === "true";
  const recaptchaSiteKey = (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_GOOGLE_RECAPTCHA_SITE_KEY) || "";
  const [captchaResponse, setCaptchaResponse] = useState(bypassRecaptcha ? "success" : "");
  const captchaRef = useRef<ReCAPTCHA>(null);
  const captchaPass = useRef("");

  const getChurchData = () => {
    ApiHelper.get("/churches/lookup/?id=" + props.churchId, "MembershipApi").then((data: any) => {
      setChurch(data);
    });
    ApiHelper.get("/funds/churchId/" + props.churchId, "GivingApi").then((data: any) => {
      const result = ArrayHelper.getOne(data, "id", fundId);
      setFund(result);
    });
  };

  const handleCaptchaChange = (value: string | null) => {
    if (!value) { captchaPass.current = ""; setCaptchaResponse(""); return; }
    GuestCaptcha.verify(value, props.churchId)
      .then((result) => { captchaPass.current = result.pass; setCaptchaResponse(result.status); })
      .catch(() => { captchaPass.current = ""; setCaptchaResponse("error"); });
  };

  // A failed payment needs a fresh check, so the retry carries a new pass.
  const resetCaptcha = () => {
    captchaPass.current = "";
    captchaRef.current?.reset();
    setCaptchaResponse(bypassRecaptcha ? "success" : "");
  };

  const handlePayment = async () => {
    if (customAmount && amt === 0) {
      if (isGuest && captchaResponse !== "success") return { paymentSuccessful: false, name: "", errors: [Locale.label("donation.kingdomFunding.validate.captchaRequired", "Please complete the reCAPTCHA verification")] };
      return { paymentSuccessful: true, name: "", errors: [] as string[], captchaPass: captchaPass.current };
    }
    const validateErrors = validate();
    if (validateErrors.length > 0) {
      return { paymentSuccessful: false, errors: validateErrors };
    }

    try {
      const userData = await ApiHelper.post("/users/loadOrCreate", { userEmail: email, firstName, lastName }, "MembershipApi");

      const personData = { churchId: props.churchId, firstName, lastName, email };
      const person = await ApiHelper.post("/people/loadOrCreate", personData, "MembershipApi");

      const cardSavedRes = await saveCard(userData, person);
      if (!cardSavedRes.success) {
        if (isGuest) resetCaptcha();
        return { paymentSuccessful: false, name: "", errors: cardSavedRes.errors || [] };
      }

      return { paymentSuccessful: true, name: person?.name?.display || "", errors: [] as string[], captchaPass: captchaPass.current };
    } catch (err) {
      if (isGuest) resetCaptcha();
      const errorMessage = Locale.label("donation.payment.processError", "An error occurred while processing your payment.");
      return { paymentSuccessful: false, name: "", errors: [errorMessage] as string[] };
    }
  };

  const saveCard = async (_user: UserInterface, person: PersonInterface) => {
    const cardData = elements?.getElement(CardElement);
    try {
      if (!stripe || !cardData) {
        return { success: false, errors: [Locale.label("donation.payment.unavailable", "Payment processing unavailable")] };
      }
      const stripePM = await stripe.createPaymentMethod({ type: "card", card: cardData });
      if (stripePM.error) {
        return { success: false, errors: [stripePM.error.message || Locale.label("donation.payment.methodError", "Payment method error")] };
      } else {
        const pm = {
          id: stripePM.paymentMethod?.id || "",
          personId: person.id,
          email: email,
          name: person?.name?.display || "",
          churchId: props.churchId,
          provider: "stripe",
          gatewayId: gateway?.id
        };
        try {
          const result = await ApiHelper.post("/paymentmethods/addcard", GuestCaptcha.withPass(pm, captchaPass.current), "GivingApi");
          if (result?.raw?.message) {
            return { success: false, errors: [result.raw.message] };
          } else {
            const savedPaymentRes = await savePayment(result.paymentMethod, result.customerId, person);
            if (!savedPaymentRes?.success) {
              return { success: false, errors: savedPaymentRes?.errors || [] };
            }
            return { success: true, errors: [] };
          }
        } catch (apiError) {
          return { success: false, errors: [Locale.label("donation.payment.cardSaveError", "An error occurred while saving the card.")] };
        }
      }
    } catch (stripeError) {
      return { success: false, errors: [Locale.label("donation.payment.methodProcessError", "An error occurred while processing your payment method.")] };
    }
  };

  const savePayment = async (paymentMethod: any, customerId: string, person?: PersonInterface) => {

    const payment: StripeDonationInterface = {
      amount: amt,
      id: paymentMethod.id,
      customerId: customerId,
      type: paymentMethod.type,
      churchId: props.churchId,
      funds: [{ id: fundId, amount: amt, name: fund?.name || "" }],
      person: {
        id: person?.id || "",
        email: person?.contactInfo?.email || "",
        name: person?.name?.display || ""
      }
    };

    const churchObj = {
      name: church?.name || "",
      subDomain: church?.subDomain || "",
      churchURL: typeof window !== "undefined" ? window.location.origin : "",
      logo: ""
    };

    try {
      const result = await GiftSubmission.post("/donate/charge", GuestCaptcha.withPass({ ...payment, church: churchObj, provider: "stripe", gatewayId: gateway?.id }, captchaPass.current));

      const threeDSResult = await handle3DSIfRequired(result, stripe);
      if (threeDSResult.requiresAction) {
        return { success: threeDSResult.success, errors: threeDSResult.error ? [threeDSResult.error] : [] };
      }

      if (result?.status === "succeeded" || result?.status === "pending" || result?.status === "processing") {
        return { success: true, errors: [] };
      }

      if (result?.raw?.message) {
        return { success: false, errors: [result.raw.message] };
      }

      return { success: false, errors: [Locale.label("donation.payment.notSuccessful", "Payment was not successful.")] };
    } catch (err: any) {
      return { success: false, errors: [err?.message || Locale.label("donation.payment.saveError", "An error occurred while saving your payment.")] };
    }

  };

  const validate = () => {
    const result = [];
    if (!firstName) result.push(Locale.label("donation.donationForm.validate.firstName"));
    if (!lastName) result.push(Locale.label("donation.donationForm.validate.lastName"));
    if (!email) result.push(Locale.label("donation.donationForm.validate.email"));
    if (result.length === 0) {
      if (!email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) result.push(Locale.label("donation.donationForm.validate.validEmail"));
    }
    if (result.length === 0 && isGuest && captchaResponse !== "success") result.push(Locale.label("donation.kingdomFunding.validate.captchaRequired", "Please complete the reCAPTCHA verification"));
    if (customAmount) {
      if (isNaN(amt) || amt < 0) result.push(Locale.label("donation.donationForm.validate.negativeAmount"));
      else if (amt < 0.5) result.push(Locale.label("donation.donationForm.tooLow"));
    }
    return result;
  };

  useImperativeHandle(ref, () => ({
    handlePayment,
    questionId: props.question.id
  }));

  useEffect(getChurchData, []);

  return <div style={{ backgroundColor: "#bdbdbd", padding: 35, borderRadius: 20 }}>
    <Grid container spacing={2}>
      <Grid size={12}>
        <TextField fullWidth required size="small" margin="none" style={{ backgroundColor: "white", borderRadius: "4px" }} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={Locale.label("person.email")} value={email} onChange={(e) => setEmail(e.target.value)} disabled={ApiHelper.isAuthenticated && (UserHelper.user?.email || "") !== ""} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField fullWidth required size="small" margin="none" style={{ backgroundColor: "white", borderRadius: "4px" }} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={Locale.label("person.firstName")} value={firstName} onChange={(e) => setFirstName(e.target.value)} disabled={ApiHelper.isAuthenticated && (UserHelper.user?.firstName || "") !== ""} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField fullWidth required size="small" margin="none" style={{ backgroundColor: "white", borderRadius: "4px" }} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={Locale.label("person.lastName")} value={lastName} onChange={(e) => setLastName(e.target.value)} disabled={ApiHelper.isAuthenticated && (UserHelper.user?.lastName || "") !== ""} />
      </Grid>
      <Grid size={12}>
        {customAmount
          ? <TextField fullWidth size="small" margin="none" type="number" style={{ backgroundColor: "white", borderRadius: "4px" }} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={Locale.label("donation.fundDonations.amount")} value={enteredAmount} onChange={(e) => setEnteredAmount(e.target.value)} inputProps={{ min: 0, step: "0.01", "data-testid": "form-payment-amount" }} InputProps={{ startAdornment: <InputAdornment position="start">{CurrencyHelper.getCurrencySymbol(gateway?.currency || "usd")}</InputAdornment> }} />
          : <Box sx={{ backgroundColor: "white", padding: 1.5, borderRadius: 1, color: "gray", fontWeight: "bold", fontSize: 18 }}>{CurrencyHelper.getCurrencySymbol(gateway?.currency || "usd")} {amt}</Box>}
      </Grid>
      <Grid size={12}>
        <div style={{ padding: 10, border: "1px solid #CCC", borderRadius: 5, backgroundColor: "white" }}>
          <CardElement options={formStyling} />
        </div>
      </Grid>
      {isGuest && !bypassRecaptcha && (
        <Grid size={12}>
          <ReCAPTCHA sitekey={recaptchaSiteKey} ref={captchaRef} onChange={handleCaptchaChange} onExpired={() => { captchaPass.current = ""; setCaptchaResponse(""); }} onErrored={() => setCaptchaResponse("error")} />
        </Grid>
      )}
    </Grid>
  </div>;
});
FormCardPaymentInner.displayName = "FormCardPaymentInner";

// Self-contained: loads Stripe from the gateway and provides its own Elements context.
export const FormCardPayment = forwardRef<FormPaymentHandle, FormPaymentProps>((props, ref) => {
  const stripePromise = useMemo(
    () => (props.gateway?.publicKey ? loadStripe(props.gateway.publicKey) : null),
    [props.gateway?.publicKey]
  );
  return (
    <Elements stripe={stripePromise}>
      <FormCardPaymentInner {...props} ref={ref} />
    </Elements>
  );
});
FormCardPayment.displayName = "FormCardPayment";
