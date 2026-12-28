export const weekTips = [
  [
    "Check the premises",
    "Check the site name and invite each colleague with only the access they need.",
  ],
  [
    "Label a fridge",
    "Open Equipment. Print its QR label and scan it to check the correct asset opens.",
  ],
  ["Log a reading", "Record a real observation. Confirm the saved entry at the right premises."],
  ["Review cleaning", "Assign a cleaning routine and check who will verify it."],
  [
    "Check a supplier",
    "Match a delivery note to the supplier and verify the current specification.",
  ],
  [
    "Practise a handover",
    "Review unfinished actions with the next shift and agree who will follow up.",
  ],
  [
    "Review inspection evidence",
    "Preview an evidence pack. Check the date range and flag missing records.",
  ],
] as const;
export function weekCalendar(now: Date, dates: string[]) {
  if (dates.length !== 7 || dates.some((day) => !/^\d{4}-\d{2}-\d{2}$/.test(day)))
    throw Error("Missing calendar date");
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Haccora UK//First week//EN",
    ...weekTips.flatMap(([title, detail], i) => {
      const day = dates[i].replaceAll("-", "");
      return [
        "BEGIN:VEVENT",
        "UID:setup-" + day + "-" + i + "@haccora.co.uk",
        "DTSTAMP:" + stamp,
        "DTSTART:" + day + "T090000",
        "DURATION:PT10M",
        "SUMMARY:Haccora - " + title,
        ("DESCRIPTION:" + detail).replace(/(.{66})(?=.)/g, "$1\r\n "),
        "BEGIN:VALARM",
        "TRIGGER:PT0S",
        "ACTION:DISPLAY",
        "DESCRIPTION:" + title,
        "END:VALARM",
        "END:VEVENT",
      ];
    }),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
