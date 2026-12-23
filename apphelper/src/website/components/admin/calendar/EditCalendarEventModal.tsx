"use client";

import { useState, useEffect } from "react";
import moment from "moment";
import { Calendar, momentLocalizer } from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { Dialog, DialogTitle, DialogContent, DialogActions, Typography, FormControl, FormControlLabel, InputLabel, Select, SelectChangeEvent, MenuItem, RadioGroup, Radio, Stack, Button, Alert } from "@mui/material";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { Loading, ApiHelper, EventHelper } from "../../../..";
import type { GroupInterface, EventInterface } from "@churchapps/helpers";
import { Locale } from "../../../../helpers/Locale";
import { getCalendarFormats, getCalendarMessages } from "../../eventCalendar/calendarLocale";

interface Props {
  churchId: string;
  curatedCalendarId: string;
  firstDayOfWeek?: number;
  onDone?: () => void;
}

export function EditCalendarEventModal(props: Props) {
  const [isLoadingGroups, setIsLoadingGroups] = useState<boolean>(false);
  const [groups, setGroups] = useState<GroupInterface[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [addType, setAddType] = useState<string>("group");
  const [groupEvents, setGroupEvents] = useState<EventInterface[]>([]);
  const [eventIdsList, setEventIdsList] = useState<string[]>([]);

  const dow = props.firstDayOfWeek ?? 0;
  moment.updateLocale(moment.locale(), { week: { dow: Number.isInteger(dow) && dow >= 0 && dow <= 6 ? dow : 0 } });
  const localizer = momentLocalizer(moment);

  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down(396));

  const loadData = () => {
    setIsLoadingGroups(true);
    ApiHelper.get("/groups/my", "MembershipApi").then((data: any) => { setGroups(data); setIsLoadingGroups(false); });
  };

  const getGroupEvents = () => {
    if (selectedGroupId) ApiHelper.get("/events/public/group/" + props.churchId + "/" + selectedGroupId, "ContentApi").then((data: any) => setGroupEvents(data));
  };

  const handleDone = () => {
    setSelectedGroupId("");
    setAddType("group");
    setGroupEvents([]);
    setEventIdsList([]);
    if (props.onDone) props.onDone();
  };

  const handleSave = () => {
    const data: any = { curatedCalendarId: props.curatedCalendarId, groupId: selectedGroupId as string };
    if (addType === "events" && eventIdsList.length > 0) data.eventIds = eventIdsList;

    ApiHelper.post("/curatedEvents", [data], "ContentApi").then(() => {
      handleDone();
    });
  };

  const handleEventsListChange = (slotInfo: EventInterface) => {
    const selectedEvent = slotInfo.id || "";
    const selectedIndex = eventIdsList.indexOf(selectedEvent);
    const list = [...eventIdsList];

    if (selectedIndex === -1) {
      list.push(selectedEvent);
    } else {
      list.splice(selectedIndex, 1);
    }

    setEventIdsList(list);
  };

  const selectedEventStyle = (event: EventInterface) => {
    const id = eventIdsList.find((id) => id === event.id);
    const backgroundColor = id ? "green" : "#3174ad";
    const borderColor = id ? "white" : "#3174ad";
    return {
      style: {
        backgroundColor: backgroundColor,
        borderColor: borderColor
      }
    };
  };

  const expandedGroupEvents: EventInterface[] = [];
  const startRange = new Date();
  const endRange = new Date();
  startRange.setFullYear(startRange.getFullYear() - 1);
  endRange.setFullYear(endRange.getFullYear() + 1);

  groupEvents.forEach((event) => {
    if (!event.start || !event.end) return;
    const ev = { ...event };
    ev.start = new Date(event.start);
    ev.end = new Date(event.end);
    if (ev.recurrenceRule) {
      const dates = EventHelper.getRange(ev, startRange, endRange);
      dates.forEach((date: Date) => {
        const evt = { ...event };
        if (!evt.start || !evt.end) return;
        const diff
          = new Date(evt.end).getTime() - new Date(evt.start).getTime();
        evt.start = date;
        evt.end = new Date(date.getTime() + diff);
        expandedGroupEvents.push(evt);
      });
    } else expandedGroupEvents.push(ev);
  });

  useEffect(() => { getGroupEvents(); }, [selectedGroupId]);
  useEffect(() => { loadData(); }, []);

  return (
    <Dialog open={true} onClose={handleDone} fullWidth scroll="body" fullScreen={fullScreen}>
      <DialogTitle>{Locale.label("eventCalendar.addGroup", "Add a Group")}</DialogTitle>
      <DialogContent>
        {isLoadingGroups
          ? (
            <Loading />
          )
          : (
            <>
              {groups?.length > 0
                ? (
                  <FormControl fullWidth>
                    <InputLabel>{Locale.label("eventCalendar.selectGroup", "Select a Group")}</InputLabel>
                    <Select fullWidth label={Locale.label("eventCalendar.selectGroup", "Select a Group")} value={selectedGroupId} onChange={(e: SelectChangeEvent) => setSelectedGroupId(e.target.value as string)} data-testid="calendar-group-select">
                      {groups.map((group) => <MenuItem key={group.id} value={group.id}>{group.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                )
                : (
                  <Typography>{Locale.label("eventCalendar.noGroups", "No groups found.")}</Typography>
                )}
            </>
          )}
        {selectedGroupId && (
          <FormControl fullWidth>
            <RadioGroup value={addType} onChange={(e) => { setAddType(e.target.value); }}>
              <Stack direction={{ xs: "column", sm: "row" }}>
                <FormControlLabel control={<Radio size="small" />} value="group" label={Locale.label("eventCalendar.addAllGroupEvents", "Add all the events of the group")} />
                <FormControlLabel control={<Radio size="small" />} value="events" label={Locale.label("eventCalendar.addSpecificEvents", "Add specific events")} />
              </Stack>
            </RadioGroup>
          </FormControl>
        )}
        {addType === "events" && groupEvents.length > 0 && (
          <div style={{ marginTop: 11 }}>
            <Typography align="center" fontSize="15px" fontStyle="italic" marginBottom={3} color="#757575">{Locale.label("eventCalendar.clickEventToAdd", "*Click on an event to add it to the Curated Calendar.*")}</Typography>
            <Calendar localizer={localizer} messages={getCalendarMessages()} formats={getCalendarFormats()} views={["month", "week", "day"]} events={expandedGroupEvents} startAccessor="start" endAccessor="end" style={{ height: 500 }} onSelectEvent={handleEventsListChange} eventPropGetter={selectedEventStyle} />
          </div>
        )}
        {addType === "events" && groupEvents.length <= 0 && (
          <div style={{ marginTop: 11 }}>
            <Alert sx={{ align: "center", fontSize: "15px", fontStyle: "italic", marginBottom: "3" }} severity="error">{Locale.label("eventCalendar.noEventsToAdd", "*No events found. Please add events to the individual group before adding to the Curated Calendar.*")}</Alert>
          </div>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={handleDone} data-testid="calendar-edit-cancel-button">{Locale.label("eventCalendar.cancelLower", "cancel")}</Button>
        <Button variant="contained" onClick={handleSave} disabled={!selectedGroupId || (addType === "events" && eventIdsList.length === 0)} data-testid="calendar-edit-save-button">{Locale.label("common.save", "Save")}</Button>
      </DialogActions>
    </Dialog>
  );
}
