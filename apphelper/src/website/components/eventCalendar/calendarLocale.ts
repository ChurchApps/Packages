import i18n from "i18next";
import type { Formats, Messages } from "react-big-calendar";
import { Locale } from "../../../helpers/Locale";

interface DateRange { start: Date; end: Date }

/** Text for react-big-calendar's toolbar, agenda and "+3 more" link. Call while rendering: labels load after the page does. */
export const getCalendarMessages = (): Messages => ({
  date: Locale.label("eventCalendar.toolbar.date", "Date"),
  time: Locale.label("eventCalendar.toolbar.time", "Time"),
  event: Locale.label("eventCalendar.toolbar.event", "Event"),
  allDay: Locale.label("eventCalendar.toolbar.allDay", "All Day"),
  week: Locale.label("eventCalendar.toolbar.week", "Week"),
  day: Locale.label("eventCalendar.toolbar.day", "Day"),
  month: Locale.label("eventCalendar.toolbar.month", "Month"),
  previous: Locale.label("eventCalendar.toolbar.back", "Back"),
  next: Locale.label("eventCalendar.toolbar.next", "Next"),
  today: Locale.label("eventCalendar.toolbar.today", "Today"),
  agenda: Locale.label("eventCalendar.toolbar.agenda", "Agenda"),
  noEventsInRange: Locale.label("eventCalendar.toolbar.noEvents", "There are no events in this range."),
  showMore: (total: number) => Locale.label("eventCalendar.toolbar.more", "+{} more").replace("{}", String(total))
});

/**
 * Month and day names in the reader's language. The moment localizer only knows English (no moment locales are bundled),
 * so other languages are formatted by the browser. English keeps the library's own formats.
 */
export const getCalendarFormats = (language: string = i18n.language || "en"): Formats | undefined => {
  if (language.toLowerCase().startsWith("en")) return undefined;

  const formatter = (options: Intl.DateTimeFormatOptions) => {
    const intl = new Intl.DateTimeFormat(language, options);
    return (date: Date) => intl.format(date);
  };
  const range = (format: (date: Date) => string) => ({ start, end }: DateRange) => format(start) + " – " + format(end);

  const time = formatter({ hour: "numeric", minute: "2-digit" });
  const dayMonth = formatter({ day: "numeric", month: "long" });

  return {
    dayFormat: formatter({ weekday: "short", day: "2-digit" }),
    weekdayFormat: formatter({ weekday: "short" }),
    monthHeaderFormat: formatter({ month: "long", year: "numeric" }),
    dayHeaderFormat: formatter({ weekday: "long", day: "numeric", month: "long" }),
    dayRangeHeaderFormat: range(dayMonth),
    agendaHeaderFormat: range(formatter({ day: "numeric", month: "numeric", year: "numeric" })),
    agendaDateFormat: formatter({ weekday: "short", day: "numeric", month: "short" }),
    agendaTimeFormat: time,
    agendaTimeRangeFormat: range(time),
    timeGutterFormat: time,
    selectRangeFormat: range(time),
    eventTimeRangeFormat: range(time),
    eventTimeRangeStartFormat: ({ start }: DateRange) => time(start) + " – ",
    eventTimeRangeEndFormat: ({ end }: DateRange) => " – " + time(end)
  };
};
