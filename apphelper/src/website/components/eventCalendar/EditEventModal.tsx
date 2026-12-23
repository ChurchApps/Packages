"use client";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { ApiHelper, DateHelper, ErrorMessages, EventHelper } from "../../..";
import { MarkdownEditor } from "../../../markdown";
import type { EventExceptionInterface, EventInterface } from "@churchapps/helpers";
import { AppBar, Button, Checkbox, Dialog, DialogContent, FormControlLabel, FormGroup, Grid, Icon, IconButton, TextField, Toolbar, Typography, Switch, Stack } from "@mui/material";
import { useState } from "react";
import { RRuleEditor } from "./RRuleEditor";
import { EditRecurringModal } from "./EditRecurringModal";
import { Locale } from "../../../helpers/Locale";

interface Props {
  event: EventInterface;
  onDone?: () => void;
}

export function EditEventModal(props: Props) {
  const [event, setEvent] = useState(props.event);
  const [rRule, setRRule] = useState(event.recurrenceRule);
  const [recurrenceModalType, setRecurrenceModalType] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  const handleRecurringDelete = (editType:string) => {
    switch (editType){
      case "this": {
        const exception: EventExceptionInterface = { eventId: event.id, exceptionDate: event.start };
        ApiHelper.post("/eventExceptions", [exception], "ContentApi").then(() => { if (props.onDone) props.onDone(); });
        break;
      }
      case "future": {
        const ev = { ...event };
        const rrule = EventHelper.getFullRRule(ev);
        if (ev.start) rrule.options.until = new Date(ev.start);
        ev.start = props.event.start; //Keep the original start date, not this instance's start date
        event.recurrenceRule = EventHelper.getPartialRRuleString(rrule.options);
        ApiHelper.post("/events", [event], "ContentApi").then(() => { if (props.onDone) props.onDone(); });
        break;
      }
      case "all":
        ApiHelper.delete("/events/" + event.id, "ContentApi").then(() => { if (props.onDone) props.onDone(); });
        break;
    }
    setRecurrenceModalType("");
  };

  const handleRecurringSave = async (editType:string) => {
    switch (editType){
      case "this": {
        const exception: EventExceptionInterface = { eventId: event.id, exceptionDate: event.start };
        ApiHelper.post("/eventExceptions", [exception], "ContentApi").then(() => {
          const oneEv = { ...event };
          oneEv.id = undefined;
          oneEv.recurrenceRule = undefined;
          ApiHelper.post("/events", [oneEv], "ContentApi").then(() => { if (props.onDone) props.onDone(); });
        });
        break;
      }
      case "future": {
        const newEvent = { ...event };
        newEvent.id = undefined;
        newEvent.recurrenceRule = rRule;

        const originalEv = await ApiHelper.get("/events/" + props.event.id, "ContentApi");
        const rrule = EventHelper.getFullRRule(originalEv);
        if (newEvent.start) rrule.options.until = new Date(newEvent.start);
        EventHelper.cleanRule(rrule.options);
        originalEv.recurrenceRule = EventHelper.getPartialRRuleString(rrule.options);
        ApiHelper.post("/events", [originalEv, newEvent], "ContentApi").then(() => { if (props.onDone) props.onDone(); });
        break;
      }
      case "all": {
        const allEv = { ...event };
        allEv.recurrenceRule = rRule;
        ApiHelper.post("/events", [allEv], "ContentApi").then(() => { if (props.onDone) props.onDone(); });
        break;
      }
    }
    setRecurrenceModalType("");
  };

  const handleDelete = () => {
    if (props.event.recurrenceRule) setRecurrenceModalType("delete");
    else if (confirm(Locale.label("eventCalendar.confirmDelete", "Are you sure you wish to delete this event?"))) ApiHelper.delete("/events/" + event.id, "ContentApi").then(() => { if (props.onDone) props.onDone(); });
  };

  const handleSave = () => {
    if (props.event.recurrenceRule) setRecurrenceModalType("save");
    else {
      const errors: string[] = [];
      const ev = { ...event };

      if (!ev.title || ev.title === "") errors.push(Locale.label("eventCalendar.titleRequired", "Please enter a title"));

      if (errors.length > 0) {
        setErrors(errors);
        return;
      }

      ev.recurrenceRule = rRule;
      ApiHelper.post("/events", [ev], "ContentApi").then(() => {
        if (props.onDone) props.onDone();
      });
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const env = { ...event };
    switch (e.target.name) {
      case "title": env.title = e.target.value; break;
      case "start": env.start = DateHelper.toDate(e.target.value); break;
      case "end": env.end = DateHelper.toDate(e.target.value); break;
    }
    setEvent(env);
  };

  const getDates = () => {
    if (event.allDay) {
      return (<>
        <Grid size={{ xs: 6 }}>
          <TextField name="start" type="date" value={(event.start) ? DateHelper.formatHtml5Date(DateHelper.toDate(event.start)) : ""} fullWidth label={Locale.label("eventCalendar.startTime", "Start Time")} onChange={handleChange} size="small" data-testid="event-start-date-input" aria-label={Locale.label("eventCalendar.startDateAria", "Event start date")} />
        </Grid>
        <Grid size={{ xs: 6 }}>
          <TextField name="end" type="date" value={(event.end) ? DateHelper.formatHtml5Date(DateHelper.toDate(event.end)) : ""} fullWidth label={Locale.label("eventCalendar.endTime", "End Time")} onChange={handleChange} size="small" data-testid="event-end-date-input" aria-label={Locale.label("eventCalendar.endDateAria", "Event end date")} />
        </Grid>
      </>);
    } else {
      return (<>
        <Grid size={{ xs: 6 }}>
          <TextField name="start" type="datetime-local" value={(event.start) ? DateHelper.formatHtml5DateTime(event.start) : ""} fullWidth label={Locale.label("eventCalendar.startTime", "Start Time")} onChange={handleChange} size="small" data-testid="event-start-datetime-input" aria-label={Locale.label("eventCalendar.startDateTimeAria", "Event start date and time")} />
        </Grid>
        <Grid size={{ xs: 6 }}>
          <TextField name="end" type="datetime-local" value={(event.end) ? DateHelper.formatHtml5DateTime(event.end) : ""} fullWidth label={Locale.label("eventCalendar.endTime", "End Time")} onChange={handleChange} size="small" data-testid="event-end-datetime-input" aria-label={Locale.label("eventCalendar.endDateTimeAria", "Event end date and time")} />
        </Grid>
      </>);
    }

  };

  const handleToggleRecurring = (checked:boolean) => {
    const recurrenceRule = (checked) ? "FREQ=DAILY;INTERVAL=1" : "";
    setEvent({ ...event, recurrenceRule });
  };

  return (
    <>
      <ErrorMessages errors={errors} data-testid="event-errors" />
      <Dialog open={true} onClose={props.onDone} fullScreen>
        <AppBar sx={{ position: "relative" }}>
          <Toolbar>
            <IconButton edge="start" color="inherit" onClick={props.onDone} aria-label="close" data-testid="close-event-modal-button">
              <Icon>close</Icon>
            </IconButton>
            <Typography sx={{ ml: 2, flex: 1 }} variant="h6" component="div">
              {Locale.label("eventCalendar.editEvent", "Edit Event")}
            </Typography>
            <Button autoFocus color="inherit" onClick={handleDelete} data-testid="delete-event-button" aria-label={Locale.label("eventCalendar.deleteEvent", "Delete event")}>
              {Locale.label("common.delete", "Delete")}
            </Button>
            <Button autoFocus color="inherit" onClick={handleSave} data-testid="save-event-button" aria-label={Locale.label("eventCalendar.saveEvent", "Save event")}>
              {Locale.label("common.save", "Save")}
            </Button>
          </Toolbar>
        </AppBar>
        <DialogContent>
          <Grid container spacing={1}>
            <Grid size={{ xs: 6 }}>
              <FormGroup>
                <FormControlLabel control={<Checkbox checked={event.allDay} data-testid="all-day-checkbox" />} label={Locale.label("eventCalendar.allDay", "All Day")} name="allDay" onChange={(_e, checked) => { setEvent({ ...event, allDay: checked }); }} data-testid="all-day-form-control" aria-label={Locale.label("eventCalendar.allDayAria", "Mark event as all day")} />
              </FormGroup>
            </Grid>
            <Grid size={{ xs: 6 }}>
              <FormGroup>
                <FormControlLabel control={<Checkbox checked={(event.recurrenceRule?.length || 0) > 0} data-testid="recurring-checkbox" />} label={Locale.label("eventCalendar.recurringLabel", "Recurring")} name="recurring" onChange={(_e, checked) => { handleToggleRecurring(checked); }} data-testid="recurring-form-control" aria-label={Locale.label("eventCalendar.recurringAria", "Mark event as recurring")} />
              </FormGroup>
            </Grid>
            {getDates()}

            {((event?.recurrenceRule?.length || 0) > 0) && event.start && <RRuleEditor start={event.start} rRule={event.recurrenceRule || ""} onChange={(rRule:string) => { setRRule(rRule); }} /> }

            <Grid size={{ xs: 12 }}>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography>{Locale.label("eventCalendar.private", "Private: ")}</Typography>
                <Switch
                  size="small"
                  checked={event.visibility === "private"}
                  onChange={(e) => {
                    if (e.target.checked === true) setEvent({ ...event, visibility: "private" });
                    else setEvent({ ...event, visibility: "public" });
                  }}
                  data-testid="event-privacy-switch"
                  aria-label={Locale.label("eventCalendar.privateAria", "Toggle event privacy")}
                />
              </Stack>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField name="title" value={event.title} fullWidth label={Locale.label("eventCalendar.title", "Title")} onChange={handleChange} size="small" data-testid="event-title-input" aria-label={Locale.label("eventCalendar.titleAria", "Event title")} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <MarkdownEditor value={event.description || ""} onChange={val => setEvent({ ...event, description: val })} style={{ maxHeight: 200, overflowY: "scroll" }} data-testid="event-description-editor" />
            </Grid>
          </Grid>

        </DialogContent>
      </Dialog>
      {recurrenceModalType && <EditRecurringModal action={recurrenceModalType} onDone={(editType) => { if (recurrenceModalType === "delete") handleRecurringDelete(editType); else handleRecurringSave(editType); }} /> }
    </>
  );
}
