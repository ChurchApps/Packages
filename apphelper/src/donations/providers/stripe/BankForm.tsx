"use client";

import React, { useState } from "react";
import { FormControl, Grid, InputLabel, MenuItem, Select, TextField, Button, CircularProgress, Box, Typography } from "@mui/material";
import type { SelectChangeEvent } from "@mui/material";
import { useStripe } from "@stripe/react-stripe-js";
import { InputBox, ErrorMessages } from "../../../index";
import { ApiHelper } from "@churchapps/helpers";
import { Locale, StripePaymentMethod, PaymentGateway } from "../../helpers";
import { collectStripeBank, isPadCurrency } from "./stripeBank";
import { PersonInterface, PaymentMethodInterface, StripeBankAccountInterface, StripeBankAccountUpdateInterface, StripeBankAccountVerifyInterface } from "@churchapps/helpers";

interface Props {
  bank: StripePaymentMethod;
  showVerifyForm: boolean;
  customerId: string;
  person: PersonInterface;
  setMode: any;
  deletePayment: any;
  updateList: (message?: string) => void;
  gateway?: PaymentGateway;
  // New prop to enable Financial Connections flow
  useFinancialConnections?: boolean;
}

export const BankForm: React.FC<Props> = (props) => {
  const stripe = useStripe();
  const [bankAccount, setBankAccount] = useState<StripeBankAccountInterface>({ account_holder_name: props.bank.account_holder_name, account_holder_type: props.bank.account_holder_type, country: "US", currency: (props.gateway?.currency || "usd").toLowerCase() } as StripeBankAccountInterface);
  const [paymentMethod] = useState<PaymentMethodInterface>({
    customerId: props.customerId,
    personId: props.person.id,
    email: props.person.contactInfo.email,
    name: props.person.name.display,
    provider: (props.bank.provider as "stripe" | "paypal") || "stripe",
    gatewayId: props.bank.gatewayId || props.gateway?.id
  });
  const [updateBankData] = useState<StripeBankAccountUpdateInterface>({
    paymentMethodId: props.bank.id,
    customerId: props.customerId,
    personId: props.person.id,
    bankData: { account_holder_name: props.bank.account_holder_name || "", account_holder_type: props.bank.account_holder_type || "individual" }
  } as StripeBankAccountUpdateInterface);
  const [verifyBankData, setVerifyBankData] = useState<StripeBankAccountVerifyInterface>({
    paymentMethodId: props.bank.id,
    customerId: props.customerId,
    amountData: { amounts: [] }
  });
  const [showSave, setShowSave] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const handleCancel = () => { props.setMode("display"); };
  const handleDelete = () => { props.deletePayment(); };
  const handleSave = () => {
    setShowSave(false);
    if (props.showVerifyForm) verifyBank();
    else if (props.bank.id) updateBank();
    else createBank();
  };

  // New method using Financial Connections (recommended)
  const createBankWithFinancialConnections = async () => {
    if (!stripe) {
      setErrorMessage(Locale.label("donation.payment.stripeUnavailable", "Stripe is not available"));
      setShowSave(true);
      return;
    }

    setIsConnecting(true);
    setErrorMessage(null);

    try {
      // Step 1: Create ACH SetupIntent on the backend
      const setupIntentResponse = await ApiHelper.post("/paymentmethods/ach-setup-intent", {
        personId: props.person.id,
        customerId: props.customerId,
        email: props.person.contactInfo.email,
        name: props.person.name.display,
        gatewayId: props.gateway?.id
      }, "GivingApi");

      if (setupIntentResponse?.error) {
        setErrorMessage(setupIntentResponse.error);
        setIsConnecting(false);
        setShowSave(true);
        return;
      }

      const { clientSecret } = setupIntentResponse;

      const { error: confirmError, setupIntent } = await collectStripeBank(stripe, clientSecret, props.gateway?.currency, {
        name: bankAccount.account_holder_name || props.person.name.display,
        email: props.person.contactInfo.email || ""
      });

      if (confirmError) {
        setErrorMessage(confirmError.message || Locale.label("donation.bankForm.confirmFailed", "Failed to confirm bank account"));
        setIsConnecting(false);
        setShowSave(true);
        return;
      }

      if (setupIntent?.status === "succeeded") {
        props.updateList(Locale.label("donation.bankForm.added"));
        props.setMode("display");
      } else if (setupIntent?.status === "requires_action" || setupIntent?.next_action?.type === "verify_with_microdeposits") {
        // Bank requires micro-deposit verification (for some banks that don't support instant verification)
        props.updateList(Locale.label("donation.bankForm.microDeposits", "This bank account is not ready to give from yet. Stripe is sending it a small deposit, which takes 1 to 2 business days. Follow the link in Stripe's email to confirm it."));
        props.setMode("display");
      } else {
        setErrorMessage(Locale.label("donation.bankForm.unexpectedStatus", "Unexpected status: {}").replace("{}", String(setupIntent?.status)));
      }
    } catch (error: any) {
      setErrorMessage(error.message || Locale.label("donation.bankForm.connectError", "Error connecting bank account"));
      console.error(error);
    }

    setIsConnecting(false);
    setShowSave(true);
  };

  // Legacy method using bank tokens (deprecated - kept for backward compatibility)
  const createBankLegacy = async () => {
    if (!stripe) {
      setErrorMessage(Locale.label("donation.payment.stripeUnavailable", "Stripe is not available"));
      setShowSave(true);
      return;
    }

    if (!bankAccount.routing_number || !bankAccount.account_number) {
      setErrorMessage(Locale.label("donation.bankForm.validate.accountNumber"));
    } else {
      try {
        const response = await stripe.createToken("bank_account", bankAccount);
        if (response?.error?.message) {
          setErrorMessage(response.error.message);
        } else if (response?.token?.id) {
          const pm: PaymentMethodInterface = {
            ...paymentMethod,
            id: response.token.id,
            provider: paymentMethod.provider || "stripe",
            gatewayId: paymentMethod.gatewayId || props.gateway?.id
          };
          const result = await ApiHelper.post("/paymentmethods/addbankaccount", pm, "GivingApi");
          if (result?.raw?.message) {
            setErrorMessage(result.raw.message);
          } else {
            props.updateList(Locale.label("donation.bankForm.added"));
            props.setMode("display");
          }
        } else {
          setErrorMessage(Locale.label("donation.bankForm.tokenFailed", "Failed to create token"));
        }
      } catch (error) {
        setErrorMessage(Locale.label("donation.bankForm.tokenError", "Error creating bank token"));
        console.error(error);
      }
    }
    setShowSave(true);
  };

  // Wrapper function that chooses the appropriate method
  const createBank = async () => {
    // Default to Financial Connections (new flow), fall back to legacy if explicitly disabled
    if (props.useFinancialConnections !== false) {
      await createBankWithFinancialConnections();
    } else {
      await createBankLegacy();
    }
  };

  const updateBank = async () => {
    if (!bankAccount.account_holder_name || bankAccount.account_holder_name === "") {
      setErrorMessage(Locale.label("donation.bankForm.validate.holderName"));
    } else {
      try {
        const bank = { ...updateBankData };
        bank.bankData.account_holder_name = bankAccount.account_holder_name;
        bank.bankData.account_holder_type = bankAccount.account_holder_type;
        const response = await ApiHelper.post(
          "/paymentmethods/updatebank",
          { ...bank, gatewayId: props.bank.gatewayId || props.gateway?.id, provider: props.bank.provider || "stripe" },
          "GivingApi"
        );
        if (response?.raw?.message) {
          setErrorMessage(response.raw.message);
        } else {
          props.updateList(Locale.label("donation.bankForm.updated"));
          props.setMode("display");
        }
      } catch (error) {
        setErrorMessage(Locale.label("donation.bankForm.updateError", "Error updating bank account"));
        console.error(error);
      }
    }
    setShowSave(true);
  };

  const verifyBank = async () => {
    const amounts = verifyBankData?.amountData?.amounts;
    if (amounts && amounts.length === 2 && amounts[0] !== "" && amounts[1] !== "") {
      try {
        const response = await ApiHelper.post(
          "/paymentmethods/verifyBank",
          { ...verifyBankData, gatewayId: props.bank.gatewayId || props.gateway?.id, provider: props.bank.provider || "stripe" },
          "GivingApi"
        );
        if (response?.raw?.message) {
          setErrorMessage(response.raw.message);
        } else {
          props.updateList(Locale.label("donation.bankForm.verified"));
          props.setMode("display");
        }
      } catch (error) {
        setErrorMessage(Locale.label("donation.bankForm.verifyError", "Error verifying bank account"));
        console.error(error);
      }
    } else {
      setErrorMessage(Locale.label("donation.bankForm.bothDepositsRequired", "Both deposit amounts are required."));
    }
    setShowSave(true);
  };

  const isPad = isPadCurrency(props.gateway?.currency);
  const getHeaderText = () => props.bank.id
    ? `${props.bank.name?.toUpperCase() || Locale.label("donation.paymentMethods.bank", "Bank").toUpperCase()} ****${props.bank.last4 || ""}`
    : Locale.label("donation.bankForm.addNew", "Add New Bank Account");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement> | SelectChangeEvent<string>) => {
    const bankData = { ...bankAccount };
    const inputData = { [e.target.name]: e.target.value };
    setBankAccount({ ...bankData, ...inputData });
    setShowSave(true);
  };

  const handleKeyPress = (e: React.KeyboardEvent<any>) => {
    const pattern = /^\d+$/;
    if (!pattern.test(e.key)) e.preventDefault();
  };

  const handleVerify = (e: React.ChangeEvent<HTMLInputElement>) => {
    const verifyData = { ...verifyBankData };
    if (e.currentTarget.name === "amount1") verifyData.amountData.amounts[0] = e.currentTarget.value;
    if (e.currentTarget.name === "amount2") verifyData.amountData.amounts[1] = e.currentTarget.value;
    setVerifyBankData(verifyData);
  };

  const getForm = () => {
    if (props.showVerifyForm) {
      return (<>
        <p>{Locale.label("donation.bankForm.twoDeposits")}</p>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth aria-label="amount1" label={Locale.label("donation.bankForm.firstDeposit")} name="amount1" placeholder="00" inputProps={{ maxLength: 2 }} onChange={handleVerify} onKeyPress={handleKeyPress} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth aria-label="amount2" label={Locale.label("donation.bankForm.secondDeposit")} name="amount2" placeholder="00" inputProps={{ maxLength: 2 }} onChange={handleVerify} onKeyPress={handleKeyPress} />
          </Grid>
        </Grid>
      </>);
    } else if (!props.bank.id && props.useFinancialConnections !== false) {
      // New Financial Connections flow for adding bank accounts
      return (
        <Box sx={{ textAlign: "center", py: 2 }}>
          <Typography variant="body1" sx={{ mb: 2 }}>
            {isPad ? Locale.label("donation.bankForm.padConnect", "Securely add your Canadian bank account for pre-authorized debit.") : Locale.label("donation.bankForm.connectSecurely", "Securely connect your bank account using Stripe Financial Connections.")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {isPad ? Locale.label("donation.bankForm.padConnectNote", "You'll enter your institution, transit and account numbers and accept a debit mandate. Your details are handled by Stripe.") : Locale.label("donation.bankForm.connectSecurelyNote", "You'll be redirected to log in to your bank and authorize the connection. Your bank credentials are never shared with us.")}
          </Typography>
          {isConnecting ? (
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 2 }}>
              <CircularProgress size={24} />
              <Typography>{Locale.label("donation.bankForm.connecting", "Connecting to your bank...")}</Typography>
            </Box>
          ) : (
            <Button
              variant="contained"
              color="primary"
              onClick={createBankWithFinancialConnections}
              disabled={!stripe}
              sx={{ minWidth: 200 }}
            >
              {Locale.label("donation.bankForm.connect", "Connect Bank Account")}
            </Button>
          )}
        </Box>
      );
    } else {
      // Editing existing bank account or legacy manual entry flow
      let accountDetails = <></>;
      if (!props.bank.id && props.useFinancialConnections === false) {
        // Legacy manual entry (only if Financial Connections is explicitly disabled)
        accountDetails = (
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }} style={{ marginBottom: "20px" }}>
              <TextField fullWidth label={Locale.label("donation.bankForm.routingNumber")} type="number" name="routing_number" aria-label="routing-number" placeholder={Locale.label("donation.bankForm.routingNumber", "Routing Number")} className="form-control" onChange={handleChange} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }} style={{ marginBottom: "20px" }}>
              <TextField fullWidth label={Locale.label("donation.bankForm.accountNumber")} type="number" name="account_number" aria-label="account-number" placeholder={Locale.label("donation.bankForm.accountNumber", "Account Number")} className="form-control" onChange={handleChange} />
            </Grid>
          </Grid>
        );
      }
      return (<>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }} style={{ marginBottom: "20px" }}>
            <TextField fullWidth label={Locale.label("donation.bankForm.name", "Account Holder Name")} name="account_holder_name" required aria-label="account-holder-name" placeholder={Locale.label("donation.bankForm.name", "Account Holder Name")} value={bankAccount.account_holder_name || ""} className="form-control" onChange={handleChange} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }} style={{ marginBottom: "20px" }}>
            <FormControl fullWidth>
              <InputLabel>{Locale.label("donation.bankForm.name")}</InputLabel>
              <Select label={Locale.label("donation.bankForm.name")} name="account_holder_type" aria-label="account-holder-type" value={bankAccount.account_holder_type || ""} onChange={handleChange}>
                <MenuItem value="individual">{Locale.label("donation.bankForm.individual")}</MenuItem>
                <MenuItem value="company">{Locale.label("donation.bankForm.company")}</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
        {accountDetails}
      </>);
    }
  };

  // Determine if we should show the save button
  // Hide it when using Financial Connections for new accounts (it has its own button)
  const showSaveButton = props.bank.id || props.showVerifyForm || props.useFinancialConnections === false;

  return (
    <InputBox headerIcon="volunteer_activism" headerText={getHeaderText()} ariaLabelSave="save-button" ariaLabelDelete="delete-button" cancelFunction={handleCancel} saveFunction={showSaveButton && showSave ? handleSave : undefined} deleteFunction={props.bank.id && !props.showVerifyForm ? handleDelete : undefined}>
      {errorMessage && <ErrorMessages errors={[errorMessage]}></ErrorMessages>}
      <div>
        {!props.bank.id && props.useFinancialConnections === false && <p>{Locale.label("donation.bankForm.needVerified")}</p>}
        {getForm()}
      </div>
    </InputBox>
  );

};
