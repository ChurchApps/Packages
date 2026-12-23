"use client";

import { useState, useEffect } from "react";
import "react-big-calendar/lib/css/react-big-calendar.css";
import moment from "moment";
import { Calendar, momentLocalizer } from "react-big-calendar";
import { Button, Icon, Snackbar, Stack, Menu, MenuItem } from "@mui/material";
import EventNoteIcon from "@mui/icons-material/EventNote";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import { EventHelper, CommonEnvironmentHelper } from "../../../..";
import type { CuratedEventWithEventInterface, EventInterface } from "@churchapps/helpers";
import { EditCalendarEventModal } from "./EditCalendarEventModal";
import { DisplayCalendarEventModal } from "./DisplayCalendarEventModal";
import { Locale } from "../../../../helpers/Locale";
import { getCalendarFormats, getCalendarMessages } from "../../eventCalendar/calendarLocale";

interface Props {
  events: CuratedEventWithEventInterface[];
  mode: "view" | "edit";
  curatedCalendarId?: string;
  churchId?: string;
  firstDayOfWeek?: number;
  onRequestRefresh?: () => void;
  eventUrl?: (event: EventInterface) => string;
}

export function CuratedEventCalendar(props: Props) {
  const [open, setOpen] = useState<boolean>(false);
  const [displayCalendarEvent, setDisplayCalendarEvent] = useState<CuratedEventWithEventInterface | null>(null);
  const [ShowCopy, setShowCopy] = useState<boolean>(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [rruleReady, setRruleReady] = useState<boolean>(false);

  useEffect(() => {
    // EventHelper.getRange uses rrule (loaded via dynamic import); wait before expanding recurring events.
    const ensure = (EventHelper as any).ensureInitialized || (() => Promise.resolve());
    Promise.resolve(ensure()).then(() => setRruleReady(true)).catch(() => setRruleReady(true));
  }, []);

  const dow = props.firstDayOfWeek ?? 0;
  moment.updateLocale(moment.locale(), { week: { dow: Number.isInteger(dow) && dow >= 0 && dow <= 6 ? dow : 0 } });
  const localizer = momentLocalizer(moment);

  const getIcsUrl = () => `${CommonEnvironmentHelper.ContentApi}/events/subscribe?curatedCalendarId=${props.curatedCalendarId}&churchId=${props.churchId}`;

  const handleSubscribeClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleCopyIcsLink = () => {
    setShowCopy(true);
    navigator.clipboard.writeText(getIcsUrl());
    handleMenuClose();
  };

  const handleDownloadIcsFile = () => {
    const url = getIcsUrl();
    const link = document.createElement("a");
    link.href = url;
    link.download = "calendar.ics";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    handleMenuClose();
  };

  const handleEventClick = (event: CuratedEventWithEventInterface) => {
    if (props.eventUrl) { window.location.assign(props.eventUrl(event)); return; }
    const ev = { ...event };
    // let tz = new Date().getTimezoneOffset();
    // ev.start = new Date(ev.start);
    // ev.end = new Date(ev.end);
    // ev.start.setMinutes(ev.start.getMinutes() - tz);
    // ev.end.setMinutes(ev.end.getMinutes() - tz);
    setDisplayCalendarEvent(ev);
  };

  const handleDone = () => {
    setOpen(false);
    setDisplayCalendarEvent(null);
    if (props.onRequestRefresh) props.onRequestRefresh();
  };

  const eventStyle = (event: CuratedEventWithEventInterface) => {
    const color = EventHelper.groupColor(event.groupId);
    return color ? { style: { backgroundColor: color, borderColor: color } } : {};
  };

  const expandedEvents: CuratedEventWithEventInterface[] = [];
  const startRange = new Date();
  const endRange = new Date();
  startRange.setFullYear(startRange.getFullYear() - 1);
  endRange.setFullYear(endRange.getFullYear() + 1);

  props.events.forEach((event) => {
    if (!event.start || !event.end) return;
    const ev = { ...event };
    ev.start = new Date(event.start);
    ev.end = new Date(event.end);
    if (ev.recurrenceRule && rruleReady) {
      try {
        const dates = EventHelper.getRange(ev, startRange, endRange);
        dates.forEach((date: Date) => {
          const evt = { ...event };
          if (!evt.start || !evt.end) return;
          const diff
            = new Date(evt.end).getTime() - new Date(evt.start).getTime();
          evt.start = date;
          evt.end = new Date(date.getTime() + diff);
          expandedEvents.push(evt);
        });
        EventHelper.removeExcludeDates(expandedEvents);
      } catch {
        // RRule not yet initialized; render single occurrence and re-render once ready.
        expandedEvents.push(ev);
      }
    } else expandedEvents.push(ev);
  });

  return (
    <div>
      <Stack direction="row" justifyContent="space-between" alignItems="center" marginBottom={"17px"} marginTop={"12px"}>
        <div>
          <Button startIcon={<Icon>link</Icon>} endIcon={<ArrowDropDownIcon />} title={Locale.label("eventCalendar.subscribeTitle", "Subscribe to calendar")} size="small" variant="contained" onClick={handleSubscribeClick} data-testid="calendar-subscribe-button">{Locale.label("eventCalendar.subscribe", "Subscribe")}</Button>
          <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleMenuClose} data-testid="calendar-subscribe-menu">
            <MenuItem onClick={handleCopyIcsLink} data-testid="copy-ics-link-option">
              <Icon sx={{ marginRight: 1 }}>content_copy</Icon>
              {Locale.label("eventCalendar.copyIcsLink", "Copy ICS Link")}
            </MenuItem>
            <MenuItem onClick={handleDownloadIcsFile} data-testid="download-ics-file-option">
              <Icon sx={{ marginRight: 1 }}>download</Icon>
              {Locale.label("eventCalendar.downloadIcsFile", "Download ICS File")}
            </MenuItem>
          </Menu>
        </div>
        {props.mode === "edit" && <Button endIcon={<EventNoteIcon />} size="small" variant="contained" onClick={() => { setOpen(true); }} data-testid="calendar-add-event-button">{Locale.label("common.add", "Add")}</Button>}
      </Stack>
      <Calendar localizer={localizer} messages={getCalendarMessages()} formats={getCalendarFormats()} events={expandedEvents} startAccessor="start" endAccessor="end" style={{ height: 500 }} onSelectEvent={handleEventClick} eventPropGetter={eventStyle} />
      {open && props.mode === "edit" && <EditCalendarEventModal onDone={handleDone} churchId={props.churchId || ""} curatedCalendarId={props.curatedCalendarId || ""} firstDayOfWeek={props.firstDayOfWeek} />}
      {displayCalendarEvent && <DisplayCalendarEventModal event={displayCalendarEvent} curatedCalendarId={props.curatedCalendarId} mode={props.mode} onDone={handleDone} />}
      <Snackbar open={ShowCopy} onClose={() => setShowCopy(false)} autoHideDuration={2000} message={Locale.label("eventCalendar.copied", "Copied to clipboard!")} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} ContentProps={{ sx: { background: "green" } }} />
    </div>
  );
}
