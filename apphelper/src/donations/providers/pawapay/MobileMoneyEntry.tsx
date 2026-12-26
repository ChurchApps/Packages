"use client";

import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl,
  InputAdornment, InputLabel, ListSubheader, MenuItem, Select, TextField, Typography
} from "@mui/material";
import { CurrencyHelper } from "@churchapps/helpers";
import { Locale } from "../../helpers";
import { MobileMoneyPayment } from "./mobileMoneyPayment";
import type { MobileNetwork, MobilePaymentStatus } from "./mobileMoneyPayment";
import type { MemberEntryHandle, MemberEntryProps, PaymentToken } from "../types";

// The networks answer in English and sometimes French; nothing here depends on the page's own language list.
const instructionsFor = (network?: MobileNetwork): string[] => {
  const all = network?.instructions || {};
  const language = (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en").slice(0, 2).toLowerCase();
  return all[language] || all.en || Object.values(all)[0] || [];
};

// Network and phone number, and the dialog that waits while the donor approves the payment on their phone.
export const MobileMoneyEntry = forwardRef<MemberEntryHandle, MemberEntryProps>(({ gateway, getContext }, ref) => {
  const [networks, setNetworks] = useState<MobileNetwork[] | null>(null);
  const [networkCode, setNetworkCode] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [waiting, setWaiting] = useState<MobilePaymentStatus | null>(null);
  const payment = useRef<MobileMoneyPayment | null>(null);
  if (!payment.current) payment.current = new MobileMoneyPayment();
  const churchId = getContext?.()?.churchId || "";
  const network = networks?.find((n) => n.code === networkCode);

  useEffect(() => {
    if (!churchId) return;
    let active = true;
    MobileMoneyPayment.loadNetworks(churchId, gateway?.id)
      .then((list) => {
        if (!active) return;
        setNetworks(list);
        const open = list.filter((n) => n.available);
        if (open.length === 1) setNetworkCode(open[0].code);
      })
      .catch(() => { if (active) setNetworks([]); });
    return () => { active = false; };
  }, [churchId, gateway?.id]);

  useEffect(() => () => payment.current?.stop(), []);

  const checkEntry = (amount: number): string | null => {
    if (!network) return Locale.label("donation.mobileMoney.networkRequired", "Please choose your mobile money network.");
    if (phone.replace(/\D/g, "").length < 7) return Locale.label("donation.mobileMoney.phoneRequired", "Please enter your mobile money phone number.");
    if (network.authType === "PREAUTH" && !code.trim()) return Locale.label("donation.mobileMoney.codeRequired", "Please enter the code from your network.");
    const money = (value: number) => CurrencyHelper.formatCurrencyWithLocale(value, gateway?.currency || "usd");
    if (network.decimals === 0 && !Number.isInteger(Math.round(amount * 100) / 100)) return Locale.label("donation.mobileMoney.wholeAmount", "{} only accepts whole amounts.").replace("{}", network.name);
    if (amount < network.min) return Locale.label("donation.mobileMoney.tooLow", "The smallest payment this network accepts is {}.").replace("{}", money(network.min));
    if (network.max > 0 && amount > network.max) return Locale.label("donation.mobileMoney.tooHigh", "The largest payment this network accepts is {}.").replace("{}", money(network.max));
    return null;
  };

  useImperativeHandle(ref, () => ({
    tokenize: async (): Promise<PaymentToken> => {
      const ctx = getContext?.();
      if (!ctx?.amount) throw new Error(Locale.label("donation.mobileMoney.failed", "The payment did not go through. Please try again."));
      const problem = checkEntry(ctx.amount);
      if (problem) throw new Error(problem);
      try {
        return await payment.current!.pay(ctx, { network: networkCode, phone: phone.trim(), code: code.trim() || undefined }, setWaiting);
      } finally {
        setWaiting(null);
      }
    }
  }));

  if (!networks) return <Box sx={{ textAlign: "center", py: 2 }}><CircularProgress size={24} /></Box>;
  if (!networks.some((n) => n.available)) return <Alert severity="warning">{Locale.label("donation.mobileMoney.unavailable", "Mobile money is not available right now. Please try again later.")}</Alert>;

  const countries = [...new Set(networks.map((n) => n.country))];
  const items: React.ReactNode[] = [];
  countries.forEach((country) => {
    const inCountry = networks.filter((n) => n.country === country);
    if (countries.length > 1) items.push(<ListSubheader key={country}>{inCountry[0].countryName}</ListSubheader>);
    inCountry.forEach((n) => items.push(
      <MenuItem key={n.code} value={n.code} disabled={!n.available} data-testid={`mobile-network-${n.code}`}>
        {n.name}{n.available ? "" : ` (${Locale.label("donation.mobileMoney.networkDown", "not available right now")})`}
      </MenuItem>
    ));
  });
  const steps = instructionsFor(network);
  const stepList = steps.length > 0 && (
    <Box component="ol" sx={{ pl: 2.5, my: 1 }}>{steps.map((step, i) => <Typography component="li" variant="body2" key={i}>{step}</Typography>)}</Box>
  );

  return (
    <Box data-testid="mobile-money-entry">
      <FormControl fullWidth>
        <InputLabel id="mobile-network-label">{Locale.label("donation.mobileMoney.network", "Mobile money network")}</InputLabel>
        <Select labelId="mobile-network-label" label={Locale.label("donation.mobileMoney.network", "Mobile money network")} value={networkCode} onChange={(e) => setNetworkCode(e.target.value)} data-testid="mobile-network-select">
          {items}
        </Select>
      </FormControl>
      <TextField
        fullWidth
        type="tel"
        sx={{ mt: 2 }}
        label={Locale.label("donation.mobileMoney.phone", "Mobile money phone number")}
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        autoComplete="tel"
        inputProps={{ inputMode: "tel", "data-testid": "mobile-money-phone" }}
        InputProps={network?.prefix && !/^\s*(\+|00)/.test(phone) ? { startAdornment: <InputAdornment position="start">+{network.prefix}</InputAdornment> } : undefined}
      />
      {network?.authType === "PREAUTH" && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2">{Locale.label("donation.mobileMoney.codeHelp", "This network needs a one-time code first:")}</Typography>
          {stepList}
          <TextField fullWidth label={Locale.label("donation.mobileMoney.code", "Code from your network")} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" inputProps={{ "data-testid": "mobile-money-code" }} />
        </Box>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        {network?.authType === "REDIRECT_AUTH"
          ? Locale.label("donation.mobileMoney.redirectHint", "You will approve the payment with {}.").replace("{}", network.name)
          : Locale.label("donation.mobileMoney.hint", "You will be asked to approve the payment on this phone.")}
      </Typography>

      <Dialog open={!!waiting} maxWidth="xs" fullWidth aria-labelledby="mobile-money-title" data-testid="mobile-money-waiting">
        <DialogTitle id="mobile-money-title">{Locale.label("donation.mobileMoney.waitingTitle", "Approve the payment")}</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1 }}>
            {network?.authType === "REDIRECT_AUTH"
              ? Locale.label("donation.mobileMoney.redirectWaiting", "Open {} to approve the payment, then come back to this page.").replace("{}", network.name)
              : Locale.label("donation.mobileMoney.waiting", "Check the phone {} and enter your mobile money PIN to approve the payment.").replace("{}", phone)}
          </Typography>
          {network?.authType === "PROVIDER_AUTH" && stepList}
          {waiting?.authorizationUrl && (
            <Button fullWidth variant="contained" href={waiting.authorizationUrl} target="_blank" rel="noopener" data-testid="mobile-money-authorize">
              {Locale.label("donation.mobileMoney.open", "Open {}").replace("{}", network?.name || "")}
            </Button>
          )}
          <Box role="status" sx={{ display: "flex", alignItems: "center", gap: 1.5, mt: 2 }}>
            <CircularProgress size={22} />
            <Typography variant="body2" color="text.secondary">{Locale.label("donation.mobileMoney.keepOpen", "Waiting for your approval. Please keep this page open.")}</Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { payment.current?.stop(); setWaiting(null); }} data-testid="mobile-money-stop">{Locale.label("donation.mobileMoney.stop", "Stop waiting")}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
});
MobileMoneyEntry.displayName = "MobileMoneyEntry";
