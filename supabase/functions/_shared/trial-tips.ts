const steps = [
  "Confirm the premises name and invite the colleague who opens tomorrow.",
  "Choose a fridge. Print its equipment QR label and check that it opens the right record.",
  "Record a temperature and confirm it appears against the correct equipment after sync.",
  "Assign a cleaning routine and agree who will verify it.",
  "Compare one delivery note with the current supplier specification.",
  "Review an open action with the next shift and agree who will follow up.",
  "Preview an inspection evidence pack. Check the date range, gaps and permissions before sharing.",
];
export function trialTipPayload(day: unknown) {
  if (
    typeof day !== "number" || !Number.isInteger(day) || day < 1 ||
    day > steps.length
  ) return null;
  return {
    title: "Haccora setup · day " + day,
    message: steps[day - 1] +
      "\n\nTo stop these tips, open Get started in Haccora and choose Stop email tips under Your first seven shifts.",
  };
}
