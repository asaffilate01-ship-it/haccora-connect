type Solution = {
  slug: string;
  title: string;
  audience: string;
  description: string;
  steps: readonly string[];
  fields: readonly string[];
  caveat: string;
};

export const SOLUTIONS = [
  {
    slug: "digital-haccp",
    title: "Digital HACCP planning",
    audience: "UK food business managers",
    description:
      "Organise process maps, hazards, documented controls and monitoring evidence for responsible-person review.",
    steps: [
      "Document the actual processes at each premises.",
      "Identify hazards and agree controls with the responsible person.",
      "Review the monitoring, verification and change history.",
    ],
    fields: [
      "Process",
      "Hazard to review",
      "Approved control reference",
      "Monitoring evidence",
      "Reviewer",
    ],
    caveat: "This worksheet is a planning aid, not a validated HACCP plan.",
  },
  {
    slug: "food-safety-app",
    title: "Food safety app for restaurants",
    audience: "Restaurants and cafés",
    description:
      "Keep routine checks, exceptions and operational records together across kitchen devices.",
    steps: [
      "Choose the premises and assign individual staff access.",
      "Set up actual opening, service and closing tasks.",
      "Review exceptions and confirm the recorded evidence.",
    ],
    fields: ["Date", "Shift", "Task", "Assigned person", "Evidence reference", "Follow-up"],
    caveat:
      "A recorded check does not establish that the premises complies with every requirement.",
  },
  {
    slug: "temperature-logs",
    title: "Digital temperature records",
    audience: "Kitchen managers and staff",
    description:
      "Record real readings against equipment and retain the evidence behind exception reviews.",
    steps: [
      "Identify the equipment and its approved monitoring procedure.",
      "Record the actual reading, time, unit and operator.",
      "Escalate deviations for review using the site's agreed procedure.",
    ],
    fields: [
      "Date and time",
      "Equipment",
      "Actual reading",
      "Unit",
      "Recorder",
      "Corrective action reference",
    ],
    caveat:
      "Enter site-approved controls; this template does not supply temperature limits or infer readings.",
  },
  {
    slug: "cleaning-schedules",
    title: "Restaurant cleaning schedules",
    audience: "Kitchen and cleaning teams",
    description:
      "Plan attributable cleaning routines and retain completed work and exception records.",
    steps: [
      "List actual areas and equipment.",
      "Agree instructions, responsibility and frequency.",
      "Record completion and raise any outstanding issue.",
    ],
    fields: [
      "Area or equipment",
      "Approved method reference",
      "Frequency",
      "Assigned person",
      "Completion evidence",
    ],
    caveat: "Review methods and products with your responsible person before use.",
  },
  {
    slug: "allergen-management",
    title: "Allergen information management",
    audience: "Foodservice teams and suppliers",
    description:
      "Organise reviewed ingredient, supplier and recipe information and identify changes needing review.",
    steps: [
      "Collect current supplier ingredient specifications.",
      "Link each product to the correct recipe revision.",
      "Review changes before communicating information to customers.",
    ],
    fields: [
      "Product",
      "Supplier specification version",
      "Recipe revision",
      "Review status",
      "Reviewer",
    ],
    caveat:
      "This worksheet cannot establish allergen absence. Verify declarations against approved source documents.",
  },
  {
    slug: "ppds-labels",
    title: "PPDS label review",
    audience: "Bakeries, cafés and food retailers",
    description:
      "Prepare reviewed product and label evidence for prepacked for direct sale workflows.",
    steps: [
      "Determine whether the product and sale fall within PPDS requirements.",
      "Check the actual recipe and current ingredient specifications.",
      "Obtain authorisation before issuing the approved label version.",
    ],
    fields: [
      "Product",
      "Recipe revision",
      "Label revision",
      "Ingredient source",
      "Approval reference",
    ],
    caveat:
      "Use the relevant official guidance and have labels reviewed; a worksheet is not a printable legal label.",
  },
  {
    slug: "supplier-traceability",
    title: "Food supplier assurance and traceability",
    audience: "Suppliers and procurement teams",
    description:
      "Build reviewable supplier, goods-in, product lot and specification records without assuming missing evidence.",
    steps: [
      "Collect and review supplier and product documentation.",
      "Record delivery references and actual batch identities.",
      "Trace impacted items through verified records when a change is reported.",
    ],
    fields: [
      "Supplier",
      "Product or lot",
      "Specification version",
      "Delivery reference",
      "Review outcome",
    ],
    caveat: "A supplier request does not grant access, approve a supplier or activate a connector.",
  },
  {
    slug: "asset-management",
    title: "Commercial kitchen asset management",
    audience: "Site managers and maintenance teams",
    description:
      "Organise equipment identities, cleaning and servicing evidence alongside recorded storage contents.",
    steps: [
      "Identify each physical asset and its premises.",
      "Record its checks and maintenance schedule.",
      "Review actual contents and expiry records without treating placement as a stock balance.",
    ],
    fields: [
      "Asset identifier",
      "Premises",
      "Check reference",
      "Service date",
      "Recorded contents",
      "Follow-up",
    ],
    caveat: "Physical hardware and QR placement should be verified before relying on automation.",
  },
  {
    slug: "food-waste",
    title: "Restaurant food waste records",
    audience: "Chefs and stock managers",
    description:
      "Capture measured quantities, reasons and known costs for operational waste review.",
    steps: [
      "Identify the item and record the actual quantity and unit.",
      "Record the reason and known cost, leaving unknown costs blank.",
      "Review patterns and reconcile any authorised stock movement separately.",
    ],
    fields: ["Date", "Item", "Quantity", "Unit", "Reason", "Known cost", "Review reference"],
    caveat: "A waste log is not itself a posted inventory transaction.",
  },
  {
    slug: "inspection-readiness",
    title: "Food safety inspection preparation",
    audience: "Owners and responsible managers",
    description:
      "Prepare an evidence index and identify missing records before an authorised review.",
    steps: [
      "Review the current site procedures and responsible-person details.",
      "Collect dated monitoring, training and corrective-action evidence.",
      "Identify unknowns and prepare a scoped evidence pack.",
    ],
    fields: ["Evidence area", "Record reference", "Review date", "Gap", "Responsible person"],
    caveat: "Haccora does not issue official hygiene ratings or guarantee inspection outcomes.",
  },
  {
    slug: "bakeries",
    title: "Food safety for bakeries and cake producers",
    audience: "Bakeries, cake makers and dessert suppliers",
    description:
      "Organise recipe and ingredient history, allergen reviews, production lots and dispatch evidence.",
    steps: [
      "Record approved products and ingredient specifications.",
      "Link actual production lots and storage records.",
      "Review labelling and dispatch evidence with the responsible person.",
    ],
    fields: [
      "Product",
      "Production lot",
      "Ingredient lot reference",
      "Recipe version",
      "Dispatch reference",
    ],
    caveat: "Dulcis supplier integration is a proposed pilot, not a confirmed live connector.",
  },
  {
    slug: "dishbee-integration",
    title: "Dishbee and Haccora integration",
    audience: "Connected hospitality operators",
    description:
      "Plan a premises-scoped integration for checks, temperatures, incidents, supplier receipts and waste evidence.",
    steps: [
      "Agree the tenant and physical premises identifiers.",
      "Verify the authorised connection and test a fictional signed or authenticated event.",
      "Confirm the exact persisted evidence and sender acknowledgement before activation.",
    ],
    fields: [
      "Pilot business",
      "Premises reference",
      "Event type",
      "Test evidence reference",
      "Reviewed result",
    ],
    caveat:
      "Source integration exists; live provisioning and end-to-end acceptance are required. Never enter tokens into this worksheet.",
  },
] as const satisfies readonly Solution[];

export function getSolution(slug: string): Solution | undefined {
  return SOLUTIONS.find((solution) => solution.slug === slug);
}

export function worksheetCsv(solution: Solution): string {
  return solution.fields.map((field) => '"' + field.replaceAll('"', '""') + '"').join(",") + "\r\n";
}

export function enquiryContext(value: unknown): string | undefined {
  if (value === "supplier-partner" || value === "integration-partner") return value;
  return typeof value === "string" && getSolution(value) ? value : undefined;
}

export function enquiryDetails(value: unknown) {
  const key = enquiryContext(value);
  if (key === "supplier-partner")
    return {
      label: "Supplier partnership",
      type: "partnership" as const,
      prefix: "Enquiry focus: supplier partnership and evidence exchange.\n\n",
    };
  if (key === "integration-partner")
    return {
      label: "Integration partnership",
      type: "partnership" as const,
      prefix: "Enquiry focus: integration and partner pilot.\n\n",
    };
  const solution = key && getSolution(key);
  return solution
    ? {
        label: solution.title,
        type:
          solution.slug === "dishbee-integration" ? ("partnership" as const) : ("demo" as const),
        prefix: "Enquiry focus: " + solution.title + ".\n\n",
      }
    : null;
}
