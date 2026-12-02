import { z } from "zod";

const count = z.number().int().nonnegative();

export const inputSnapshot = z
  .object({
    scope: z.literal("actor_visible_organization"),
    complete: z.literal(true),
    unavailableEvidence: z.array(z.string()).length(0),
    timezone: z.literal("Europe/London"),
    generatedAt: z.iso.datetime(),
    calendarDate: z.iso.date(),
    temperatureWindow: z.object({ from: z.iso.date(), to: z.iso.date() }),
    openChecks: count,
    openCorrectiveActions: count,
    temperatureExceptions7d: count,
    openIncidents: count,
    trainingDue30d: count,
    adoptedSafeMethods: count,
  })
  .refine(
    (snapshot) =>
      snapshot.temperatureWindow.from <= snapshot.temperatureWindow.to &&
      snapshot.temperatureWindow.to === snapshot.calendarDate,
  );

export type InputSnapshot = z.infer<typeof inputSnapshot>;
