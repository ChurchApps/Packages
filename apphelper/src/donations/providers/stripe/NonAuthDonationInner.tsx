"use client";

import { CardNumberElement, CardExpiryElement, CardCvcElement, useElements, useStripe } from "@stripe/react-stripe-js";
import React, { useState, useRef, useEffect } from "react";
import ReCAPTCHA from "react-google-recaptcha";
import { ErrorMessages, InputBox } from "../../../index";
import { FundDonations } from "../../components";
import { AcceptedCards } from "../../components/AcceptedCards";
import { ApiHelper, DateHelper, CurrencyHelper } from "@churchapps/helpers";
import { Locale, DonationHelper, StripePaymentMethod } from "../../helpers";
import { GuestCaptcha } from "../../helpers/GuestCaptcha";
import { GiftSubmission } from "../../helpers/GiftSubmission";
import { handle3DSIfRequired } from "./stripe3DS";
import { FundDonationInterface, FundInterface, PersonInterface, StripeDonationInterface, ChurchInterface } from "@churchapps/helpers";
import { Grid, Alert, TextField, Button, FormControl, InputLabel, Select, MenuItem, FormGroup, FormControlLabel, Checkbox, Typography, Box, CircularProgress } from "@mui/material";
import type { PaperProps } from "@mui/material/Paper";
import { collectStripeBank } from "./stripeBank";
import { StripeExpressCheckout } from "./ExpressCheckout";
import type { Stripe } from "@stripe/stripe-js";

interface Props {
  churchId: string;
  mainContainerCssProps?: PaperProps;
  showHeader?: boolean;
  recaptchaSiteKey: string;
  churchLogo?: string;
  paymentType?: "card" | "bank";
  allowSingleGift?: boolean;
  allowRecurring?: boolean;
  showFundSelector?: boolean;
  allowedFundIds?: string[];
  defaultFundId?: string;
  stripePromise?: Promise<Stripe | null> | null;
}

export const NonAuthDonationInner: React.FC<Props> = ({ mainContainerCssProps, showHeader = true, ...props }) => {
  const allowSingleGift = props.allowSingleGift !== false;
  const allowRecurring = props.allowRecurring !== false;
  const showFundSelector = props.showFundSelector !== false;
  const allowedFundIds = Array.isArray(props.allowedFundIds) ? props.allowedFundIds : [];

  const stripe = useStripe();
  const elements = useElements();
  const formStyling = { style: { base: { fontSize: "18px" } } };
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [fundsTotal, setFundsTotal] = useState<number>(0);
  const [transactionFee, setTransactionFee] = useState<number>(0);
  const [total, setTotal] = useState<number>(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [fundDonations, setFundDonations] = useState<FundDonationInterface[]>([]);
  const [funds, setFunds] = useState<FundInterface[]>([]);
  const [donationComplete, setDonationComplete] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [donationType, setDonationType] = useState<"once" | "recurring">(allowSingleGift ? "once" : (allowRecurring ? "recurring" : "once"));
  const [interval, setInterval] = useState("one_month");
  const [startDate, setStartDate] = useState(new Date().toDateString());
  const bypassRecaptcha = typeof process !== "undefined" && process.env?.NEXT_PUBLIC_BYPASS_RECAPTCHA === "true";
  const [_captchaResponse, setCaptchaResponse] = useState(bypassRecaptcha ? "success" : "");
  const [church, setChurch] = useState<ChurchInterface>();
  const [gateway, setGateway] = useState<any>(null);
  const [searchParams, setSearchParams] = useState<any>(null);
  const [notes, setNotes] = useState("");
  const [coverFees, setCoverFees] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [bankConnecting, setBankConnecting] = useState(false);
  const captchaRef = useRef<ReCAPTCHA>(null);
  const captchaPass = useRef("");

  const paymentType = props.paymentType || "card";

  const getUrlParam = (param: string) => {
    if (typeof window === "undefined") return null;
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get(param);
  };

  const init = () => {
    const fundId = getUrlParam("fundId");
    const amount = getUrlParam("amount");
    setSearchParams({ fundId, amount });
    // ?recurring=1 on a giving link starts on Recurring; the toggle stays visible so the donor can switch back.
    if (paymentType !== "bank" && allowSingleGift && allowRecurring && DonationHelper.isRecurringLinkValue(getUrlParam("recurring"))) setDonationType("recurring");

    ApiHelper.get("/funds/churchId/" + props.churchId, "GivingApi").then((data: any) => {
      const filteredFunds: FundInterface[] = allowedFundIds.length > 0
        ? (data || []).filter((f: FundInterface) => allowedFundIds.includes(f.id))
        : (data || []);
      setFunds(filteredFunds);
      const preferredId = props.defaultFundId
        || (fundId && fundId !== "" ? fundId : "")
        || (filteredFunds.length > 0 ? filteredFunds[0].id : "");
      const initialFund = filteredFunds.find((f: FundInterface) => f.id === preferredId);
      if (initialFund) {
        // go through handleFundDonationsChange so a preselected amount also updates fundsTotal/fee/total, not just the field
        handleFundDonationsChange([{ fundId: initialFund.id, amount: (amount && amount !== "") ? parseFloat(amount) : 0 }]);
      }
    });
    ApiHelper.get("/churches/lookup/?id=" + props.churchId, "MembershipApi").then((data: any) => {
      setChurch(data);
    });
    ApiHelper.get(`/donate/gateways/${props.churchId}`, "GivingApi").then((response: any) => {
      const gateways = Array.isArray(response?.gateways) ? response.gateways : [];
      const stripeGateway = DonationHelper.findGatewayByProvider(gateways, "stripe");
      if (stripeGateway) {
        setGateway(stripeGateway);
        registerWalletDomain();
      }
    });
  };

  // Apple Pay only offers itself on a Stripe-verified domain; Google Pay needs nothing.
  const registerWalletDomain = () => {
    if (typeof window === "undefined") return;
    const key = "b1-wallet-domain-" + props.churchId + "-" + window.location.hostname;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch { /* storage blocked; registering again is harmless */ }
    ApiHelper.postAnonymous("/donate/register-domain", { churchId: props.churchId, domain: window.location.hostname }, "GivingApi").catch(() => { /* wallets stay hidden */ });
  };

  const handleCaptchaChange = (value: string | null) => {
    if (value) {

      GuestCaptcha.verify(value, props.churchId)
        .then((result) => {
          captchaPass.current = result.pass;
          setCaptchaResponse(result.status);
        })
        .catch((error: any) => {
          console.error("Error verifying captcha:", error);
          if (error.response) {
            console.error("Error response data:", error.response.data);
            console.error("Error response status:", error.response.status);
          }
          captchaPass.current = "";
          setCaptchaResponse("error");
        });
    } else {
      captchaPass.current = "";
      setCaptchaResponse("");
    }
  };

  // A failed gift needs a fresh check, so the retry carries a new pass.
  const resetCaptcha = () => {
    captchaPass.current = "";
    captchaRef.current?.reset();
    setCaptchaResponse(bypassRecaptcha ? "success" : "");
  };

  const handleAnonymousChange = (_e: React.SyntheticEvent<Element, Event>, checked: boolean) => {
    setAnonymous(checked);
    if (checked) setDonationType("once");
  };

  const handleCheckChange = (_e: React.SyntheticEvent<Element, Event>, checked: boolean) => {
    setCoverFees(checked);
    const totalPayAmount = checked ? fundsTotal + transactionFee : fundsTotal;
    setTotal(totalPayAmount);
  };


  const captchaError = () => {
    if (!_captchaResponse) return Locale.label("donation.kingdomFunding.validate.captchaRequired", "Please complete the reCAPTCHA verification");
    if (_captchaResponse === "robot") return Locale.label("donation.captcha.robot", "reCAPTCHA verification failed - detected as robot. Please try again.");
    if (_captchaResponse === "error") return Locale.label("donation.captcha.error", "reCAPTCHA verification error. Please try again.");
    if (_captchaResponse !== "success") return Locale.label("donation.captcha.unexpected", "reCAPTCHA verification unexpected response: {}").replace("{}", _captchaResponse);
    return null;
  };

  const handleSave = async () => {
    if (validate()) {
      const captchaMessage = captchaError();
      if (captchaMessage) {
        setErrors([captchaMessage]);
        return;
      }

      setProcessing(true);
      if (anonymous) {
        if (paymentType === "bank") saveBank(); else saveCard();
        return;
      }
      ApiHelper.post("/users/loadOrCreate", { userEmail: email, firstName, lastName }, "MembershipApi")
        .catch((ex: any) => { setErrors([ex.toString()]); setProcessing(false); })
        .then(async () => {
          const personData = { churchId: props.churchId, firstName, lastName, email };
          const person = await ApiHelper.post("/people/loadOrCreate", personData, "MembershipApi");
          if (paymentType === "bank") {
            saveBank(person);
          } else {
            saveCard(person);
          }
        });
    }
  };

  const saveCard = async (person?: PersonInterface) => {
    if (gateway?.provider?.toLowerCase() !== "stripe") {
      setErrors([Locale.label("donation.payment.gatewayUnsupported", "Stripe payment processing not available for this gateway")]);
      setProcessing(false);
      return;
    }

    const cardData = elements?.getElement(CardNumberElement);
    if (!stripe || !cardData) {
      setErrors([Locale.label("donation.payment.unavailable", "Payment processing unavailable")]);
      setProcessing(false);
      return;
    }
    const stripePM = await stripe.createPaymentMethod({ type: "card", card: cardData });
    if (stripePM.error) { setErrors([stripePM.error.message || Locale.label("donation.payment.methodError", "Payment method error")]); setProcessing(false); } else if (anonymous) {
      // Nothing is vaulted for an anonymous gift, so the payment method is charged without a customer.
      saveDonation(new StripePaymentMethod({ id: stripePM.paymentMethod!.id, type: "card" }));
    } else {
      const pm = { id: stripePM.paymentMethod!.id, personId: person?.id, email: email, name: person?.name?.display || "", churchId: props.churchId };
      await ApiHelper.post(
        "/paymentmethods/addcard",
        GuestCaptcha.withPass({ ...pm, provider: gateway?.provider || "stripe", gatewayId: gateway?.id }, captchaPass.current),
        "GivingApi"
      ).then((result: any) => {
        if (result?.raw?.message) {
          setErrors([result.raw.message]);
          resetCaptcha();
          setProcessing(false);
        } else {
          const d: { paymentMethod: StripePaymentMethod, customerId: string } = result;
          saveDonation(d.paymentMethod, d.customerId, person);
        }
      }).catch((ex: any) => {
        setErrors([ex?.message || Locale.label("donation.kingdomFunding.unexpectedError", "An unexpected error occurred. Please try again.")]);
        resetCaptcha();
        setProcessing(false);
      });
    }
  };

  const saveBank = async (person?: PersonInterface) => {
    if (!stripe) {
      setErrors([Locale.label("donation.payment.unavailable", "Payment processing unavailable")]);
      setProcessing(false);
      return;
    }

    setBankConnecting(true);

    try {
      // Get ACH setup intent from anonymous endpoint
      const setupResponse = await ApiHelper.postAnonymous("/paymentmethods/ach-setup-intent-anon", GuestCaptcha.withPass({
        email,
        name: anonymous ? "Anonymous Donor" : `${firstName} ${lastName}`,
        churchId: props.churchId,
        gatewayId: gateway?.id
      }, captchaPass.current), "GivingApi");

      if (setupResponse?.error) {
        setErrors([setupResponse.error]);
        resetCaptcha();
        setProcessing(false);
        setBankConnecting(false);
        return;
      }

      const { error: confirmError, setupIntent } = await collectStripeBank(stripe, setupResponse.clientSecret, gateway?.currency, { name: anonymous ? "Anonymous Donor" : `${firstName} ${lastName}`, email });

      if (confirmError) {
        setErrors([confirmError.message || Locale.label("donation.bankForm.confirmFailed", "Failed to confirm bank account")]);
        setProcessing(false);
        setBankConnecting(false);
        return;
      }

      // An unverified bank can't be charged, and a guest has no saved account to finish verification from later.
      if (setupIntent?.status !== "succeeded") {
        setErrors([Locale.label("donation.bankForm.notVerifiedInstantly", "This bank account couldn't be verified instantly. Please give by card, or sign in and add the bank account under your giving profile.")]);
        setProcessing(false);
        setBankConnecting(false);
        return;
      }

      setBankConnecting(false);

      const donation: StripeDonationInterface = {
        amount: total,
        id: setupIntent?.payment_method as string,
        customerId: setupResponse.customerId,
        type: "bank",
        churchId: props.churchId,
        funds: fundDonations.map(fd => ({ id: fd.fundId || "", amount: fd.amount || 0 })),
        person: {
          id: person?.id || "",
          email: person?.contactInfo?.email || email,
          name: person?.name?.display || ""
        },
        notes
      };

      const churchObj = {
        name: church?.name || "",
        subDomain: church?.subDomain || "",
        churchURL: typeof window !== "undefined" ? window.location.origin : "",
        logo: props?.churchLogo || ""
      };

      const results = await GiftSubmission.post("/donate/charge", GuestCaptcha.withPass({
        ...donation,
        church: churchObj,
        provider: "stripe",
        gatewayId: gateway?.id,
        currency: gateway?.currency || "USD",
        anonymous
      }, captchaPass.current));

      if (results?.status === "succeeded" || results?.status === "pending" || results?.status === "processing") {
        setDonationComplete(true);
      } else {
        setErrors([results?.raw?.message || results?.error || Locale.label("donation.payment.unexpectedErrorShort", "An unexpected error occurred")]);
        resetCaptcha();
      }
    } catch (error: any) {
      setErrors([error.message || Locale.label("donation.payment.bankError", "Error processing bank donation")]);
      resetCaptcha();
    }

    setProcessing(false);
    setBankConnecting(false);
  };

  // Wallet sheets supply the donor's name and email, so the form fields above stay optional here.
  const handleWalletConfirm = async (paymentMethodId: string, walletName: string, walletEmail: string) => {
    const donorEmail = walletEmail || email;
    if (!donorEmail) { setErrors([Locale.label("donation.donationForm.validate.email")]); return false; }
    const captchaMessage = captchaError();
    if (captchaMessage) { setErrors([captchaMessage]); return false; }

    setProcessing(true);
    setErrors([]);
    const nameParts = (walletName || `${firstName} ${lastName}`).trim().split(/\s+/);
    const donorFirst = firstName || nameParts[0] || "";
    const donorLast = lastName || nameParts.slice(1).join(" ") || "";

    try {
      if (anonymous) {
        // Nothing is vaulted for an anonymous gift, so the wallet payment method is charged without a customer or person.
        return await saveDonation(new StripePaymentMethod({ id: paymentMethodId, type: "card" }), undefined, undefined, donorEmail);
      }
      await ApiHelper.post("/users/loadOrCreate", { userEmail: donorEmail, firstName: donorFirst, lastName: donorLast }, "MembershipApi");
      const person = await ApiHelper.post("/people/loadOrCreate", { churchId: props.churchId, firstName: donorFirst, lastName: donorLast, email: donorEmail }, "MembershipApi");
      const result: any = await ApiHelper.post("/paymentmethods/addcard", GuestCaptcha.withPass({
        id: paymentMethodId,
        personId: person.id,
        email: donorEmail,
        name: person?.name?.display || "",
        churchId: props.churchId,
        provider: gateway?.provider || "stripe",
        gatewayId: gateway?.id
      }, captchaPass.current), "GivingApi");
      if (result?.raw?.message) { setErrors([result.raw.message]); resetCaptcha(); setProcessing(false); return false; }
      return await saveDonation(result.paymentMethod, result.customerId, person);
    } catch (ex: any) {
      setErrors([ex?.message || ex?.toString() || Locale.label("donation.kingdomFunding.unexpectedError", "An unexpected error occurred. Please try again.")]);
      resetCaptcha();
      setProcessing(false);
      return false;
    }
  };

  const saveDonation = async (paymentMethod: StripePaymentMethod, customerId?: string, person?: PersonInterface, receiptEmail?: string) => {
    const donation: StripeDonationInterface = {
      amount: total,
      id: paymentMethod.id,
      customerId: customerId,
      type: paymentMethod.type,
      churchId: props.churchId,
      funds: [],
      person: {
        id: person?.id || "",
        email: person?.contactInfo?.email || receiptEmail || email,
        name: person?.name?.display || ""
      },
      notes: notes
    };

    if (donationType === "recurring") {
      donation.billing_cycle_anchor = startDate ? + new Date(startDate) : + new Date();
      donation.interval = DonationHelper.getInterval(interval);
    }

    for (const fundDonation of fundDonations) {
      if (donation.funds) {
        donation.funds.push({ id: fundDonation.fundId || "", amount: fundDonation.amount || 0 });
      }
    }

    const churchObj = {
      name: church?.name || "",
      subDomain: church?.subDomain || "",
      churchURL: typeof window !== "undefined" ? window.location.origin : "",
      logo: props?.churchLogo || ""
    };

    let results;
    const donationPayload = {
      ...donation,
      church: churchObj,
      provider: gateway?.provider || "stripe",
      gatewayId: gateway?.id,
      currency: gateway?.currency || "USD",
      anonymous
    };
    try {
      if (donationType === "once") results = await GiftSubmission.post("/donate/charge", GuestCaptcha.withPass(donationPayload, captchaPass.current));
      if (donationType === "recurring") results = await GiftSubmission.post("/donate/subscribe", GuestCaptcha.withPass(donationPayload, captchaPass.current));
    } catch (ex: any) {
      setErrors([ex?.message || Locale.label("donation.kingdomFunding.unexpectedError", "An unexpected error occurred. Please try again.")]);
      resetCaptcha();
      setProcessing(false);
      return false;
    }

    // Handle 3D Secure authentication if required
    const threeDSResult = await handle3DSIfRequired(results, stripe);
    if (threeDSResult.requiresAction) {
      if (threeDSResult.success) {
        setDonationComplete(true);
      } else {
        setErrors([threeDSResult.error || Locale.label("donation.payment.authFailed", "Authentication failed.")]);
      }
      setProcessing(false);
      return threeDSResult.success;
    }

    let succeeded = true;
    if (results?.status === "succeeded" || results?.status === "pending" || results?.status === "active" || results?.status === "processing") {
      setDonationComplete(true);
    } else {
      succeeded = false;
      resetCaptcha();
      // Handle any error case
      if (results?.raw?.message) {
        setErrors([results?.raw?.message]);
      } else if (results?.error) {
        setErrors([results.error]);
      } else {
        setErrors([Locale.label("donation.kingdomFunding.unexpectedError", "An unexpected error occurred. Please try again.")]);
      }
    }
    setProcessing(false);
    return succeeded;
  };

  const validate = () => {
    const result: string[] = [];
    if (!anonymous && !firstName) result.push(Locale.label("donation.donationForm.validate.firstName"));
    if (!anonymous && !lastName) result.push(Locale.label("donation.donationForm.validate.lastName"));
    if (!email) result.push(Locale.label("donation.donationForm.validate.email"));
    if (fundsTotal === 0) result.push(Locale.label("donation.donationForm.validate.amount"));
    if (result.length === 0) {
      if (!email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) result.push(Locale.label("donation.donationForm.validate.validEmail"));
    }
    //Todo - make sure the account doesn't exist. (loadOrCreate?)
    setErrors(result);
    return result.length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const val = e.currentTarget.value;
    switch (e.currentTarget.name) {
      case "firstName": setFirstName(val); break;
      case "lastName": setLastName(val); break;
      case "email": setEmail(val); break;
      case "startDate": setStartDate(val); break;
      case "interval": setInterval(val); break;
      case "notes": setNotes(val); break;
    }
  };

  const handleFundDonationsChange = async (fd: FundDonationInterface[]) => {
    setFundDonations(fd);
    let totalAmount = 0;
    const selectedFunds: any[] = [];
    for (const fundDonation of fd) {
      totalAmount += fundDonation.amount || 0;
      const fund = funds.find((fund: FundInterface) => fund.id === fundDonation.fundId);
      selectedFunds.push({ id: fundDonation.fundId, amount: fundDonation.amount || 0, name: fund?.name || "" });
    }
    setFundsTotal(totalAmount);

    const fee = await getTransactionFee(totalAmount);
    setTransactionFee(fee);

    if (gateway?.payFees === true) {
      setTotal(totalAmount + fee);
    } else {
      setTotal(coverFees ? totalAmount + fee : totalAmount);
    }
  };

  const getTransactionFee = async (amount: number) => {
    if (amount > 0) {
      try {
        const response = await ApiHelper.post(
          "/donate/fee?churchId=" + props.churchId,
          { amount, provider: gateway?.provider || "stripe", gatewayId: gateway?.id, currency: gateway?.currency || "USD", ...(props.paymentType === "bank" ? { type: "ach" } : {}) },
          "GivingApi"
        );
        return response.calculatedFee;
      } catch {
        return 0;
      }
    } else {
      return 0;
    }
  };

  const getFundList = () => {
    if (!funds) return null;
    if (showFundSelector) {
      return (<>
        <hr />
        <h4>{Locale.label("donation.donationForm.funds")}</h4>
        <FundDonations fundDonations={fundDonations} funds={funds} params={searchParams} updatedFunction={handleFundDonationsChange} currency={gateway?.currency} />
      </>);
    }
    return (<>
      <hr />
      <FundDonations fundDonations={fundDonations} funds={funds} params={searchParams} updatedFunction={handleFundDonationsChange} currency={gateway?.currency} hideFundSelect={true} />
    </>);
  };

	useEffect(init, []); //eslint-disable-line


  if (donationComplete) return <Alert severity="success">{Locale.label("donation.donationForm.thankYou")}</Alert>;
  else {
    return (
      <InputBox headerIcon={showHeader ? "volunteer_activism" : ""} headerText={showHeader ? Locale.label("donation.donationForm.donate", "Donate") : ""} saveFunction={handleSave} saveText={Locale.label("donation.donationForm.donate", "Donate")} isSubmitting={processing || bankConnecting} mainContainerCssProps={mainContainerCssProps}>
        <ErrorMessages errors={errors} />
        {donationType === "once" && total > 0 && gateway?.provider?.toLowerCase() === "stripe" && (
          <StripeExpressCheckout
            stripePromise={props.stripePromise}
            amount={total}
            currency={gateway?.currency || "USD"}
            onConfirm={handleWalletConfirm}
            onError={setErrors}
          />
        )}
        <Grid container spacing={3}>
          {paymentType !== "bank" && allowSingleGift && allowRecurring && !anonymous && (
            <>
              <Grid size={{ xs: 12, md: 6 }}>
                <Button aria-label="single-donation" size="small" fullWidth style={{ minHeight: "50px" }} variant={donationType === "once" ? "contained" : "outlined"} onClick={() => setDonationType("once")}>{Locale.label("donation.donationForm.make")}</Button>
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <Button aria-label="recurring-donation" size="small" fullWidth style={{ minHeight: "50px" }} variant={donationType === "recurring" ? "contained" : "outlined"} onClick={() => setDonationType("recurring")}>{Locale.label("donation.donationForm.makeRecurring")}</Button>
              </Grid>
            </>
          )}
          {!anonymous && (
            <>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField fullWidth label={Locale.label("person.firstName")} name="firstName" value={firstName} onChange={handleChange} />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField fullWidth label={Locale.label("person.lastName")} name="lastName" value={lastName} onChange={handleChange} />
              </Grid>
            </>
          )}
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth label={Locale.label("person.email")} name="email" value={email} onChange={handleChange} />
          </Grid>
          {!bypassRecaptcha && (
            <Grid size={{ xs: 12, md: 6 }}>
              <ReCAPTCHA
                sitekey={props.recaptchaSiteKey}
                ref={captchaRef}
                onChange={handleCaptchaChange}
                onExpired={() => {
                  setCaptchaResponse("");
                }}
                onErrored={() => {
                  setCaptchaResponse("error");
                }}
              />
            </Grid>
          )}
        </Grid>
        {gateway?.provider?.toLowerCase() === "stripe" && paymentType === "bank" ? (
          <Box sx={{ textAlign: "center", py: 3, px: 2, mt: 2, border: "1px solid #CCC", borderRadius: 1 }}>
            <Typography variant="body1" sx={{ mb: 2 }}>
              {Locale.label("donation.bankForm.connectSecurely", "Securely connect your bank account using Stripe Financial Connections.")}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {Locale.label("donation.bankForm.guestConnectNote", "You'll log in to your bank to authorize the connection. Your credentials are never shared.")}
            </Typography>
            {bankConnecting && (
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 2, mt: 2 }}>
                <CircularProgress size={24} />
                <Typography>{Locale.label("donation.bankForm.connecting", "Connecting to your bank...")}</Typography>
              </Box>
            )}
          </Box>
        ) : gateway?.provider?.toLowerCase() === "stripe" && (
          <Grid container spacing={3} style={{ marginTop: 10 }}>
            <Grid size={12}>
              <div style={{ padding: 10, border: "1px solid #CCC", borderRadius: 5 }}>
                <CardNumberElement options={formStyling} />
              </div>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <div style={{ padding: 10, border: "1px solid #CCC", borderRadius: 5 }}>
                <CardExpiryElement options={formStyling} />
              </div>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <div style={{ padding: 10, border: "1px solid #CCC", borderRadius: 5 }}>
                <CardCvcElement options={formStyling} />
              </div>
            </Grid>
            <Grid size={12}>
              <AcceptedCards />
            </Grid>
          </Grid>
        )}
        {donationType === "recurring" && paymentType !== "bank"
        && <Grid container spacing={3} style={{ marginTop: 0 }}>
          <Grid size={{ xs: 12, md: 6 }}>
            <FormControl fullWidth>
              <InputLabel>{Locale.label("donation.donationForm.frequency")}</InputLabel>
              <Select label={Locale.label("donation.donationForm.frequency", "Frequency")} name="interval" aria-label="interval" value={interval} onChange={(e) => { setInterval(e.target.value); }}>
                <MenuItem value="one_week">{Locale.label("donation.donationForm.weekly")}</MenuItem>
                <MenuItem value="two_week">{Locale.label("donation.donationForm.biWeekly")}</MenuItem>
                <MenuItem value="one_month">{Locale.label("donation.donationForm.monthly")}</MenuItem>
                <MenuItem value="three_month">{Locale.label("donation.donationForm.quarterly")}</MenuItem>
                <MenuItem value="one_year">{Locale.label("donation.donationForm.annually")}</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth name="startDate" type="date" aria-label="startDate" label={Locale.label("donation.donationForm.startDate")} value={DateHelper.formatHtml5Date(startDate ? new Date(startDate) : new Date())} onChange={handleChange} />
          </Grid>
        </Grid>
        }
        {getFundList()}
        <TextField fullWidth label={Locale.label("donation.kingdomFunding.memo", "Memo (optional)")} multiline aria-label="note" name="notes" value={notes} onChange={handleChange} style={{ marginTop: 10, marginBottom: 10 }} />
        <FormGroup>
          <FormControlLabel control={<Checkbox checked={anonymous} inputProps={{ "aria-label": "anonymous" }} />} name="anonymous" label={Locale.label("donation.donationForm.anonymous")} onChange={handleAnonymousChange} />
        </FormGroup>
        <div>
          {fundsTotal > 0
            && <>
              {(gateway?.payFees === true)
                ? <Typography fontSize={14} fontStyle="italic">*{Locale.label("donation.donationForm.fees").replace("{}", CurrencyHelper.formatCurrencyWithLocale(transactionFee, gateway?.currency || "USD"))}</Typography>
                : (
                  <FormGroup>
                    <FormControlLabel control={<Checkbox checked={coverFees} />} name="transaction-fee" label={Locale.label("donation.donationForm.cover").replace("{}", CurrencyHelper.formatCurrencyWithLocale(transactionFee, gateway?.currency || "USD"))} onChange={handleCheckChange} />
                  </FormGroup>
                )}
              <p>{Locale.label("donation.donationForm.total", "Total Donation Amount")}: {CurrencyHelper.formatCurrencyWithLocale(total, gateway?.currency || "USD")}</p>
            </>
          }
        </div>
      </InputBox>
    );
  }
};
