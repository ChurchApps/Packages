"use client";

import React, { useState, useEffect } from "react";
import { DateHelper, CurrencyHelper } from "@churchapps/helpers";
import { DonationHelper, Locale } from "../helpers";
import type { MultiGatewayDonationInterface } from "../helpers";
import { Table, TableBody, TableRow, TableCell, Dialog, DialogTitle, DialogContent, DialogActions, Button } from "@mui/material";

interface Props {
  show: boolean;
  onHide: () => void;
  handleDonate: (message: string) => void;
  donation: MultiGatewayDonationInterface;
  donationType: string;
  paymentMethodName: string;
  funds: any;
  payFee: number;
}

export const DonationPreviewModal: React.FC<Props> = (props) => {
  const donationType: any = { once: Locale.label("donation.preview.oneTimeDonation", "One-time Donation"), recurring: Locale.label("donation.preview.recurringDonation", "Recurring Donation") };
  const [isLoading, setLoading] = useState<boolean>(false);

  useEffect(() => { if (props.show) setLoading(false); }, [props.show]);

  const handleClick = () => {
    setLoading(true);
    let message = Locale.label("donation.preview.thankYou", "Thank you for your donation.");
    if (props.donationType === "recurring") message = Locale.label("donation.preview.recurringCreated", "Recurring donation created. Thank you for your donation.");
    props.handleDonate(message);
  };

  const formatInterval = () => {
    return DonationHelper.formatInterval(props.donation.interval?.interval_count || 1, props.donation.interval?.interval || "month");
  };

  return (
    <Dialog
      open={props.show}
      onClose={props.onHide}
      aria-labelledby="donation-preview-title"
      aria-describedby="donation-preview-content"
    >
      <DialogTitle id="donation-preview-title">{Locale.label("donation.preview.title", "Donation Preview")}</DialogTitle>
      <DialogContent id="donation-preview-content">
        <Table>
          <TableBody>
            <TableRow><TableCell>{Locale.label("person.name")}:</TableCell><TableCell>{props.donation.person?.name || ""}</TableCell></TableRow>
            <TableRow><TableCell>{Locale.label("donation.preview.method")}:</TableCell><TableCell className="capitalize">{props.paymentMethodName}</TableCell></TableRow>
            <TableRow><TableCell>{Locale.label("donation.preview.type")}:</TableCell><TableCell>{donationType[props.donationType]}</TableCell></TableRow>
            {props.donationType === "once"
              && <TableRow><TableCell>{Locale.label("donation.preview.date")}:</TableCell><TableCell>{props.donation.billing_cycle_anchor ? DateHelper.formatHtml5Date(new Date(props.donation.billing_cycle_anchor)) : ""}</TableCell></TableRow>
            }
            <TableRow><TableCell>{Locale.label("donation.preview.notes")}:</TableCell><TableCell>{props.donation.notes || ""}</TableCell></TableRow>
            {props.donationType === "recurring"
              && <>
                <TableRow><TableCell>{Locale.label("donation.preview.startingOn")}:</TableCell><TableCell>{props.donation.billing_cycle_anchor ? DateHelper.formatHtml5Date(new Date(props.donation.billing_cycle_anchor)) : ""}</TableCell></TableRow>
                <TableRow><TableCell>{Locale.label("donation.preview.every")}:</TableCell><TableCell className="capitalize">{formatInterval()}</TableCell></TableRow>
              </>
            }
            <TableRow><TableCell>{Locale.label("donation.preview.funds")}:</TableCell><TableCell>{props.donation.funds?.map((fund: any) => <p key={fund.id || fund.name}>{CurrencyHelper.formatCurrencyWithLocale(fund.amount, props.donation?.currency || "usd")} - {fund.name}</p>)}</TableCell></TableRow>
            {props.payFee > 0 && <TableRow><TableCell>{Locale.label("donation.preview.fee")}:</TableCell><TableCell>{CurrencyHelper.formatCurrencyWithLocale(props.payFee, props.donation?.currency || "usd")}</TableCell></TableRow>}
            <TableRow><TableCell>{Locale.label("donation.preview.total")}:</TableCell><TableCell><h4>{CurrencyHelper.formatCurrencyWithLocale(props.donation.amount || 0, props.donation?.currency || "usd")}</h4></TableCell></TableRow>
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onHide} variant="outlined" aria-label="cancel-button">{Locale.label("donation.common.cancel")}</Button>
        <Button onClick={handleClick} variant="contained" aria-label="donate-button" disabled={isLoading}>{Locale.label("donation.preview.donate")}</Button>
      </DialogActions>
    </Dialog>
  );
};
