type MeasurementSchedule = {
  measured_unit: string | null;
  minimum_value: number | null;
  maximum_value: number | null;
};
export function optionalMeasurement(raw: string): number | null {
  const value = raw.trim();
  if (!value) return null;
  if (!/^-?(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(value))
    throw new Error("Enter a decimal reading (up to six decimal places), or leave it blank.");
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || Math.abs(parsed) > 1e9)
    throw new Error("Reading is outside the supported numeric range.");
  return parsed;
}
export function previewMeasurement(raw: string): number | null {
  try {
    return optionalMeasurement(raw);
  } catch {
    return null;
  }
}
export function configuredRange(min: string, max: string, rawUnit: string) {
  const minimum = optionalMeasurement(min);
  const maximum = optionalMeasurement(max);
  const unit = rawUnit.trim() || null;
  if (unit && unit.length > 24) throw new Error("Use a unit of 24 characters or fewer.");
  if ((minimum !== null || maximum !== null) && !unit)
    throw new Error("A reading unit is required for a configured range.");
  if (minimum !== null && maximum !== null && minimum > maximum)
    throw new Error("Minimum must not exceed maximum.");
  return { minimum, maximum, unit };
}
export function measurementForEvent(
  raw: string,
  rawUnit: string,
  schedule: MeasurementSchedule | undefined,
  scheduled: boolean,
) {
  const reading = optionalMeasurement(raw);
  const unit = rawUnit.trim() || null;
  if (unit && unit.length > 24) throw new Error("Use a unit of 24 characters or fewer.");
  if (scheduled && !schedule)
    throw new Error("Scheduled check unavailable. Refresh before recording.");
  if (schedule) {
    const { minimum_value: min, maximum_value: max, measured_unit: expected } = schedule;
    if (
      (min !== null && !Number.isFinite(min)) ||
      (max !== null && !Number.isFinite(max)) ||
      (min !== null && max !== null && min > max)
    )
      throw new Error("Configured range is invalid. Ask a manager to review it.");
    if ((min !== null || max !== null) && (!expected || !expected.trim()))
      throw new Error("Scheduled range has no unit. Ask a manager to review it.");
    if (expected !== null && unit !== expected)
      throw new Error("Use the scheduled reading unit exactly.");
    if ((min !== null || max !== null) && reading === null)
      throw new Error("Enter the required reading for this scheduled check.");
  }
  return {
    reading,
    unit,
    outsideRange: Boolean(
      schedule &&
      reading !== null &&
      ((schedule.minimum_value !== null && reading < schedule.minimum_value) ||
        (schedule.maximum_value !== null && reading > schedule.maximum_value)),
    ),
  };
}
export function dueDate(raw: string, required: boolean): string | null {
  if (!raw && !required) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw < "1900-01-01" || raw > "2100-12-31")
    throw new Error("Enter a valid due date.");
  const utc = new Date(raw + "T12:00:00Z");
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== raw)
    throw new Error("Enter a valid due date.");
  return utc.toISOString();
}
