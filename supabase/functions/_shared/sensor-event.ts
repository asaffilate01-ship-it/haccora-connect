type StoredSensorEvent = {
  reading: number;
  unit: string;
  captured_at: string;
};

type IncomingSensorEvent = {
  reading: number;
  unit: string;
  capturedAt: string;
};

/** Duplicate event IDs may be retried, but cannot change the original reading. */
export function sameSensorEvent(
  stored: StoredSensorEvent,
  incoming: IncomingSensorEvent,
): boolean {
  const storedTime = Date.parse(stored.captured_at);
  const incomingTime = Date.parse(incoming.capturedAt);
  return Number.isFinite(stored.reading) &&
    stored.reading === incoming.reading &&
    stored.unit === incoming.unit &&
    Number.isFinite(storedTime) &&
    storedTime === incomingTime;
}
