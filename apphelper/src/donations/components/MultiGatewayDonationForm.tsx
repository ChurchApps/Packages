"use client";

import React, { useCallback, useState, useEffect, useMemo, useRef } from "react";
import { InputBox, ErrorMessages } from "../..";
import { FundDonations } from ".";
import { DonationPreviewModal } from "../modals/DonationPreviewModal";
import { ApiHelper, CurrencyHelper, DateHelper } from "@churchapps/helpers";
import { Locale, DonationHelper } from "../helpers";
import { GiftSubmission } from "../helpers/GiftSubmission";
import type { PaymentMethod, PaymentGateway, MultiGatewayDonationInterface } from "../helpers";
import { getPaymentProvider } from "../providers";
import type { ChargeContext, MemberEntryHandle, PaymentToken } from "../providers";
import { PersonInterface, FundDonationInterface, FundInterface, ChurchInterface } from "@churchapps/helpers";
import {
  Grid,
  Icon,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  FormControl,
  Button,
  FormControlLabel,
  Checkbox,
  FormGroup,
  Typography,
  Alert
} from "@mui/material";
import type { SelectChangeEvent } from "@mui/material";

interface Props {
  person: PersonInterface;
  customerId: string;
  paymentMethods: PaymentMethod[];
  paymentGateways: PaymentGateway[];
  donationSuccess: (message: string) => void;
  church?: ChurchInterface;
  churchLogo?: string;
}

// ApiHelper rejects with JSON body; extract human-readable message instead of raw JSON.
const cleanErrorMessage = (raw: any): string => {
  if (raw == null) return Locale.label("donation.payment.unknownError", "Unknown error");
  const text = typeof raw === "string" ? raw : (raw.message || raw.error || "");
  const match = typeof text === "string" ? text.match(/\{[\s\S]*\}/) : null;
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      const err = parsed?.error ?? parsed?.message;
      if (err) return typeof err === "string" ? err : (err.message || JSON.stringify(err));
    } catch { /* not JSON — fall through */ }
  }
  return (typeof text === "string" && text) ? text : Locale.label("donation.payment.unknownError", "Unknown error");
};

const MultiGatewayDonationInner: React.FC<Props> = (props) => {
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [saveCard, setSaveCard] = useState<boolean>(false);
  const [useNewCard, setUseNewCard] = useState<boolean>(false);
  const [fundDonations, setFundDonations] = useState<FundDonationInterface[]>();
  const [funds, setFunds] = useState<FundInterface[]>([]);
  const [fundsLoaded, setFundsLoaded] = useState<boolean>(false);
  const [fundsTotal, setFundsTotal] = useState<number>(0);
  const [transactionFee, setTransactionFee] = useState<number>(0);
  const [payFee, setPayFee] = useState<number>(0);
  const [total, setTotal] = useState<number>(0);
  const [coverFee, setCoverFee] = useState<boolean>(false);
  const [paymentMethodName, setPaymentMethodName] = useState<string>(
    props?.paymentMethods?.length > 0 ? `${props.paymentMethods[0].name} ${props.paymentMethods[0].last4 ? `****${props.paymentMethods[0].last4}` : props.paymentMethods[0].email || ""}` : ""
  );

  const [selectedGateway] = useState<string>(
    getPaymentProvider(props?.paymentGateways?.find(g => g.enabled !== false)?.provider).key
  );
  const paymentProvider = useMemo(() => getPaymentProvider(selectedGateway), [selectedGateway]);
  const isMobileMoney = paymentProvider.descriptor.feeFields.includes("mobile");
  const canRecur = !isMobileMoney;
  const selectedGatewayObj = useMemo(() => {
    return (
      props.paymentGateways.find((g) => DonationHelper.normalizeProvider(g.provider) === selectedGateway) || null
    );
  }, [props.paymentGateways, selectedGateway]);
  const [donationType, setDonationType] = useState<string | undefined>("once");
  const [showDonationPreviewModal, setShowDonationPreviewModal] = useState<boolean>(false);
  const [interval, setInterval] = useState("one_month");
  const [gateway, setGateway] = useState<PaymentGateway | null>(selectedGatewayObj);
  const entryRef = useRef<MemberEntryHandle>(null);
  const feeTimeoutRef = useRef<number | null>(null);
  const coverFeeRef = useRef(false);
  const [donation, setDonation] = useState<MultiGatewayDonationInterface>({
    id: props?.paymentMethods?.length > 0 ? props.paymentMethods[0].id : "",
    type: props?.paymentMethods?.length > 0 ? (props.paymentMethods[0].type as "card" | "bank" | "paypal") : "card",
    provider: props?.paymentMethods?.length > 0
      ? DonationHelper.normalizeProvider(props.paymentMethods[0].provider)
      : selectedGateway,
    customerId: props.customerId,
    person: {
      id: props.person?.id || "",
      email: props.person?.contactInfo?.email || "",
      name: props.person?.name?.display || ""
    },
    amount: 0,
    billing_cycle_anchor: + new Date(),
    interval: {
      interval_count: 1,
      interval: "month"
    },
    funds: [],
    gatewayId: props?.paymentMethods?.length > 0 ? props.paymentMethods[0].gatewayId : selectedGatewayObj?.id,
    currency: selectedGatewayObj?.currency || "usd"
  });

  const loadFunds = useCallback(async () => {
    setFundsLoaded(false);
    try {
      // Donor-facing: only funds marked "Visible to Donors", even when the donor is staff.
      const url = props?.church?.id ? `/funds/churchId/${props.church.id}` : "/funds";
      const data = await ApiHelper.get(url, "GivingApi");
      const fundList = Array.isArray(data) ? data : [];
      setFunds(fundList);
      if (fundList.length) setFundDonations([{ fundId: fundList[0].id }]);
      else setFundDonations([]);
    } catch (_error) {
      setFunds([]);
      setFundDonations([]);
    } finally {
      setFundsLoaded(true);
    }
  }, [props?.church?.id]);

  const loadGateway = useCallback(async () => {
    try {
      const response = await ApiHelper.get(`/donate/gateways/${props?.church?.id || ""}`, "GivingApi");
      const gateways = Array.isArray(response?.gateways) ? response.gateways : [];
      const primaryGateway = gateways.find((g: any) => DonationHelper.normalizeProvider(g.provider) === selectedGateway);
      if (primaryGateway) setGateway(primaryGateway);
    } catch (_error) {
      // ignore gateway load errors; component will handle gracefully
    }
  }, [props?.church?.id, selectedGateway]);

  const handleSave = useCallback(() => {
    if (donation.amount < .5) setErrorMessage(Locale.label("donation.donationForm.tooLow"));
    else {
      setErrorMessage(undefined);
      setShowDonationPreviewModal(true);
    }
  }, [donation.amount]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<any>) => { if (e.key === "Enter") { e.preventDefault(); handleSave(); } }, [handleSave]);

  const handleCheckChange = useCallback((_e: React.SyntheticEvent<Element, Event>, checked: boolean) => {
    const d = { ...donation } as MultiGatewayDonationInterface;
    d.amount = checked ? fundsTotal + transactionFee : fundsTotal;
    const showFee = checked ? transactionFee : 0;
    coverFeeRef.current = checked;
    setCoverFee(checked);
    setTotal(d.amount);
    setPayFee(showFee);
    setDonation(d);
  }, [donation, fundsTotal, transactionFee]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement> | SelectChangeEvent<string>) => {
    setErrorMessage(undefined);
    const d = { ...donation } as MultiGatewayDonationInterface;
    const value = e.target.value;
    switch (e.target.name) {
      case "method": {
        d.id = value;
        const pm = props.paymentMethods.find(pm => pm.id === value);
        if (pm) {
          d.type = pm.type as "card" | "bank" | "paypal";
          d.provider = DonationHelper.normalizeProvider(pm.provider);
          d.gatewayId = pm.gatewayId || gateway?.id || selectedGatewayObj?.id;
          setPaymentMethodName(`${pm.name} ${pm.last4 ? `****${pm.last4}` : pm.email || ""}`);
        }
        break;
      }
      case "type": setDonationType(value); break;
      case "date": d.billing_cycle_anchor = value ? + new Date(value) : + new Date(); break;
      case "interval":
        setInterval(value);
        d.interval = DonationHelper.getInterval(value);
        break;
      case "notes": d.notes = value; break;
      case "transaction-fee": {
        const element = e.target as HTMLInputElement;
        d.amount = element.checked ? fundsTotal + transactionFee : fundsTotal;
        const showFee = element.checked ? transactionFee : 0;
        setTotal(d.amount);
        setPayFee(showFee);
      }
    }
    setDonation(d);
  }, [donation, props.paymentMethods, fundsTotal, transactionFee, gateway?.id, selectedGatewayObj?.id]);

  const handleCancel = useCallback(() => { setDonationType(undefined); }, []);
  const handleDonationSelect = useCallback((type: string) => {
    const dt = donationType === type ? undefined : type;
    setDonationType(dt);
  }, [donationType]);

  const handleSingleDonationClick = useCallback(() => handleDonationSelect("once"), [handleDonationSelect]);
  const handleRecurringDonationClick = useCallback(() => handleDonationSelect("recurring"), [handleDonationSelect]);

  // Snapshot of gift in flight in provider-agnostic shape.
  const buildContext = useCallback((): ChargeContext => ({
    provider: selectedGateway,
    gatewayId: donation.gatewayId || gateway?.id || selectedGatewayObj?.id,
    churchId: props?.church?.id || "",
    amount: total,
    funds: (donation.funds || []).map((f: any) => ({ id: f.id, amount: f.amount })),
    person: {
      id: donation.person?.id || "",
      email: donation.person?.email || "",
      name: donation.person?.name || ""
    },
    notes: donation?.notes || "",
    church: {
      name: props?.church?.name || "",
      subDomain: props?.church?.subDomain || "",
      churchURL: typeof window !== "undefined" ? window.location.origin : "",
      logo: props?.churchLogo || ""
    },
    recurring: donationType === "recurring",
    interval: donation.interval,
    billingCycleAnchor: donation.billing_cycle_anchor,
    saveCard,
    customerId: props.customerId,
    currency: donation.currency
  }), [
    donation, total, donationType, saveCard, selectedGateway, gateway?.id, selectedGatewayObj?.id, props.church?.id, props.church?.name, props.church?.subDomain, props.churchLogo, props.customerId
  ]);

  const makeDonation = useCallback(async (message: string) => {
    const ctx = buildContext();

    // Need tokenize if no saved-card support, user entering fresh card, or no method selected.
    const needsToken = !!paymentProvider.MemberEntry
      && (!paymentProvider.capabilities.savedCard || useNewCard || !donation.id || donation.id === "");

    const showError = (raw: any) => {
      setShowDonationPreviewModal(false);
      setErrorMessage(Locale.label("donation.common.error") + ": " + cleanErrorMessage(raw));
    };

    let token: PaymentToken;
    if (needsToken) {
      try {
        token = await entryRef.current!.tokenize();
      } catch (e: any) {
        showError(e);
        return;
      }
    } else {
      token = { id: donation.id, type: donation.type, saved: true };
    }

    const { endpoint, body } = paymentProvider.buildChargeRequest(ctx, token);
    let results: any;
    try {
      results = await GiftSubmission.post(endpoint, body);
    } catch (e: any) {
      showError(e);
      return;
    }

    // Freshly-tokenized payment never retries silently on falsy response (prevent double-charge).
    if (needsToken && !results) {
      setShowDonationPreviewModal(false);
      setErrorMessage(Locale.label("donation.kingdomFunding.unexpectedError"));
      return;
    }

    if (paymentProvider.finalizeResult) {
      try {
        const fin = await paymentProvider.finalizeResult(results);
        if (fin.requiresAction) {
          if (fin.success) {
            setShowDonationPreviewModal(false);
            setDonationType(undefined);
            props.donationSuccess(message);
          } else {
            showError(fin.error);
          }
          return;
        }
        results = fin.result;
      } catch (e: any) {
        showError(e);
        return;
      }
    }

    // Always close modal to prevent Donate button hanging with no feedback on unrecognized shapes.
    setShowDonationPreviewModal(false);
    const okStatuses = ["succeeded", "pending", "active", "processing", "CREATED", "COMPLETED", "Approved"];
    if (results?.status && okStatuses.includes(results.status)) {
      setDonationType(undefined);
      props.donationSuccess(message);
    } else if (results?.error || results?.raw?.message || results?.message) {
      setErrorMessage(Locale.label("donation.common.error") + ": " + cleanErrorMessage(results?.error || results?.raw?.message || results?.message));
    } else {
      setErrorMessage(Locale.label("donation.common.error") + ": " + cleanErrorMessage(results));
    }
  }, [buildContext, paymentProvider, donation.id, donation.type, useNewCard, props.donationSuccess]);

  const getTransactionFee = useCallback(async (amount: number, activeGatewayId?: string, provider?: string, paymentMethodType?: "card" | "bank" | "paypal") => {
    if (amount > 0) {
      try {
        const payload: any = { amount, provider, gatewayId: activeGatewayId, currency: gateway?.currency || "USD" };
        if (paymentMethodType === "bank") payload.type = "ach";
        const response = await ApiHelper.post(
          "/donate/fee?churchId=" + (props?.church?.id || ""),
          payload,
          "GivingApi"
        );
        return response.calculatedFee;
      } catch (error) {
        console.log("Error calculating transaction fee: ", error);
        return 0;
      }
    } else {
      return 0;
    }
  }, [props?.church?.id]);

  const handleFundDonationsChange = useCallback((fd: FundDonationInterface[]) => {
    setErrorMessage(undefined);
    setFundDonations(fd);
    let totalAmount = 0;
    const selectedFunds: any = [];
    for (const fundDonation of fd) {
      totalAmount += fundDonation.amount || 0;
      const fund = funds.find((fund: FundInterface) => fund.id === fundDonation.fundId);
      if (fund) {
        selectedFunds.push({ id: fundDonation.fundId, amount: fundDonation.amount || 0, name: fund.name });
      }
    }
    const d = { ...donation };
    d.amount = totalAmount;
    d.funds = selectedFunds;
    setFundsTotal(totalAmount);

    // Clear existing timeout
    if (feeTimeoutRef.current) {
      window.clearTimeout(feeTimeoutRef.current);
    }

    // Set initial totals without fee for immediate UI update
    setTotal(totalAmount);
    setDonation(d);

    // Debounce fee calculation to prevent excessive API calls
    feeTimeoutRef.current = window.setTimeout(async () => {
      const fee = await getTransactionFee(totalAmount, d.gatewayId || gateway?.id || selectedGatewayObj?.id, d.provider || selectedGateway, d.type);
      setTransactionFee(fee);

      // coverFeeRef, not coverFee: the closed-over value goes stale if the checkbox is toggled while this debounce is pending
      if ((gateway && gateway.payFees === true) || coverFeeRef.current) {
        const updatedAmount = totalAmount + fee;
        setTotal(updatedAmount);
        setPayFee(fee);
        setDonation(prev => ({ ...prev, amount: updatedAmount }));
      }
    }, 500);
  }, [donation, funds, gateway, selectedGatewayObj?.id, selectedGateway, getTransactionFee]);

  // ?recurring=1 on a giving link starts on Recurring; the donor still sees both buttons and can switch.
  useEffect(() => {
    if (!canRecur) return;
    if (DonationHelper.isRecurringLink()) setDonationType("recurring");
  }, []);

  useEffect(() => {
    loadFunds();
  }, [loadFunds]);

  useEffect(() => {
    if (props?.church?.id) {
      loadGateway();
    }
  }, [loadGateway]);

  useEffect(() => {
    if (selectedGatewayObj && (gateway?.id !== selectedGatewayObj.id)) {
      setGateway(selectedGatewayObj);
    }
  }, [selectedGatewayObj, gateway?.id]);

  useEffect(() => {
    setDonation((prev) => {
      const nextProvider = prev.provider || selectedGateway;
      const nextGatewayId = selectedGatewayObj?.id || prev.gatewayId;
      if (nextProvider === prev.provider && nextGatewayId === prev.gatewayId) return prev;
      return { ...prev, provider: nextProvider, gatewayId: nextGatewayId, currency: selectedGatewayObj?.currency || "usd" };
    });
  }, [selectedGateway, selectedGatewayObj?.id, selectedGatewayObj?.currency]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (feeTimeoutRef.current) {
        window.clearTimeout(feeTimeoutRef.current);
      }
    };
  }, []);

  const availablePaymentMethods = props.paymentMethods.filter(pm => DonationHelper.normalizeProvider(pm.provider) === selectedGateway);

  // Show inline entry: PayPal always, KF when adding new or none saved.
  const showInlineEntry = !!paymentProvider.MemberEntry
    && (!paymentProvider.capabilities.savedCard || useNewCard || availablePaymentMethods.length === 0);

  // Mobile money has no fee until the church sets one, so there is nothing to offer to cover.
  const noMobileFee = isMobileMoney && transactionFee <= 0;

  if (!fundsLoaded) {
    return <Alert severity="info">{Locale.label("donation.donationForm.loadingSettings", "Loading donation settings…")}</Alert>;
  }

  if (!funds.length) {
    return (
      <Alert severity="warning">
        {Locale.label("donation.donationForm.noFunds", "No donation funds have been configured for this church. Please contact your administrator.")}
      </Alert>
    );
  } else {
    const MemberEntry = paymentProvider.MemberEntry;
    return (
      <>
        <DonationPreviewModal
          show={showDonationPreviewModal}
          onHide={() => setShowDonationPreviewModal(false)}
          handleDonate={makeDonation}
          donation={{
            ...donation,
            person: {
              id: donation.person?.id || "",
              email: donation.person?.email || "",
              name: donation.person?.name || ""
            }
          } as any}
          donationType={donationType || ""}
          payFee={payFee}
          paymentMethodName={paymentMethodName || (paymentProvider.entryLabelKey ? Locale.label(paymentProvider.entryLabelKey) : "")}
          funds={funds}
        />
        <InputBox
          id="donation-form"
          aria-label="donation-box"
          headerIcon="volunteer_activism"
          headerText={Locale.label("donation.donationForm.donate")}
          ariaLabelSave="save-button"
          cancelFunction={donationType ? handleCancel : undefined}
          saveFunction={donationType ? handleSave : undefined}
          saveText={Locale.label("donation.donationForm.preview")}
        >
          <Grid id="donation-type-selector" container spacing={3}>
            <Grid size={{ xs: 12, md: canRecur ? 6 : 12 }}>
              <Button
                id="single-donation-button"
                aria-label="single-donation"
                size="small"
                fullWidth
                style={{ minHeight: "50px" }}
                variant={donationType === "once" ? "contained" : "outlined"}
                onClick={handleSingleDonationClick}
              >
                {Locale.label("donation.donationForm.make")}
              </Button>
            </Grid>
            {canRecur && <Grid size={{ xs: 12, md: 6 }}>
              <Button
                id="recurring-donation-button"
                aria-label="recurring-donation"
                size="small"
                fullWidth
                style={{ minHeight: "50px" }}
                variant={donationType === "recurring" ? "contained" : "outlined"}
                onClick={handleRecurringDonationClick}
              >
                {Locale.label("donation.donationForm.makeRecurring")}
              </Button>
            </Grid>}
          </Grid>
          {donationType && (
            <div id="donation-details" style={{ marginTop: "20px" }}>
              <Grid container spacing={3}>
                {!showInlineEntry ? (
                  <Grid size={{ xs: 12 }}>
                    <FormControl fullWidth>
                      <InputLabel>{Locale.label("donation.donationForm.method")}</InputLabel>
                      <Select
                        id="payment-method-select"
                        label={Locale.label("donation.donationForm.method")}
                        name="method"
                        aria-label="method"
                        value={donation.id}
                        className="capitalize"
                        onChange={(e) => {
                          if (e.target.value === "__new__") {
                            setUseNewCard(true);
                            setPaymentMethodName(Locale.label("donation.donationForm.newCard", "New card"));
                            const d = { ...donation };
                            d.id = "";
                            setDonation(d);
                          } else {
                            // Clear useNewCard when switching back to saved card (prevent tokenize on unsaved iframe).
                            setUseNewCard(false);
                            handleChange(e);
                          }
                        }}
                      >
                        {availablePaymentMethods.map((paymentMethod: PaymentMethod) => (
                          <MenuItem key={paymentMethod.id} value={paymentMethod.id}>
                            {paymentMethod.name} {paymentMethod.last4 ? `****${paymentMethod.last4}` : paymentMethod.email || ""}
                          </MenuItem>
                        ))}
                        {paymentProvider.capabilities.memberNewCard && (
                          <MenuItem value="__new__">
                            <Icon sx={{ mr: 1, fontSize: 18 }}>add_circle</Icon> {Locale.label("donation.donationForm.enterNewCard", "Enter new card")}
                          </MenuItem>
                        )}
                      </Select>
                    </FormControl>
                  </Grid>
                ) : (
                  <Grid size={{ xs: 12 }}>
                    {selectedGatewayObj && (selectedGatewayObj.publicKey || !paymentProvider.descriptor.keyLabels.public) && MemberEntry ? (
                      <>
                        <Typography variant="subtitle1" sx={{ mb: 1 }}>{Locale.label(paymentProvider.entryLabelKey || "donation.kingdomFunding.enterCardDetails")}</Typography>
                        <MemberEntry ref={entryRef} gateway={selectedGatewayObj} getContext={buildContext} />
                        {/* Providers that save implicitly at tokenize get no toggle; it would mislead. */}
                        {paymentProvider.capabilities.savedCard && props.person?.id && !paymentProvider.capabilities.implicitSaveOnTokenize && (
                          <FormGroup sx={{ mt: 1 }}>
                            <FormControlLabel
                              control={<Checkbox checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} />}
                              label={Locale.label("donation.donationForm.saveCard", "Save this card for future donations")}
                            />
                          </FormGroup>
                        )}

                        {paymentProvider.capabilities.savedCard && availablePaymentMethods.length > 0 && (
                          <Button size="small" sx={{ mt: 1 }} onClick={() => {
                            setUseNewCard(false);
                            const d = { ...donation };
                            d.id = availablePaymentMethods[0].id;
                            d.type = availablePaymentMethods[0].type as "card" | "bank" | "paypal";
                            setDonation(d);
                            setPaymentMethodName(`${availablePaymentMethods[0].name} ${availablePaymentMethods[0].last4 ? `****${availablePaymentMethods[0].last4}` : ""}`);
                          }}>
                            {Locale.label("donation.donationForm.useSaved", "Use a saved payment method instead")}
                          </Button>
                        )}
                      </>
                    ) : (
                      <Alert severity="warning">{Locale.label("donation.kingdomFunding.gatewayConfigMissing")}</Alert>
                    )}
                  </Grid>
                )}
              </Grid>
              {donationType === "recurring" && (
                <Grid container spacing={3} style={{ marginTop: 10 }}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                      id="start-date-field"
                      fullWidth
                      name="date"
                      type="date"
                      aria-label="date"
                      label={Locale.label("donation.donationForm.startDate")}
                      value={DateHelper.formatHtml5Date(new Date(donation.billing_cycle_anchor || Date.now()))}
                      onChange={handleChange}
                      onKeyDown={handleKeyDown}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <FormControl fullWidth>
                      <InputLabel>{Locale.label("donation.donationForm.frequency")}</InputLabel>
                      <Select
                        id="frequency-select"
                        label={Locale.label("donation.donationForm.frequency")}
                        name="interval"
                        aria-label="interval"
                        value={interval}
                        onChange={handleChange}
                      >
                        <MenuItem value="one_week">{Locale.label("donation.donationForm.weekly")}</MenuItem>
                        <MenuItem value="two_week">{Locale.label("donation.donationForm.biWeekly")}</MenuItem>
                        <MenuItem value="one_month">{Locale.label("donation.donationForm.monthly")}</MenuItem>
                        <MenuItem value="three_month">{Locale.label("donation.donationForm.quarterly")}</MenuItem>
                        <MenuItem value="one_year">{Locale.label("donation.donationForm.annually")}</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                </Grid>
              )}
              <div id="fund-selection" className="form-group">
                {funds && fundDonations && (
                  <>
                    <h4>{Locale.label("donation.donationForm.fund")}</h4>
                    <FundDonations fundDonations={fundDonations} funds={funds} updatedFunction={handleFundDonationsChange} currency={gateway?.currency} />
                  </>
                )}
                {fundsTotal > 0 && (
                  <>
                    {noMobileFee ? null : (gateway?.payFees === true) ? (
                      <Typography fontSize={14} fontStyle="italic">
                        *{Locale.label("donation.donationForm.fees").replace("{}", CurrencyHelper.formatCurrencyWithLocale(transactionFee, gateway?.currency || "USD"))}
                      </Typography>
                    ) : (
                      <FormGroup>
                        <FormControlLabel
                          control={<Checkbox checked={coverFee} />}
                          name="transaction-fee"
                          label={Locale.label("donation.donationForm.cover").replace("{}", CurrencyHelper.formatCurrencyWithLocale(transactionFee, gateway?.currency || "USD"))}
                          onChange={handleCheckChange}
                        />
                      </FormGroup>
                    )}
                    <p>{Locale.label("donation.donationForm.total")}: {CurrencyHelper.formatCurrencyWithLocale(total, gateway?.currency || "USD")}</p>
                  </>
                )}
                <TextField
                  id="donation-notes"
                  fullWidth
                  label={Locale.label("donation.kingdomFunding.memo")}
                  multiline
                  aria-label="note"
                  name="notes"
                  value={donation.notes || ""}
                  onChange={handleChange}
                  onKeyDown={handleKeyDown}
                />
              </div>
              {errorMessage && <ErrorMessages errors={[errorMessage]}></ErrorMessages>}
            </div>
          )}
        </InputBox>
      </>
    );
  }
};

// Apply provider SDK wrapper (loaded from the gateway config) around the provider-agnostic inner form.
export const MultiGatewayDonationForm: React.FC<Props> = (props) => {
  const gateway = props?.paymentGateways?.find(g => g.enabled !== false) || null;
  const provider = getPaymentProvider(gateway?.provider);
  const Wrapper = provider.MemberWrapper;
  const inner = <MultiGatewayDonationInner {...props} />;
  return Wrapper ? <Wrapper gateway={gateway}>{inner}</Wrapper> : inner;
};
