import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { trainingEmail, trainingEnvironment, trainingId } from "./training-demo-config.mjs";

const { url, publishableKey, code, domain } = trainingEnvironment();
if (process.env.HACCORA_TRAINING_EXERCISE_CONFIRM !== "HACCORA_FICTIONAL_RECORDS_ONLY") {
  throw new Error("Explicit isolated training exercise confirmation required.");
}
const scenario = { id: "dark-kitchen", slot: 1 };
const foreignScenario = { id: "restaurant", slot: 5 };
const organizationId = trainingId(scenario.slot, 1);
const locationId = trainingId(scenario.slot, 100);
const scope = { organization_id: organizationId, location_id: locationId };
const clients = [];
const requireCheck = (condition, label) => {
  if (!condition) throw new Error("Real training exercise failed: " + label);
};
function confirmed(result, label) {
  requireCheck(!result.error && result.data !== null, label);
  return result.data;
}

async function signIn(selected, role) {
  const client = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  clients.push(client);
  const email = trainingEmail(selected, role, domain);
  const auth = confirmed(
    await client.auth.signInWithPassword({ email, password: code }),
    "training sign-in",
  );
  requireCheck(
    auth.user?.app_metadata?.haccora_demo_seed === true &&
      auth.user?.app_metadata?.haccora_training_scenario === selected.id &&
      auth.user?.app_metadata?.haccora_training_role === role,
    "server-owned training identity",
  );
  const context = confirmed(await client.rpc("get_my_context"), "live workspace");
  requireCheck(
    context.organization_id === trainingId(selected.slot, 1) &&
      context.location_id === trainingId(selected.slot, 100) &&
      context.role === role &&
      context.service_status === "active",
    "exact fictional role and site",
  );
  return { client, userId: auth.user.id, permissions: context.action_permissions ?? [] };
}

async function insert(actor, table, payload, fields) {
  return confirmed(
    await actor.client.from(table).insert(payload).select(fields).single(),
    "create " + table,
  );
}

try {
  // Verify all participating identities before creating any records.
  const owner = await signIn(scenario, "owner");
  const receiver = await signIn(scenario, "chef");
  const staff = await signIn(scenario, "staff");
  const inspector = await signIn(scenario, "inspector");
  const outsider = await signIn(foreignScenario, "owner");
  requireCheck(receiver.permissions.includes("purchasing.receive"), "authorised receiving role");
  requireCheck(!staff.permissions.includes("purchasing.receive"), "staff receiving restriction");
  const run = randomUUID();
  const product = "Fictional acceptance pasta " + run;
  const supplier = "Demo Pantry Supplies Ltd";
  const order = await insert(
    owner,
    "purchase_orders",
    {
      ...scope,
      id: randomUUID(),
      created_by: owner.userId,
      po_number: "TRAIN-PO-" + run,
      supplier,
      total_eur: 0,
      line_count: 0,
      status: "draft",
      notes: "Fictional acceptance only. No supplier dispatch.",
    },
    "id,status",
  );
  requireCheck(order.status === "draft", "draft purchase order");
  const sent = confirmed(
    await owner.client
      .from("purchase_orders")
      .update({ status: "sent" })
      .eq("id", order.id)
      .eq("organization_id", organizationId)
      .eq("location_id", locationId)
      .eq("status", "draft")
      .select("id,status")
      .single(),
    "record order sent",
  );
  requireCheck(sent.status === "sent", "sent order");
  const stock = await insert(
    owner,
    "stock_items",
    {
      ...scope,
      id: randomUUID(),
      created_by: owner.userId,
      name: product,
      supplier,
      unit: "kg",
      qty: 0,
      par: 10,
    },
    "id,qty,updated_at",
  );
  const receipt = await insert(
    receiver,
    "goods_in_logs",
    {
      ...scope,
      id: randomUUID(),
      user_id: receiver.userId,
      supplier,
      product,
      delivery_reference: "TRAIN-DN-" + run,
      batch_lot: "TRAIN-LOT-" + run,
      quantity: 12,
      unit: "kg",
      packaging_ok: true,
      condition_ok: true,
      allergen_label_ok: true,
      temp_ok: true,
      status: "accepted",
      notes: "Fictional acceptance delivery only.",
    },
    "id,status,stock_posting_eligible",
  );
  requireCheck(receipt.status === "accepted" && receipt.stock_posting_eligible, "eligible receipt");

  const linkInput = {
    p_order_id: order.id,
    p_receipt_id: receipt.id,
    p_confirm: true,
  };
  const posting = {
    p_receipt_id: receipt.id,
    p_stock_item_id: stock.id,
    p_expected_balance: Number(stock.qty),
    p_expected_updated_at: stock.updated_at,
    p_confirm_unposted: true,
  };
  for (const actor of [staff, inspector, outsider]) {
    requireCheck(
      Boolean((await actor.client.rpc("link_purchase_order_receipt", linkInput)).error),
      "foreign or inspector order mutation denied",
    );
    requireCheck(
      Boolean((await actor.client.rpc("post_goods_in_to_stock", posting)).error),
      "foreign or inspector stock mutation denied",
    );
  }

  const link = confirmed(
    await owner.client.rpc("link_purchase_order_receipt", linkInput),
    "associate receipt",
  );
  const repeatedLink = confirmed(
    await owner.client.rpc("link_purchase_order_receipt", linkInput),
    "retry receipt association",
  );
  requireCheck(
    link.purchase_order_id === order.id &&
      link.receipt_id === receipt.id &&
      link.id === repeatedLink.id,
    "single durable receipt association",
  );
  const movement = confirmed(
    await owner.client.rpc("post_goods_in_to_stock", posting),
    "post stock receipt",
  );
  const repeatedMovement = confirmed(
    await owner.client.rpc("post_goods_in_to_stock", posting),
    "retry stock receipt",
  );
  requireCheck(
    movement.id === repeatedMovement.id &&
      movement.reference_id === receipt.id &&
      Number(movement.balance_after) === 12,
    "single durable receipt movement",
  );
  const persisted = confirmed(
    await owner.client
      .from("stock_items")
      .select("qty,last_stock_receipt_id")
      .eq("id", stock.id)
      .single(),
    "reload stock evidence",
  );
  requireCheck(
    Number(persisted.qty) === 12 && persisted.last_stock_receipt_id === receipt.id,
    "persisted stock balance",
  );
  const inspection = confirmed(
    await inspector.client.from("goods_in_logs").select("id").eq("id", receipt.id).single(),
    "inspector reads delivery",
  );
  requireCheck(inspection.id === receipt.id, "read-only inspection evidence");
  const foreign = confirmed(
    await outsider.client.from("goods_in_logs").select("id").eq("id", receipt.id),
    "foreign receipt query",
  );
  requireCheck(foreign.length === 0, "foreign tenant evidence denied");
  console.log("PASS actual training purchasing, receiving, stock, retry and inspector workflow");
} finally {
  await Promise.allSettled(clients.map((client) => client.auth.signOut({ scope: "local" })));
}
