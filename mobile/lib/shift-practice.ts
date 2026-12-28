export type Shift = {
  opening: boolean;
  fridge: "due" | "review" | "verified";
  stock: "low" | "draft" | "approved";
  handover: boolean;
};
export const initialShift: Shift = { opening: false, fridge: "due", stock: "low", handover: false };
export const roles = ["Staff", "Chef", "Manager", "Owner"] as const;
export type Role = (typeof roles)[number];
export const actions = [
  {
    key: "opening",
    label: "Record opening check",
    hint: "Walk the opening checklist and confirm the record.",
    roles: ["Staff", "Chef", "Manager", "Owner"],
  },
  {
    key: "flag",
    label: "Flag a fridge exception",
    hint: "A reading needs review. Keep it visible to the next shift.",
    roles: ["Staff", "Chef", "Manager", "Owner"],
  },
  {
    key: "verify",
    label: "Verify the follow-up",
    hint: "Review the fictional corrective action and recheck record.",
    roles: ["Manager", "Owner"],
  },
  {
    key: "draft",
    label: "Draft the replenishment",
    hint: "Two packs on hand. Target six. Draft four packs at £3 each.",
    roles: ["Chef", "Manager", "Owner"],
  },
  {
    key: "approve",
    label: "Review the £12 draft",
    hint: "Check the supplier and quantities. No order will be sent.",
    roles: ["Manager", "Owner"],
  },
  {
    key: "handover",
    label: "Finish the handover",
    hint: "Check the record before closing this sample shift.",
    roles: ["Manager", "Owner"],
  },
] as const;
export function steps(s: Shift) {
  return [
    s.opening,
    s.fridge !== "due",
    s.fridge === "verified",
    s.stock !== "low",
    s.stock === "approved",
    s.handover,
  ];
}
export function perform(s: Shift, role: Role, index: number): Shift {
  const a = actions[index];
  if (!a || steps(s).indexOf(false) !== index || !a.roles.some((r) => r === role)) return s;
  switch (a.key) {
    case "opening":
      return { ...s, opening: true };
    case "flag":
      return { ...s, fridge: "review" };
    case "verify":
      return { ...s, fridge: "verified" };
    case "draft":
      return { ...s, stock: "draft" };
    case "approve":
      return { ...s, stock: "approved" };
    case "handover":
      return { ...s, handover: true };
  }
}

export function handover(s: Shift) {
  const next = actions[steps(s).indexOf(false)];
  return [
    s.opening ? "Opening logged." : "Opening pending.",
    s.fridge === "review"
      ? "Fridge exception awaiting manager or owner review."
      : s.fridge === "verified"
        ? "Fridge follow-up verified."
        : "Fridge check pending.",
    s.stock === "draft"
      ? "Four packs (£12) awaiting approval."
      : s.stock === "approved"
        ? "£12 draft approved in practice. No order sent."
        : "Stock below target.",
    next
      ? "Next step for " + next.roles.join(" or ") + " — " + next.label.toLowerCase() + "."
      : "Handover complete. No live records changed.",
  ].join(" ");
}
