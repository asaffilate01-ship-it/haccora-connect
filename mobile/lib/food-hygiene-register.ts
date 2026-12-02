export const qualificationLabels = {
  missing: "Level 2+ evidence missing",
  source_review: "Source evidence needs review",
  overdue: "Renewal or provider expiry passed",
  due_soon: "Due today or within 30 days",
  current: "Recorded evidence current",
} as const;

type QualificationStatus = keyof typeof qualificationLabels;
type Qualification = {
  level: number;
  title: string;
  provider_expires_on: string | null;
  renewal_due_on: string;
};
type QualificationMember = {
  id: string;
  name: string;
  role: string;
  status: QualificationStatus;
  qualification: Qualification | null;
};
type Register = {
  day: string;
  canVerify: boolean;
  members: QualificationMember[];
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid qualification response");
  }
  return value as Record<string, unknown>;
}

export function validTrainingDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/** Read only the server-authorised status projection, never its source document list. */
export function parseHygieneRegister(value: unknown, organizationId: string): Register {
  const row = object(value);
  if (
    row.organization_id !== organizationId ||
    !validTrainingDate(row.day) ||
    typeof row.can_verify !== "boolean" ||
    !Array.isArray(row.members) ||
    (!row.can_verify && row.members.length > 1)
  ) {
    throw new Error("Qualification workspace not confirmed");
  }
  const ids = new Set<string>();
  const members = row.members.map((item): QualificationMember => {
    const member = object(item);
    if (
      typeof member.id !== "string" ||
      !member.id ||
      ids.has(member.id) ||
      typeof member.name !== "string" ||
      typeof member.role !== "string" ||
      typeof member.status !== "string" ||
      !Object.hasOwn(qualificationLabels, member.status)
    ) {
      throw new Error("Invalid qualification member");
    }
    ids.add(member.id);
    let qualification: Qualification | null = null;
    if (member.qualification !== null) {
      const q = object(member.qualification);
      if (
        typeof q.level !== "number" ||
        !Number.isInteger(q.level) ||
        q.level < 2 ||
        q.level > 4 ||
        typeof q.title !== "string" ||
        !validTrainingDate(q.renewal_due_on) ||
        (q.provider_expires_on !== null && !validTrainingDate(q.provider_expires_on))
      ) {
        throw new Error("Invalid qualification evidence");
      }
      qualification = {
        level: q.level,
        title: q.title,
        provider_expires_on: q.provider_expires_on,
        renewal_due_on: q.renewal_due_on,
      };
    }
    if ((member.status === "missing") !== (qualification === null)) {
      throw new Error("Inconsistent qualification status");
    }
    return {
      id: member.id,
      name: member.name,
      role: member.role,
      status: member.status as QualificationStatus,
      qualification,
    };
  });
  return { day: row.day, canVerify: row.can_verify, members };
}
