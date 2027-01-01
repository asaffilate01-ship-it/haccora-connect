import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";

function load(path, require = () => ({})) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  vm.runInNewContext(code, { exports, require });
  return exports;
}
const input = load("mobile/lib/evidence-input.ts");
function queueHarness() {
  const index = new Map(),
    secure = new Map(),
    inserted = [];
  let user = "A",
    selectedOrg = null,
    selectedSite = "site-a",
    role = "staff",
    serviceStatus = "active",
    contextError = false,
    online = false,
    nextId = 0,
    networkFailure = false,
    storageFailure = false;
  let upload = async () => ({ error: null });
  const modules = {
    "@react-native-async-storage/async-storage": {
      default: {
        getItem: async (k) => index.get(k) ?? null,
        setItem: async (k, v) => {
          index.set(k, v);
        },
      },
    },
    "expo-secure-store": {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: "device",
      getItemAsync: async (k) => secure.get(k) ?? null,
      setItemAsync: async (k, v) => {
        if (storageFailure) throw Error("storage");
        secure.set(k, v);
      },
      deleteItemAsync: async (k) => secure.delete(k),
    },
    "expo-crypto": { randomUUID: () => `job-${++nextId}` },
    "@react-native-community/netinfo": {
      default: {
        fetch: async () => {
          if (networkFailure) throw Error("offline");
          return { isConnected: online };
        },
        addEventListener: () => () => {},
      },
    },
    "react-native": { Platform: { OS: "ios" } },
    "./supabase": {
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session: user ? { user: { id: user } } : null },
            error: null,
          }),
        },
        rpc: async (name) => {
          assert.equal(name, "get_my_context");
          return {
            data: contextError
              ? null
              : {
                  organization_id: selectedOrg ?? "org-" + user,
                  location_id: selectedSite,
                  role,
                  membership_status: "active",
                  service_status: serviceStatus,
                  action_permissions: ["purchasing.receive"],
                },
            error: contextError ? { message: "unavailable" } : null,
          };
        },
        from: (table) => ({
          insert: async (payload) => {
            inserted.push({ table, payload });
            return upload(payload);
          },
        }),
      },
    },
  };
  const api = load("mobile/lib/offline-queue.ts", (name) => modules[name]);
  return {
    api,
    index,
    secure,
    inserted,
    setUser: (v) => {
      user = v;
    },
    reopen: () => load("mobile/lib/offline-queue.ts", (name) => modules[name]),
    selectSite: (v) => {
      selectedSite = v;
    },
    selectOrg: (v) => {
      selectedOrg = v;
    },
    setRole: (v) => {
      role = v;
    },
    setServiceStatus: (v) => {
      serviceStatus = v;
    },
    failContext: (v) => {
      contextError = v;
    },
    online: () => {
      online = true;
    },
    failNetwork: () => {
      networkFailure = true;
    },
    failStorage: () => {
      storageFailure = true;
    },
    upload: (fn) => {
      upload = fn;
    },
  };
}
const evidence = (user_id) => ({
  user_id,
  organization_id: "org-" + user_id,
  location_id: "site-a",
  title: "Opening check",
});
test("decimal parser rejects blank/non-decimal values and preserves real zero", () => {
  for (const raw of ["", " ", "0x10", "1e2", "Infinity", "1,2,3", "--1"])
    assert.equal(input.decimalInput(raw), null, raw);
  for (const [raw, expected] of [
    ["0", 0],
    ["-18,5", -18.5],
    [" 4.2 ", 4.2],
    [".5", 0.5],
  ])
    assert.equal(input.decimalInput(raw), expected);
});
test("a durable local save succeeds even when background network sync fails", async () => {
  const h = queueHarness();
  h.failNetwork();
  assert.equal(await h.api.enqueue("checks", evidence("A")), "job-1");
  await assert.rejects(h.api.flush());
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
  assert.equal(h.secure.size, 1);
});
test("wrong-account enqueue and failed secure storage never report successful saving", async () => {
  const h = queueHarness();
  await assert.rejects(h.api.enqueue("checks", evidence("B")));
  assert.equal(h.secure.size, 0);
  h.failStorage();
  await assert.rejects(h.api.enqueue("checks", evidence("A")));
  assert.equal(h.index.size, 0);
});
test("uploads and status belong to the current account while other evidence is retained", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  h.setUser("B");
  await h.api.enqueue("checks", evidence("B"));
  await h.api.flush();
  h.online();
  await h.api.flush();
  assert.equal(h.inserted.length, 1);
  assert.equal(h.inserted[0].payload.user_id, "B");
  assert.equal((await h.api.getQueueStatus("org-B")).pending, 0);
  h.setUser("A");
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
});
test("uniqueness conflicts and thrown requests retain evidence until a confirmed upload", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  h.online();
  h.upload(async () => ({ error: { code: "23505" } }));
  await h.api.flush();
  assert.equal((await h.api.getQueueStatus("org-A")).failed, 1);
  h.upload(async () => {
    throw Error("lost response");
  });
  await h.api.flush();
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
  h.upload(async () => ({ error: null }));
  await h.api.flush();
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 0);
  assert.equal(h.secure.size, 0);
});
test("an account change during a batch prevents the next account-mismatched upload", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  h.online();
  h.upload(async () => {
    h.setUser("B");
    return { error: null };
  });
  await h.api.flush();
  assert.equal(h.inserted.length, 1);
  h.setUser("A");
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
});

const nodes = (t) =>
  !t || typeof t !== "object"
    ? []
    : Array.isArray(t)
      ? t.flatMap(nodes)
      : [t, ...nodes(t.props?.children)];
function formHarness(file, enqueue) {
  const values = [],
    refs = [],
    alerts = [];
  let cursor = 0,
    refCursor = 0;
  const jsx = (type, props) => ({ type, props });
  let copy = {};
  try {
    copy = load("mobile/lib/native-copy.ts").nativeCopy.en;
  } catch {}
  const mod = load("mobile/app/" + file + ".tsx", (name) => {
    if (name === "@/lib/theme") return { colours: {}, screen: {} };
    if (name === "react")
      return {
        useState: (v) => {
          const i = cursor++;
          if (!(i in values)) values[i] = v;
          return [
            values[i],
            (next) => {
              values[i] = next;
            },
          ];
        },
        useRef: (v) => {
          const i = refCursor++;
          return refs[i] ?? (refs[i] = { current: v });
        },
      };
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "react-native")
      return {
        Alert: { alert: (...v) => alerts.push(v) },
        Pressable: "button",
        TextInput: "input",
        Text: "text",
        View: "view",
        ScrollView: "scroll",
        useWindowDimensions: () => ({ width: 390, fontScale: 1 }),
        StyleSheet: { create: (v) => v },
      };
    if (name === "expo-router") return { Redirect: "redirect" };
    if (name === "@/lib/session")
      return {
        useSession: () => ({
          session: { user: { id: "A" } },
          workspaceReady: true,
          organizationId: "org-A",
          locationId: "site-A",
          role: "staff",
          serviceStatus: "active",
          loading: false,
        }),
      };
    if (name === "@/lib/native-language") return { useNativeLanguage: () => ({ copy }) };
    if (name === "@/lib/evidence-input") return input;
    if (name === "@/lib/check-evidence") return load("mobile/lib/check-evidence.ts");
    if (name === "@/components/PendingChecks") return { PendingChecks: "pending-checks" };
    if (name === "@/lib/offline-queue") return { enqueue };
    throw Error("Unexpected dependency " + name);
  });
  const render = () => {
    cursor = 0;
    refCursor = 0;
    const root = file === "checks" ? mod.SiteChecks() : mod.default();
    return typeof root.type === "function" ? root.type(root.props) : root;
  };
  return {
    render,
    alerts,
    fields: () => nodes(render()).filter((n) => n.type === "input"),
    button: () =>
      nodes(render())
        .filter((n) => n.type === "button")
        .at(-1),
  };
}
test("temperature form rejects blank reading/limits but queues an explicit zero", async () => {
  const jobs = [];
  const h = formHarness("temperature", async (table, payload) => {
    jobs.push({ table, payload });
  });
  h.fields()[0].props.onChangeText("Fridge");
  await h.button().props.onPress();
  assert.equal(jobs.length, 0);
  h.fields()[3].props.onChangeText("0");
  h.fields()[1].props.onChangeText(" ");
  await h.button().props.onPress();
  assert.equal(jobs.length, 0);
  h.fields()[1].props.onChangeText("0");
  await h.button().props.onPress();
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].payload.reading, 0);
});
test("checks suppress duplicate taps and retain input after storage failure", async () => {
  let reject,
    calls = 0;
  const promise = new Promise((_, r) => {
    reject = r;
  });
  const h = formHarness("checks", () => {
    calls++;
    return promise;
  });
  h.fields()[0].props.onChangeText("Opening");
  const button = h.button();
  const first = button.props.onPress();
  await button.props.onPress();
  assert.equal(calls, 1);
  reject(Error("storage"));
  await first;
  assert.equal(h.fields()[0].props.value, "Opening");
  assert.equal(h.button().props.disabled, false);
  assert.match(h.alerts.at(-1)[0], /Not saved/);
});

test("cleaning and equipment evidence use their own author fields", async () => {
  const h = queueHarness();
  await h.api.enqueue("cleaning_completions", {
    completed_by: "A",
    organization_id: "org-A",
    location_id: "site-a",
  });
  await h.api.enqueue("asset_events", {
    recorded_by: "A",
    organization_id: "org-A",
    location_id: "site-a",
  });
  await h.api.flush();
  await assert.rejects(
    h.api.enqueue("asset_events", { recorded_by: "B", organization_id: "org-B" }),
  );
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 2);
});

test("recovery summaries expose only current-account metadata", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", { ...evidence("A"), note: "private evidence" });
  await h.api.flush();
  const [item] = await h.api.listQueuedEvidence("org-A");
  assert.equal(item.id, "job-1");
  assert.equal(item.state, "pending");
  assert.equal(item.payload, undefined);
  assert.equal(item.note, undefined);
  h.setUser("B");
  assert.equal((await h.api.listQueuedEvidence("org-A")).length, 0);
});
test("duplicate or malformed index data fails closed without rewriting storage", async () => {
  for (const value of ['["job-1","job-1"]', "{}", "[null]", "broken", ""]) {
    const h = queueHarness();
    h.index.set("haccora-offline-queue-v1", value);
    await assert.rejects(h.api.listQueuedEvidence("org-A"));
    await assert.rejects(h.api.enqueue("checks", evidence("A")));
    assert.equal(h.index.get("haccora-offline-queue-v1"), value);
  }
});
test("damaged or mismatched secure records cannot be uploaded or discarded", async () => {
  for (const mutate of [
    (job) => {
      job.payload.idempotency_key = "other";
    },
    (job) => {
      job.table = "users";
    },
    (job) => {
      job.attempts = -1;
    },
    (job) => {
      job.queuedAt = "invalid";
    },
  ]) {
    const h = queueHarness();
    await h.api.enqueue("checks", evidence("A"));
    await h.api.flush();
    const key = "haccora-offline-job-job-1";
    const job = JSON.parse(h.secure.get(key));
    mutate(job);
    const damaged = JSON.stringify(job);
    h.secure.set(key, damaged);
    h.online();
    await assert.rejects(h.api.flush());
    assert.equal(h.inserted.length, 0);
    assert.equal(h.secure.get(key), damaged);
    assert.equal(h.index.get("haccora-offline-queue-v1"), '["job-1"]');
  }
});
test("conflict summaries use a safe state instead of raw provider error text", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  h.online();
  h.upload(async () => ({ error: { code: "23505", message: "sensitive backend context" } }));
  await h.api.flush();
  const [item] = await h.api.listQueuedEvidence("org-A");
  assert.equal(item.state, "conflict");
  assert.equal(item.attempts, 1);
  assert.doesNotMatch(JSON.stringify(item), /sensitive|lastError/);
});

test("large retry counts never discard failed evidence", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  const key = "haccora-offline-job-job-1";
  const job = JSON.parse(h.secure.get(key));
  job.attempts = 10000;
  h.secure.set(key, JSON.stringify(job));
  h.online();
  h.upload(async () => ({ error: { code: "network" } }));
  await h.api.flush();
  assert.equal((await h.api.listQueuedEvidence("org-A"))[0].attempts, 10001);
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
});

test("same account cannot expose or upload another organisation's queued evidence", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.enqueue("checks", { ...evidence("A"), organization_id: "org-other" });
  await h.api.flush();
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
  assert.equal((await h.api.listQueuedEvidence("org-other")).length, 1);
  h.online();
  await h.api.flush("org-other");
  assert.equal(h.inserted.length, 0);
  await h.api.flush();
  assert.equal(h.inserted.length, 1);
  assert.equal(h.inserted[0].payload.organization_id, "org-A");
  assert.equal((await h.api.getQueueStatus("org-other")).pending, 1);
  h.selectOrg("org-other");
  await h.api.flush();
  assert.equal(h.inserted.length, 2);
  assert.equal(h.inserted[1].payload.organization_id, "org-other");
});

test("frozen tenants, inspectors and unverified workspace context retain queued evidence", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  h.online();
  h.setServiceStatus("frozen");
  await h.api.flush();
  h.setServiceStatus("active");
  h.setRole("inspector");
  await h.api.flush();
  h.setRole("staff");
  h.failContext(true);
  await h.api.flush();
  assert.equal(h.inserted.length, 0);
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
  h.failContext(false);
  await h.api.flush();
  assert.equal(h.inserted.length, 1);
});

test("organisation switching during a batch stops subsequent mismatched uploads", async () => {
  const h = queueHarness();
  await h.api.enqueue("checks", evidence("A"));
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  h.online();
  h.upload(async () => {
    h.selectOrg("org-other");
    return { error: null };
  });
  await h.api.flush();
  assert.equal(h.inserted.length, 1);
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
});

test("reopening cleaning restores only the signed-in user's kitchen and UK-day queue", async () => {
  const h = queueHarness();
  const period = { start: "2026-10-24T23:00:00.000Z", end: "2026-10-26T00:00:00.000Z" };
  const entry = {
    organization_id: "org-A",
    location_id: "site-a",
    completed_by: "A",
    task_id: "prep",
    completed_at: "2026-10-25T23:40:00Z",
    notes: "Private cleaning details",
  };
  for (const patch of [
    {},
    { task_id: "old", completed_at: "2026-10-24T22:59:59Z" },
    { task_id: "later", completed_at: period.end },
    { task_id: "elsewhere", location_id: "site-b" },
    { task_id: "other-org", organization_id: "org-B" },
  ]) {
    await h.api.enqueue("cleaning_completions", { ...entry, ...patch });
  }
  await h.api.flush();
  h.setUser("B");
  await h.api.enqueue("cleaning_completions", { ...entry, completed_by: "B", task_id: "coworker" });
  await h.api.flush();
  const fresh = h.reopen();
  await assert.rejects(fresh.readCleaningQueue("A", "org-A", "site-a", period));
  h.setUser("A");
  const read = () => fresh.readCleaningQueue("A", "org-A", "site-a", period);
  assert.deepEqual(Object.fromEntries(await read()), { prep: "pending" });
  h.selectSite("site-c");
  h.online();
  await fresh.flush();
  assert.equal(h.inserted.length, 0);
  h.selectSite("site-a");
  h.upload(async () => ({ error: { code: "network" } }));
  await fresh.flush();
  assert.deepEqual(Object.fromEntries(await read()), { prep: "failed" });
  h.upload(async () => ({ error: { code: "23505" } }));
  await fresh.flush();
  assert.deepEqual(Object.fromEntries(await read()), { prep: "conflict" });
  h.upload(async () => ({ error: null }));
  await fresh.flush();
  assert.equal((await read()).size, 0);
  assert.equal((await fresh.readCleaningQueue("A", "org-A", "site-b", period)).size, 1);
});

test("all queued evidence waits for its original premises after a workspace switch", async () => {
  const h = queueHarness();
  const scope = { organization_id: "org-A", location_id: "site-a" };
  for (const table of ["checks", "temperature_logs", "haccp_flow_runs", "goods_in_logs"]) {
    await h.api.enqueue(table, { ...scope, user_id: "A" });
  }
  await h.api.enqueue("cleaning_completions", { ...scope, completed_by: "A" });
  await h.api.enqueue("asset_events", { ...scope, recorded_by: "A" });
  await h.api.flush();
  h.selectSite("site-b");
  h.online();
  await h.api.flush();
  assert.equal(h.inserted.length, 0);
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 6);
  h.selectSite("site-a");
  await h.api.flush();
  assert.equal(h.inserted.length, 6);
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 0);
});

test("new evidence requires a premises but unscoped legacy evidence is retained", async () => {
  const h = queueHarness();
  await assert.rejects(h.api.enqueue("checks", { user_id: "A", organization_id: "org-A" }));
  await h.api.enqueue("checks", evidence("A"));
  await h.api.flush();
  const key = "haccora-offline-job-job-2";
  const job = JSON.parse(h.secure.get(key));
  delete job.payload.location_id;
  h.secure.set(key, JSON.stringify(job));
  h.online();
  await h.api.flush();
  assert.equal(h.inserted.length, 0);
  assert.equal((await h.api.getQueueStatus("org-A")).pending, 1);
});
