// Internal, user-session-only MCP tool service. No provider, service-role or write API.
export const PROTOCOL = "2025-11-25";
export const UK_PROJECT_ORIGIN = "https://dbjbhemmtdkzulsxfvmi.supabase.co";
const MAX_LINE = 64 * 1024;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const definitions = [
  {
    name: "premises_check_summary",
    description:
      "Read recorded checks and temperature evidence for the current selected premises on the current UK calendar day. Not a compliance decision.",
  },
  {
    name: "supplier_review_summary",
    description:
      "Read recorded supplier counts, pending status and missing/expired certificate dates for the current company. No supplier contact data or approval decisions.",
  },
].map((tool) => ({
  ...tool,
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
}));

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isEmpty = (value) =>
  value === undefined || (isObject(value) && Object.keys(value).length === 0);
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
const rpcResult = (id, result) => ({ jsonrpc: "2.0", id, result });

export function verifyContext(value) {
  if (
    !isObject(value) ||
    !uuid.test(value.organization_id ?? "") ||
    !uuid.test(value.location_id ?? "") ||
    !["owner", "manager"].includes(value.role) ||
    value.membership_status !== "active" ||
    value.service_status !== "active"
  ) {
    throw new Error("An active authorised owner or manager and selected premises are required");
  }
  return { organizationId: value.organization_id, locationId: value.location_id };
}

export function exactCount(header) {
  const match = /^(?:\*|\d+-\d+)\/(\d+)$/.exec(header ?? "");
  const count = match ? Number(match[1]) : NaN;
  if (!Number.isSafeInteger(count) || count < 0) throw new Error("Unverified evidence count");
  return count;
}

function ukDate(date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return fields.year + "-" + fields.month + "-" + fields.day;
}

// Find the actual UK midnight, including DST transitions, without trusting client dates.
export function ukDayRange(now) {
  const today = ukDate(now);
  const next = new Date(today + "T12:00:00Z");
  next.setUTCDate(next.getUTCDate() + 1);
  const midnight = (day) => {
    const anchor = Date.parse(day + "T00:00:00Z");
    for (const hours of [-1, 0, 1]) {
      const timestamp = new Date(anchor + hours * 3600000);
      const time = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hourCycle: "h23",
        hour: "2-digit",
        minute: "2-digit",
      }).format(timestamp);
      if (ukDate(timestamp) === day && time === "00:00") return timestamp.toISOString();
    }
    throw new Error("UK operational day unavailable");
  };
  return { day: today, start: midnight(today), end: midnight(next.toISOString().slice(0, 10)) };
}

export function createReader({
  origin,
  publishableKey,
  accessToken,
  fetchImpl = fetch,
  now = () => new Date(),
}) {
  // Never accept an arbitrary host or service-role key. The token must represent a user.
  if (
    origin !== UK_PROJECT_ORIGIN ||
    typeof publishableKey !== "string" ||
    !publishableKey.startsWith("sb_publishable_") ||
    typeof accessToken !== "string" ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessToken)
  )
    throw new Error("UK MCP user-session configuration required");
  let claims;
  try {
    claims = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("Invalid user session");
  }
  // An unverified claim is only a fail-closed prefilter; Supabase authenticates the token.
  if (!uuid.test(claims.sub ?? "") || claims.role !== "authenticated")
    throw new Error("A user session is required");
  const headers = { apikey: publishableKey, Authorization: "Bearer " + accessToken };
  async function request(path, options) {
    const response = await fetchImpl(origin + "/rest/v1/" + path, {
      ...options,
      headers: { ...headers, ...options?.headers },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("Evidence read unavailable");
    return response;
  }
  async function count(table, filters) {
    const params = new URLSearchParams({ select: "id", ...filters });
    const response = await request(table + "?" + params.toString(), {
      method: "HEAD",
      headers: { Prefer: "count=exact", Range: "0-0" },
    });
    return exactCount(response.headers.get("content-range"));
  }
  return async function read(name) {
    if (!definitions.some((tool) => tool.name === name)) throw new Error("Unknown tool");
    const context = verifyContext(
      await (
        await request("rpc/get_my_context", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      ).json(),
    );
    const org = { organization_id: "eq." + context.organizationId };
    const site = { ...org, location_id: "eq." + context.locationId };
    const activeSite = await count("locations", {
      ...org,
      id: "eq." + context.locationId,
      is_active: "eq.true",
    });
    if (activeSite !== 1) throw new Error("Active premises not confirmed");
    const time = now();
    const day = ukDayRange(time);
    let data;
    if (name === "premises_check_summary") {
      // PostgREST and() expresses two bounds for the same column.
      const [completed, pending, temperatures, outOfRange] = await Promise.all([
        count("checks", {
          ...site,
          status: "eq.completed",
          and: "(completed_at.gte." + day.start + ",completed_at.lt." + day.end + ")",
        }),
        count("checks", { ...site, status: "eq.pending" }),
        count("temperature_logs", {
          ...site,
          and: "(logged_at.gte." + day.start + ",logged_at.lt." + day.end + ")",
        }),
        count("temperature_logs", {
          ...site,
          status: "eq.out_of_range",
          and: "(logged_at.gte." + day.start + ",logged_at.lt." + day.end + ")",
        }),
      ]);
      if (outOfRange > temperatures) throw new Error("Evidence changed during read");
      data = {
        scope: "selected premises",
        premisesId: context.locationId,
        ukDay: day.day,
        completedChecksToday: completed,
        visiblePendingChecksAllDates: pending,
        temperatureRecordsToday: temperatures,
        outOfRangeToday: outOfRange,
        sourceTables: ["checks", "temperature_logs"],
      };
    } else {
      const [visible, pending, missing, expired] = await Promise.all([
        count("suppliers", org),
        count("suppliers", { ...org, status: "eq.pending" }),
        count("suppliers", { ...org, cert_expires_on: "is.null" }),
        count("suppliers", { ...org, cert_expires_on: "lt." + day.day }),
      ]);
      if (pending > visible || missing + expired > visible)
        throw new Error("Evidence changed during read");
      data = {
        scope: "visible company suppliers",
        ukDay: day.day,
        visible,
        pending,
        missingRecordedExpiry: missing,
        recordedExpiryPassed: expired,
        sourceTables: ["suppliers"],
      };
    }
    return {
      ...data,
      organizationId: context.organizationId,
      reviewedAt: time.toISOString(),
      limitations:
        "RLS-visible recorded evidence only; counts are not a transaction snapshot, certification, physical stock or compliance decision.",
    };
  };
}

export function createProtocol(read, audit = () => {}) {
  let initialized = false;
  let ready = false;
  return async function handle(input) {
    if (
      !isObject(input) ||
      input.jsonrpc !== "2.0" ||
      typeof input.method !== "string" ||
      (input.id !== undefined && typeof input.id !== "string" && !Number.isSafeInteger(input.id))
    )
      return rpcError(null, -32600, "Invalid request");
    const { method, id, params } = input;
    if (id === undefined) {
      if (method === "notifications/initialized" && initialized && !ready && isEmpty(params))
        ready = true;
      return null;
    }
    if (method === "initialize") {
      if (
        initialized ||
        !isObject(params) ||
        typeof params.protocolVersion !== "string" ||
        !isObject(params.capabilities) ||
        !isObject(params.clientInfo) ||
        typeof params.clientInfo.name !== "string" ||
        typeof params.clientInfo.version !== "string"
      )
        return rpcError(id, -32602, "Invalid initialization");
      initialized = true;
      return rpcResult(id, {
        protocolVersion: PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "haccora-uk-readonly", version: "0.1.0" },
        instructions:
          "Use recorded evidence for human review only. No write or certification tools.",
      });
    }
    if (method === "ping" && isEmpty(params)) return rpcResult(id, {});
    if (!ready) return rpcError(id, -32002, "Initialize the connection first");
    if (method === "tools/list") {
      if (!isEmpty(params)) return rpcError(id, -32602, "No pagination or arguments supported");
      return rpcResult(id, { tools: definitions });
    }
    if (method !== "tools/call") return rpcError(id, -32601, "Method not found");
    if (
      !isObject(params) ||
      Object.keys(params).some((k) => !["name", "arguments"].includes(k)) ||
      !definitions.some((tool) => tool.name === params.name) ||
      !isEmpty(params.arguments)
    )
      return rpcError(id, -32602, "Invalid or unsupported tool");
    try {
      const result = await read(params.name);
      audit(params.name, "success");
      return rpcResult(id, {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: result,
        isError: false,
      });
    } catch {
      audit(params.name, "unavailable");
      return rpcResult(id, {
        content: [
          {
            type: "text",
            text: "Evidence unavailable or access not confirmed. Do not interpret unknown evidence as zero.",
          },
        ],
        isError: true,
      });
    }
  };
}

export async function runStdio({ input, output, handle }) {
  let pending = Buffer.alloc(0);
  for await (const chunk of input) {
    pending = Buffer.concat([pending, Buffer.from(chunk)]);
    let newline;
    while ((newline = pending.indexOf(10)) >= 0) {
      if (newline > MAX_LINE) throw new Error("MCP message exceeds limit");
      const line = pending.subarray(0, newline).toString("utf8");
      pending = Buffer.from(pending.subarray(newline + 1));
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        output.write(JSON.stringify(rpcError(null, -32700, "Parse error")) + "\n");
        continue;
      }
      const response = await handle(parsed);
      if (response !== null) output.write(JSON.stringify(response) + "\n");
    }
    if (pending.length > MAX_LINE) throw new Error("MCP message exceeds limit");
  }
}
