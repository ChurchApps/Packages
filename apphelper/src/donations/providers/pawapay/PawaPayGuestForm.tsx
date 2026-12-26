"use client";

import React, { useEffect, useRef, useState } from "react";
import ReCAPTCHA from "react-google-recaptcha";
import { Alert, Checkbox, FormControlLabel, FormGroup, Grid, TextField, Typography } from "@mui/material";
import { ApiHelper, CurrencyHelper } from "@churchapps/helpers";
import type { ChurchInterface, FundDonationInterface, FundInterface } from "@churchapps/helpers";
import { ErrorMessages, InputBox } from "../../../index";
import { FundDonations } from "../../components";
import { DonationHelper, Locale } from "../../helpers";
import { GiftSubmission } from "../../helpers/GiftSubmission";
import { GuestCaptcha } from "../../helpers/GuestCaptcha";
import { MobileMoneyEntry } from "./MobileMoneyEntry";
import { buildPawaPayBody } from "./mobileMoneyPayment";
import type { ChargeContext, GuestFormProps, MemberEntryHandle } from "../types";

const urlParam = (name: string) => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(name));

// One-time mobile money gift without signing in. Mobile money has no recurring payments.
export const PawaPayGuestForm: React.FC<GuestFormProps> = (props) => {
  const bypassRecaptcha = typeof process !== "undefined" && process.env?.NEXT_PUBLIC_BYPASS_RECAPTCHA === "true";
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [coverFees, setCoverFees] = useState(false);
  const [fee, setFee] = useState(0);
  const [funds, setFunds] = useState<FundInterface[]>([]);
  const [fundDonations, setFundDonations] = useState<FundDonationInterface[]>([]);
  const [church, setChurch] = useState<ChurchInterface>();
  const [gateway, setGateway] = useState<any>(props.gateway || null);
  const [captchaResponse, setCaptchaResponse] = useState(bypassRecaptcha ? "success" : "");
  const [errors, setErrors] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);
  const [complete, setComplete] = useState(false);
  const captchaRef = useRef<ReCAPTCHA>(null);
  const captchaPass = useRef("");
  const entryRef = useRef<MemberEntryHandle>(null);
  const person = useRef({ id: "", email: "", name: "" });

  const currency: string = (gateway?.currency || "usd").toLowerCase();
  const fmt = (amount: number) => CurrencyHelper.formatCurrencyWithLocale(amount, currency);
  const fundsTotal = Math.round(fundDonations.reduce((sum, f) => sum + (f.amount || 0), 0) * 100) / 100;
  const total = Math.round((fundsTotal + (gateway?.payFees === true || coverFees ? fee : 0)) * 100) / 100;

  useEffect(() => {
    const fundId = props.defaultFundId || urlParam("fundId");
    const amount = parseFloat(urlParam("amount") || "") || 0;
    ApiHelper.get("/funds/churchId/" + props.churchId, "GivingApi").then((data: FundInterface[]) => {
      const list = props.allowedFundIds?.length ? data.filter((f) => props.allowedFundIds!.includes(f.id!)) : data;
      setFunds(list);
      const selected = fundId ? list.find((f) => f.id === fundId) : undefined;
      if (selected) setFundDonations([{ fundId: selected.id, amount }]);
      else if (list.length) setFundDonations([{ fundId: list[0].id }]);
    });
    ApiHelper.get("/churches/lookup/?id=" + props.churchId, "MembershipApi").then((data: ChurchInterface) => setChurch(data));
    ApiHelper.get(`/donate/gateways/${props.churchId}`, "GivingApi").then((response: any) => {
      const found = DonationHelper.findGatewayByProvider(Array.isArray(response?.gateways) ? response.gateways : [], "pawapay");
      if (found) setGateway(found);
    });
  }, []);

  useEffect(() => {
    if (fundsTotal <= 0 || !gateway?.id) { setFee(0); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      ApiHelper.post("/donate/fee?churchId=" + props.churchId, { amount: fundsTotal, provider: "pawapay", gatewayId: gateway.id, currency }, "GivingApi")
        .then((response: any) => { if (active) setFee(response?.calculatedFee || 0); })
        .catch(() => { if (active) setFee(0); });
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [fundsTotal, gateway?.id]);

  const handleCaptchaChange = (value: string | null) => {
    captchaPass.current = "";
    if (!value) { setCaptchaResponse(""); return; }
    GuestCaptcha.verify(value, props.churchId)
      .then((result) => { captchaPass.current = result.pass; setCaptchaResponse(result.status); })
      .catch(() => setCaptchaResponse("error"));
  };

  // A failed gift needs a fresh check, so the retry carries a new pass.
  const resetCaptcha = () => {
    captchaPass.current = "";
    captchaRef.current?.reset();
    setCaptchaResponse(bypassRecaptcha ? "success" : "");
  };

  const validate = () => {
    const result: string[] = [];
    if (!anonymous && !firstName) result.push(Locale.label("donation.donationForm.validate.firstName"));
    if (!anonymous && !lastName) result.push(Locale.label("donation.donationForm.validate.lastName"));
    if (!email) result.push(Locale.label("donation.donationForm.validate.email"));
    if (fundsTotal <= 0) result.push(Locale.label("donation.donationForm.validate.amount"));
    if (result.length === 0 && !email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) result.push(Locale.label("donation.donationForm.validate.validEmail"));
    if (result.length === 0 && !captchaResponse) result.push(Locale.label("donation.kingdomFunding.validate.captchaRequired"));
    else if (result.length === 0 && captchaResponse !== "success") result.push(Locale.label("donation.kingdomFunding.validate.captchaFailed"));
    return result;
  };

  const getContext = (): ChargeContext => ({
    provider: "pawapay",
    gatewayId: gateway?.id,
    churchId: props.churchId,
    amount: total,
    funds: fundDonations.filter((f) => (f.amount || 0) > 0 && f.fundId).map((f) => ({ id: f.fundId!, amount: f.amount! })),
    person: person.current,
    notes,
    church: { name: church?.name || "", subDomain: church?.subDomain || "", churchURL: typeof window !== "undefined" ? window.location.origin : "", logo: props.churchLogo || "" },
    recurring: false,
    anonymous,
    captchaPass: captchaPass.current,
    currency
  });

  const handleSave = async () => {
    const problems = validate();
    setErrors(problems);
    if (problems.length > 0) return;
    setProcessing(true);
    try {
      if (anonymous) person.current = { id: "", email, name: "" };
      else {
        await ApiHelper.post("/users/loadOrCreate", { userEmail: email, firstName, lastName }, "MembershipApi");
        const record = await ApiHelper.post("/people/loadOrCreate", { churchId: props.churchId, firstName, lastName, email }, "MembershipApi");
        person.current = { id: record?.id || "", email: record?.contactInfo?.email || email, name: record?.name?.display || `${firstName} ${lastName}` };
      }
      const token = await entryRef.current!.tokenize();
      if (token.captchaPass) captchaPass.current = token.captchaPass;
      const result = await GiftSubmission.post("/donate/charge", GuestCaptcha.withPass(buildPawaPayBody(getContext(), token), captchaPass.current));
      if (result?.status === "succeeded") setComplete(true);
      else throw new Error(result?.error || Locale.label("donation.kingdomFunding.unexpectedError"));
    } catch (e: any) {
      setErrors([e?.message || Locale.label("donation.kingdomFunding.errorProcessingDonation")]);
      resetCaptcha();
    }
    setProcessing(false);
  };

  if (complete) return <Alert severity="success">{Locale.label("donation.donationForm.thankYou")}</Alert>;

  const showHeader = props.showHeader !== false;
  return (
    <InputBox
      headerIcon={showHeader ? "volunteer_activism" : ""}
      headerText={showHeader ? Locale.label("donation.donationForm.donate") : ""}
      saveFunction={handleSave}
      saveText={Locale.label("donation.donationForm.donate")}
      isSubmitting={processing}
      mainContainerCssProps={props.mainContainerCssProps}
    >
      <ErrorMessages errors={errors} />
      <Grid container spacing={3}>
        {!anonymous && (<>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth label={Locale.label("person.firstName")} name="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth label={Locale.label("person.lastName")} name="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </Grid>
        </>)}
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField fullWidth label={Locale.label("person.email")} name="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Grid>
        {!bypassRecaptcha && (
          <Grid size={{ xs: 12, md: 6 }}>
            <ReCAPTCHA sitekey={props.recaptchaSiteKey} ref={captchaRef} onChange={handleCaptchaChange} onExpired={() => { captchaPass.current = ""; setCaptchaResponse(""); }} onErrored={() => setCaptchaResponse("error")} />
          </Grid>
        )}
        <Grid size={12}>
          <Typography variant="subtitle1" sx={{ mb: 1 }}>{Locale.label("donation.mobileMoney.title", "Mobile money")}</Typography>
          <MobileMoneyEntry ref={entryRef} gateway={gateway} getContext={getContext} />
        </Grid>
      </Grid>

      {funds.length > 0 && props.showFundSelector !== false && (
        <>
          <hr />
          <h4>{Locale.label("donation.donationForm.funds")}</h4>
          <FundDonations fundDonations={fundDonations} funds={funds} params={{ fundId: props.defaultFundId || urlParam("fundId"), amount: urlParam("amount") }} updatedFunction={setFundDonations} currency={currency} />
        </>
      )}

      <TextField fullWidth label={Locale.label("donation.kingdomFunding.memo")} multiline aria-label="note" name="notes" value={notes} onChange={(e) => setNotes(e.target.value)} style={{ marginTop: 10, marginBottom: 10 }} />
      <FormGroup>
        <FormControlLabel control={<Checkbox checked={anonymous} inputProps={{ "aria-label": "anonymous" }} />} name="anonymous" label={Locale.label("donation.donationForm.anonymous")} onChange={(_e, checked) => setAnonymous(checked)} />
      </FormGroup>

      {fundsTotal > 0 && (
        <div>
          {fee > 0 && (gateway?.payFees === true ? (
            <Typography fontSize={14} fontStyle="italic">*{Locale.label("donation.donationForm.fees").replace("{}", fmt(fee))}</Typography>
          ) : (
            <FormGroup>
              <FormControlLabel control={<Checkbox checked={coverFees} />} name="transaction-fee" label={Locale.label("donation.donationForm.cover").replace("{}", fmt(fee))} onChange={(_e, checked) => setCoverFees(checked)} />
            </FormGroup>
          ))}
          <p>{Locale.label("donation.donationForm.total")}: {fmt(total)}</p>
        </div>
      )}
    </InputBox>
  );
};
