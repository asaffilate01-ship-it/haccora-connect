type TrainingEvidence = {
  completed_at: string | null;
  verified_at: string | null;
  verified_by: string | null;
  certificate_valid_to: string | null;
};

export function trainingCanResume(record: TrainingEvidence): boolean {
  return !record.completed_at && !record.verified_at && !record.verified_by;
}

function validDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export function trainingCertificateState(
  record: TrainingEvidence,
  today: string,
  horizon: string,
): string {
  if (!record.completed_at || !record.verified_at || !record.verified_by) {
    return "Verification required";
  }
  const expiry = record.certificate_valid_to;
  if (!expiry) return "Expiry not recorded";
  if (!validDate(expiry) || !validDate(today) || !validDate(horizon) || horizon < today) {
    return "Date needs review";
  }
  if (expiry < today) return "Recorded expiry passed";
  if (expiry <= horizon) return "Renewal within 30 days";
  return "Recorded expiry beyond 30 days";
}
