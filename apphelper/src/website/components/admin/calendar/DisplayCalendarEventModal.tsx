"use client";

import { Dialog, DialogContent, DialogActions, Typography, Box, Button } from "@mui/material";
import { DateHelper, ApiHelper } from "../../../..";
import { MarkdownPreviewLight } from "../../../../markdown";
import type { CuratedEventWithEventInterface } from "@churchapps/helpers";
import { Locale } from "../../../../helpers/Locale";

interface Props {
  event: CuratedEventWithEventInterface;
  mode: "view" | "edit";
  curatedCalendarId?: string;
  onDone?: () => void;
}

export function DisplayCalendarEventModal(props: Props) {
  const getDisplayTime = () => {
    let result = "";
    if (!props.event.start || !props.event.end) return result;
    if (props.event.allDay) {
      const prettyStartDate = DateHelper.prettyDate(props.event.start);
      const prettyEndDate = DateHelper.prettyDate(props.event.end);
      if (prettyStartDate === prettyEndDate) result = prettyStartDate;
      else result = `${prettyStartDate} - ${prettyEndDate}`;
    } else {
      const prettyStart = DateHelper.prettyDateTime(props.event.start);
      const prettyEnd = DateHelper.prettyDateTime(props.event.end);
      const prettyEndTime = DateHelper.prettyTime(props.event.end);
      const startDate = DateHelper.prettyDate(props.event.start);
      const endDate = DateHelper.prettyDate(props.event.end);
      if (startDate === endDate) result = `${prettyStart} - ${prettyEndTime}`;
      else result = `${prettyStart} - ${prettyEnd}`;
    }
    return result;
  };

  const handleDelete = () => {
    if (confirm(Locale.label("eventCalendar.confirmDelete", "Are you sure you wish to delete this event?"))) {
      ApiHelper.delete("/curatedEvents/calendar/" + props.curatedCalendarId + "/event/" + props.event.id, "ContentApi").then(() => {
        if (props.onDone) props.onDone();
      });
    }
  };

  return (
    <Dialog open={true} onClose={props.onDone} fullWidth scroll="body">
      <DialogContent>
        <Box borderLeft={5} borderRadius={1} borderColor="#1976d2" padding={2} paddingBottom={0}>
          <Typography variant="h5" fontWeight={550} marginBottom={1}>{props.event.title}</Typography>
          <i>{getDisplayTime()}</i>
          <Box marginTop={2}><MarkdownPreviewLight value={props.event?.description || ""} /></Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={props.onDone} data-testid="calendar-event-cancel-button">{Locale.label("common.cancel", "Cancel")}</Button>
        {props.event.eventId && props.mode === "edit" && <Button variant="contained" onClick={handleDelete} data-testid="calendar-event-delete-button">{Locale.label("common.delete", "Delete")}</Button>}
      </DialogActions>
    </Dialog>
  );
}
