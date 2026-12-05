import { createClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "node:crypto";
import {
  DEMO_ORGANIZATION_ID,
  DEMO_ORGANIZATION_SLUG,
  ISOLATION_ORGANIZATION_ID,
  ISOLATION_ORGANIZATION_SLUG,
  demoEmails,
} from "./demo-client-config.mjs";
import {
  trainingEnvironment,
  trainingId,
  trainingEmail,
  trainingRoles,
  trainingScenarios,
  selectedScenarios,
} from "./training-demo-config.mjs";
import { seedTrainingSite } from "./training-demo-fixtures.mjs";

const { url, serviceKey, publishableKey, code, domain } = trainingEnvironment();
const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const scenarios = selectedScenarios(process.env.DEMO_TRAINING_NEW_BUSINESS);
const now = new Date();
const isoDaysFromNow = (days) => new Date(now.getTime() + days * 86400000).toISOString();
const dateDaysFromNow = (days) => isoDaysFromNow(days).slice(0, 10);
const allowed = new Map([
  [DEMO_ORGANIZATION_ID, DEMO_ORGANIZATION_SLUG],
  [ISOLATION_ORGANIZATION_ID, ISOLATION_ORGANIZATION_SLUG],
  ...trainingScenarios.map((scenario) => [trainingId(scenario.slot, 1), `training-${scenario.id}`]),
]);

function check(result, operation) {
  if (result.error) throw new Error(`${operation}: ${result.error.message}`);
  return result.data;
}

async function insertOnce(table, rows, onConflict = "id") {
  check(await admin.from(table).upsert(rows, { onConflict, ignoreDuplicates: true }), table);
}

// Do not seed a project containing any other customer, even beyond the first page.
for (let offset = 0; ; offset += 500) {
  const rows = check(
    await admin
      .from("organizations")
      .select("id,slug")
      .order("id")
      .range(offset, offset + 499),
    "Check project isolation",
  );
  for (const row of rows) {
    if (!allowed.has(row.id)) throw new Error("Unexpected organisation in training project.");
    if (row.slug !== allowed.get(row.id)) {
      throw new Error("Training organisation ID is already in use.");
    }
  }
  if (rows.length < 500) break;
}

const accounts = new Map();
const allAccounts = [];
for (let page = 1; ; page += 1) {
  const data = check(await admin.auth.admin.listUsers({ page, perPage: 100 }), "List identities");
  for (const user of data.users) {
    allAccounts.push(user);
    if (user.email) accounts.set(user.email.toLowerCase(), user);
  }
  if (data.users.length < 100) break;
}
const legacyRevoked = new Set([
  "d0000000-0000-4000-8000-000000000101",
  "d0000000-0000-4000-8000-000000000102",
]);
const expected = new Set(
  [
    ...Object.values(demoEmails()),
    ...trainingScenarios.flatMap((scenario) =>
      trainingRoles.map((role) => trainingEmail(scenario, role, domain)),
    ),
  ].map((email) => email.toLowerCase()),
);
for (const user of allAccounts) {
  const legacy = legacyRevoked.has(user.id) && user.user_metadata?.haccora_demo_revoked === true;
  if (legacy) continue;
  if (!expected.has(user.email?.toLowerCase()) || user.app_metadata?.haccora_demo_seed !== true) {
    throw new Error("Unexpected authentication identity in training project.");
  }
}

if (process.argv.includes("--preflight-only")) {
  process.stdout.write(
    "Independent training project and fixture allowlists verified. No writes.\n",
  );
  process.exit(0);
}

const platform = accounts.get(demoEmails().platformOwner.toLowerCase());
if (
  platform?.app_metadata?.haccora_demo_seed !== true ||
  platform.user_metadata?.haccora_demo_revoked === true
) {
  throw new Error("Run the protected base demo seed first.");
}
const operator = check(
  await admin.from("platform_operators").select("role,status").eq("user_id", platform.id).single(),
  "Check seeded platform owner",
);
if (operator.role !== "platform_owner" || operator.status !== "active") {
  throw new Error("The protected demo platform owner is not active.");
}
const plan = check(
  await admin
    .from("platform_plan_catalog")
    .select("enabled_modules")
    .eq("code", "group")
    .eq("active", true)
    .single(),
  "Read group plan",
);

async function ensureUser(scenario, role) {
  const email = trainingEmail(scenario, role, domain);
  const existing = accounts.get(email);
  if (existing) {
    if (
      existing.app_metadata?.haccora_training_scenario !== scenario.id ||
      existing.app_metadata?.haccora_training_role !== role ||
      existing.user_metadata?.haccora_demo_revoked === true ||
      (existing.banned_until && !(Date.parse(existing.banned_until) <= Date.now()))
    ) {
      throw new Error("Refusing to adopt an unverified or revoked identity.");
    }
    return check(
      await admin.auth.admin.updateUserById(existing.id, { password: code, email_confirm: true }),
      "Rotate training code",
    ).user;
  }
  return check(
    await admin.auth.admin.createUser({
      email,
      password: code,
      email_confirm: true,
      app_metadata: {
        haccora_demo_seed: true,
        haccora_training_scenario: scenario.id,
        haccora_training_role: role,
      },
      user_metadata: { full_name: `Training ${role}`, haccora_demo: true },
    }),
    "Create training identity",
  ).user;
}

async function provision(scenario) {
  const id = (suffix) => trainingId(scenario.slot, suffix);
  const organizationId = id(1);
  const sites = scenario.sites.map((name, index) => ({
    id: id(100 + index),
    organization_id: organizationId,
    name,
    timezone: "Europe/London",
    business_state: "England",
    address: { country: "United Kingdom" },
  }));
  const locationId = sites[0].id;
  const users = {};
  for (const role of trainingRoles) users[role] = await ensureUser(scenario, role);
  await insertOnce("organizations", [
    {
      id: organizationId,
      name: scenario.name,
      slug: `training-${scenario.id}`,
      created_by: users.owner.id,
      access_approved_at: now.toISOString(),
      access_approved_by: platform.id,
      access_approval_type: "trial",
      country_code: "GB",
      timezone: "Europe/London",
      enabled_modules: plan.enabled_modules,
    },
  ]);
  await insertOnce(
    "subscriptions",
    [
      {
        organization_id: organizationId,
        plan: "group",
        status: "trialing",
        seats: 10,
        location_limit: 3,
        trial_ends_at: isoDaysFromNow(60),
        current_period_end: isoDaysFromNow(60),
        currency: "gbp",
        billing_email: trainingEmail(scenario, "owner", domain),
      },
    ],
    "organization_id",
  );
  await insertOnce("locations", sites);
  await insertOnce(
    "organization_memberships",
    trainingRoles
      .filter((role) => role !== "inspector")
      .map((role, index) => ({
        id: id(200 + index),
        organization_id: organizationId,
        user_id: users[role].id,
        role,
        status: "active",
        accepted_at: now.toISOString(),
        invited_by: users.owner.id,
        default_location_id: locationId,
      })),
  );
  for (const role of trainingRoles) {
    const profile = check(
      await admin
        .from("profiles")
        .select("current_organization_id")
        .eq("id", users[role].id)
        .maybeSingle(),
      "Check training profile",
    );
    if (profile?.current_organization_id && profile.current_organization_id !== organizationId) {
      throw new Error("Unexpected active organisation for training identity.");
    }
    if (!profile?.current_organization_id) {
      check(
        await admin.from("profiles").upsert({
          id: users[role].id,
          full_name: `Training ${role}`,
          current_organization_id: organizationId,
          current_location_id: locationId,
          restaurant_name: scenario.name,
          location: scenario.sites[0],
          language: "en",
          vertical: "restaurant",
          business_state: "England",
          onboarded_at: now.toISOString(),
          push_alerts: false,
          email_alerts: false,
        }),
        "Set training context",
      );
    }
  }
  await insertOnce("inspector_access_grants", [
    {
      id: id(250),
      organization_id: organizationId,
      inspector_user_id: users.inspector.id,
      location_ids: sites.map((site) => site.id),
      evidence_scopes: [
        "haccp",
        "temperature",
        "cleaning",
        "allergens",
        "training",
        "traceability",
        "audits",
        "documents",
        "incidents",
        "equipment",
      ],
      valid_from: isoDaysFromNow(-1),
      valid_until: isoDaysFromNow(60),
      granted_by: users.owner.id,
      revoked_at: null,
      reason: "Synthetic training evidence only",
    },
  ]);
  if (scenario.id !== "new-business") {
    for (const [index, site] of sites.entries()) {
      await seedTrainingSite({
        insertOnce,
        id: (suffix) => id(1000 + index * 1000 + suffix),
        organizationId,
        locationId: site.id,
        users,
        isoDaysFromNow,
        dateDaysFromNow,
      });
    }
  }
  return users;
}

async function verify(scenario) {
  const organizationId = trainingId(scenario.slot, 1);
  for (const role of trainingRoles) {
    const client = createClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    try {
      check(
        await client.auth.signInWithPassword({
          email: trainingEmail(scenario, role, domain),
          password: code,
        }),
        "Sign in training identity",
      );
      const context = check(await client.rpc("get_my_context"), "Read context");
      if (context.organization_id !== organizationId || context.role !== role) {
        throw new Error("Training tenant or role mismatch.");
      }
      const visible = check(await client.from("organizations").select("id"), "Read organisations");
      if (visible.length !== 1 || visible[0].id !== organizationId) {
        throw new Error("Training tenant isolation failed.");
      }
      const rows = check(
        await client.from("temperature_logs").select("organization_id"),
        "Read temperature evidence",
      );
      if (
        rows.some((row) => row.organization_id !== organizationId) ||
        (scenario.id !== "new-business" && rows.length === 0)
      ) {
        throw new Error("Training evidence isolation or coverage failed.");
      }
      if (scenario.id !== "new-business" && role === "owner") {
        const siteIndex = scenario.sites.findIndex(
          (_, index) => trainingId(scenario.slot, 100 + index) === context.location_id,
        );
        if (siteIndex < 0) throw new Error("Unexpected training premises.");
        const siteId = trainingId(scenario.slot, 100 + siteIndex);
        const expectedTables = [
          ["suppliers", 300],
          ["stock_items", 310],
          ["ingredients", 320],
          ["recipes", 330],
          ["purchase_orders", 340],
          ["purchase_order_lines", 342],
          ["goods_in_logs", 350],
        ];
        for (const [table, suffix] of expectedTables) {
          const fixtureId = trainingId(scenario.slot, 1000 + siteIndex * 1000 + suffix);
          let query = client.from(table).select("id,organization_id").eq("id", fixtureId);
          const scopedTables = [
            "suppliers",
            "stock_items",
            "recipes",
            "purchase_orders",
            "goods_in_logs",
          ];
          if (scopedTables.includes(table)) {
            query = query.eq("location_id", siteId);
          }
          const fixture = check(await query.maybeSingle(), "Read " + table + " fixture");
          if (fixture?.organization_id !== organizationId) {
            throw new Error("Operational training fixture unavailable: " + table);
          }
        }
      }
      const forbidden = await client.rpc("get_platform_overview");
      if (!forbidden.error) throw new Error("Tenant identity can access the platform overview.");
      process.stdout.write(`PASS ${scenario.id} / ${role}\n`);
    } finally {
      await client.auth.signOut({ scope: "local" });
    }
  }
}

if (!process.argv.includes("--verify")) {
  const users = new Map();
  for (const scenario of scenarios) users.set(scenario.id, await provision(scenario));
  const hq = trainingId(3, 1);
  const partner = trainingId(6, 1);
  const links = check(
    await admin.from("franchise_links").select("headquarters_id").eq("franchisee_id", partner),
    "Check training franchise",
  );
  if (links.some((link) => link.headquarters_id !== hq)) {
    throw new Error("Unexpected franchise relationship.");
  }
  if (!links.length) {
    const invitationId = trainingId(3, 300);
    await insertOnce("franchise_invites", [
      {
        id: invitationId,
        headquarters_id: hq,
        code_hash: "\\x" + createHash("sha256").update(randomUUID()).digest("hex"),
        management_mode: "managed",
        created_by: users.get("franchise").owner.id,
        expires_at: isoDaysFromNow(1),
        consumed_at: now.toISOString(),
      },
    ]);
    await insertOnce("franchise_links", [
      {
        id: trainingId(3, 301),
        headquarters_id: hq,
        franchisee_id: partner,
        management_mode: "managed",
        invitation_id: invitationId,
        accepted_by: users.get("franchise-partner").owner.id,
      },
    ]);
  }
}
for (const scenario of scenarios) await verify(scenario);
process.stdout.write(
  "Training role and tenant read-boundary checks passed. Browser acceptance is separate.\n",
);
