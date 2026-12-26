"use client";

import React from "react";
import { FundDonationInterface, FundInterface, CurrencyHelper } from "@churchapps/helpers";
import { FormControl, Grid, Icon, InputAdornment, InputLabel, MenuItem, Select, TextField, Typography, IconButton } from "@mui/material";
import type { SelectChangeEvent } from "@mui/material";
import { Locale } from "../helpers";

interface Props {
  fundDonation: FundDonationInterface,
  funds: FundInterface[],
  index: number,
  updatedFunction: (fundDonation: FundDonationInterface, index: number) => void,
  removeFunction?: (index: number) => void,
  params?: any,
  currency?: string,
  hideFundSelect?: boolean,
}

export const FundDonation: React.FC<Props> = (props) => {

  const getOptions = () => {
    const result = [];
    for (let i = 0; i < props.funds.length; i++) {
      const getDisabled = (props?.params?.fundId && props.params.fundId !== "") ? props.params.fundId !== props.funds[i].id : false;
      result.push(<MenuItem key={props.funds[i].id} value={props.funds[i].id} disabled={getDisabled}>{props.funds[i].name}</MenuItem>);
    }
    return result;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement> | SelectChangeEvent<string>) => {
    const fd = { ...props.fundDonation };
    switch (e.target.name) {
      case "amount":
        fd.amount = parseFloat(e.target.value.replace("$", "").replace(",", ""));
        break;
      case "fund":
        fd.fundId = e.target.value;
        break;
    }
    props.updatedFunction(fd, props.index);
  };

  const description = props.funds.find((f) => f.id === props.fundDonation.fundId)?.description?.trim();

  return (
    <>
      <Grid container spacing={1} alignItems="center" sx={{ mb: description ? 1 : 2 }}>
        <Grid size={{ xs: (props.removeFunction && props.hideFundSelect) ? 10 : 12, md: props.hideFundSelect ? (props.removeFunction ? 11 : 12) : 5 }}>
          <TextField fullWidth name="amount" label={Locale.label("donation.fundDonations.amount")} type="number" disabled={props.params?.amount && props.params.amount !== ""} aria-label="amount" lang="en-150" value={props.fundDonation.amount || ""} onChange={handleChange} InputProps={{ startAdornment: <InputAdornment position="start">{props.currency ? CurrencyHelper.getCurrencySymbol(props.currency) : "$"}</InputAdornment> }} />
        </Grid>
        {!props.hideFundSelect && (
          <Grid size={{ xs: props.removeFunction ? 10 : 12, md: 6 }}>
            <FormControl fullWidth>
              <InputLabel>{Locale.label("donation.fundDonations.fund")}</InputLabel>
              <Select fullWidth label={Locale.label("donation.fundDonations.fund")} name="fund" aria-label="fund" value={props.fundDonation.fundId} onChange={handleChange}>
                {getOptions()}
              </Select>
            </FormControl>
          </Grid>
        )}
        {props.removeFunction && (
          <Grid size={{ xs: 2, md: 1 }} sx={{ display: "flex", justifyContent: "flex-end" }}>
            <IconButton onClick={() => props.removeFunction?.(props.index)} color="error" aria-label="remove">
              <Icon>delete</Icon>
            </IconButton>
          </Grid>
        )}
      </Grid>
      {description && (
        <Typography variant="body2" color="text.secondary" data-testid="fund-description" sx={{ mb: 2, whiteSpace: "pre-line" }}>{description}</Typography>
      )}
    </>
  );
};

