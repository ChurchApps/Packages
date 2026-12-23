import { describe, expect, it } from "vitest";
import { getCalendarFormats, getCalendarMessages } from "../calendarLocale";

const day = new Date(2026, 11, 23, 15, 30);

describe("calendar language", () => {
  it("leaves the library's own formats in place for English", () => {
    expect(getCalendarFormats("en")).toBeUndefined();
    expect(getCalendarFormats("en-US")).toBeUndefined();
  });

  it("names months and days in Dutch", () => {
    const formats = getCalendarFormats("nl") as any;
    expect(formats.monthHeaderFormat(day)).toBe("december 2026");
    expect(formats.weekdayFormat(day)).toBe("wo");
    expect(formats.dayHeaderFormat(day)).toBe("woensdag 23 december");
    expect(formats.eventTimeRangeFormat({ start: day, end: new Date(2026, 11, 23, 17, 0) })).toBe("15:30 – 17:00");
  });

  it("keeps the English toolbar text when no labels have loaded", () => {
    const messages = getCalendarMessages() as any;
    expect([messages.today, messages.previous, messages.next, messages.month]).toEqual(["Today", "Back", "Next", "Month"]);
    expect(messages.showMore(3)).toBe("+3 more");
  });
});
