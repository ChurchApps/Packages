"use client";

import "react-big-calendar/lib/css/react-big-calendar.css";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup } from "@mui/material";
import { useState } from "react";
import { Locale } from "../../../helpers/Locale";

interface Props {
  action: string;
  onDone?: (editType:string) => void;
}

export function EditRecurringModal(props: Props) {
  const [editType, setEditType] = useState("this");

  return (
    <Dialog open={true} onClose={props.onDone}>
      <DialogTitle>{props.action === "delete" ? Locale.label("eventCalendar.deleteRecurringEvent", "Delete Recurring Event") : Locale.label("eventCalendar.editRecurringEvent", "Edit Recurring Event")}</DialogTitle>
      <DialogContent>
        <RadioGroup defaultValue="this" onChange={(e) => { setEditType(e.target.value); }}>
          <FormControlLabel value="this" control={<Radio />} label={Locale.label("eventCalendar.justThisDate", "Just this date")} />
          <FormControlLabel value="future" control={<Radio />} label={Locale.label("eventCalendar.followingDates", "This and all following dates")} />
          <FormControlLabel value="all" control={<Radio />} label={Locale.label("eventCalendar.allDates", "All dates")} />
        </RadioGroup>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { if (props.onDone) props.onDone("none"); }} data-testid="edit-recurring-cancel-button">{Locale.label("common.cancel", "Cancel")}</Button>
        <Button onClick={() => { if (props.onDone) props.onDone(editType); }} color="primary" data-testid="edit-recurring-save-button">{Locale.label("common.save", "Save")}</Button>
      </DialogActions>
    </Dialog>
  );
}
