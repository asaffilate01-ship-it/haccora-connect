import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const dayModule = {};
vm.runInNewContext(
  ts.transpileModule(
    readFileSync(new URL("../src/lib/operational-day.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText,
  { exports: dayModule, Date, Intl },
);

const refreshModule = {};
vm.runInNewContext(
  ts.transpileModule(
    readFileSync(new URL("../src/lib/refresh-queue.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText,
  { exports: refreshModule, Promise },
);

// Exercise the actual components' async transitions without live credentials.
// JSX remains a tree so no browser or auth bypass is added to the application.
function harness(file, component, respond) {
  const state = [],
    refs = [],
    effects = [],
    requests = [];
  let cursor = 0,
    refCursor = 0,
    first = true;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = initial;
      return [
        state[i],
        (value) => {
          state[i] = typeof value === "function" ? value(state[i]) : value;
        },
      ];
    },
    useRef(initial) {
      const i = refCursor++;
      return (refs[i] ??= { current: initial });
    },
    useCallback: (fn) => fn,
    useEffect: (fn) => {
      if (first) effects.push(fn);
    },
  };
  const jsx = (type, props) => ({ type, props });
  const query = (table) => {
    const request = { table, mutation: false, head: false, filters: [] };
    requests.push(request);
    const chain = new Proxy(
      {},
      {
        get: (_, key) => {
          if (key === "then")
            return (resolve, reject) =>
              Promise.resolve()
                .then(() => respond(request))
                .then(resolve, reject);
          return (...args) => {
            if (key === "update") request.mutation = true;
            if (key === "eq" || key === "in") request.filters.push([key, ...args]);
            if (key === "select" && args[1]?.head) request.head = true;
            return chain;
          };
        },
      },
    );
    return chain;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  const supabase = {
    from: query,
    rpc: () => Promise.resolve({ data: [] }),
    channel: () => channel,
    removeChannel() {},
  };
  const exports = {};
  const source =
    readFileSync(new URL("../" + file, import.meta.url), "utf8") +
    `\nexport { ${component} as UnderTest };`;
  const output = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const mockRequire = (name) => {
    if (name === "@/lib/operational-day") return dayModule;
    if (name === "@/lib/refresh-queue") return refreshModule;
    if (name === "react") return react;
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name.includes("/supabase/")) return { supabase };
    if (name === "@/lib/auth")
      return {
        useAuth: () => ({
          user: {
            id: "staff-fixture",
            name: "Test User",
            role: "staff",
            serviceStatus: "active",
            location: "Test kitchen",
            organizationId: "org-fixture",
            locationId: "site-fixture",
          },
        }),
      };
    if (name === "@/lib/i18n") return { useI18n: () => ({ lang: "en", t: (key) => key }) };
    if (name === "@tanstack/react-router")
      return { createFileRoute: () => (value) => value, Link: "a" };
    return new Proxy({}, { get: (_, key) => key });
  };
  vm.runInNewContext(output, {
    exports,
    require: mockRequire,
    Date,
    Set,
    Map,
    Promise,
    Intl,
    setInterval: () => 1,
    clearInterval() {},
  });
  const render = () => {
    cursor = 0;
    refCursor = 0;
    const tree = exports.UnderTest();
    first = false;
    return tree;
  };
  const tree = render();
  const cleanups = effects.map((effect) => effect());
  return { tree, render, requests, cleanup: () => cleanups.forEach((fn) => fn?.()) };
}
function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
function text(tree) {
  if (tree == null || typeof tree === "boolean") return "";
  if (typeof tree !== "object") return String(tree);
  if (Array.isArray(tree)) return tree.map(text).join(" ");
  return text(tree.props?.children);
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
const success = () => ({ data: [], count: 0, error: null });

test("alerts distinguish query failures from confirmed empty data and recover on retry", async () => {
  let fail = true;
  const h = harness("src/routes/app.index.tsx", "ActionsCard", () =>
    fail ? { data: null, error: { message: "offline" } } : success(),
  );
  await settle();
  let tree = h.render();
  assert.match(text(tree), /Alerts could not be loaded/);
  assert.doesNotMatch(text(tree), /No open alerts/);
  fail = false;
  nodes(tree)
    .find((node) => node.type === "button")
    .props.onClick();
  await settle();
  tree = h.render();
  assert.doesNotMatch(text(tree), /Alerts could not be loaded/);
  assert.ok(nodes(tree).some((node) => node.props?.className?.includes("text-success")));
  h.cleanup();
});

test("rejected metrics requests expose recovery instead of an endless spinner", async () => {
  const h = harness("src/components/LiveMetrics.tsx", "LiveMetrics", () =>
    Promise.reject(new Error("network")),
  );
  await settle();
  const tree = h.render();
  assert.equal(tree.props.role, "alert");
  assert.match(text(tree), /Live metrics are unavailable/);
  const retry = nodes(tree).find((node) => node.type === "button" || node.type === "ActionButton");
  assert.ok(retry, "The failure state must expose a retry action");
  assert.equal(retry.props.type, "button");
  assert.equal(typeof retry.props.onClick, "function");
  h.cleanup();
});

test("missing count is unknown, never a confirmed zero", async () => {
  const h = harness("src/components/LiveMetrics.tsx", "LiveMetrics", () => ({
    data: null,
    count: null,
    error: null,
  }));
  await settle();
  assert.equal(h.render().props.role, "alert");
  h.cleanup();
});

test("dashboard hides operational cards while loading and after a rejected request", async () => {
  const h = harness("src/routes/app.index.tsx", "Dashboard", () =>
    Promise.reject(new Error("offline")),
  );
  assert.ok(!nodes(h.tree).some((node) => node.type?.name === "StaffView"));
  await settle();
  const tree = h.render();
  assert.match(text(tree), /Dashboard data is unavailable/);
  assert.ok(!nodes(tree).some((node) => node.type?.name === "StaffView"));
  h.cleanup();
});

test("zero-row check updates surface an error and never report success", async () => {
  const h = harness("src/routes/app.index.tsx", "Dashboard", (request) =>
    request.mutation
      ? { data: null, error: null }
      : request.table === "checks" && !request.head
        ? {
            data: [
              {
                id: "missing-or-forbidden",
                user_id: "staff-fixture",
                location_id: "site-fixture",
                status: "pending",
                completed_at: null,
                created_at: new Date().toISOString(),
              },
            ],
            count: 1,
            error: null,
          }
        : success(),
  );
  await settle();
  const view = nodes(h.render()).find((node) => node.type?.name === "StaffView");
  assert.ok(view);
  await view.props.done("unseen");
  assert.equal(h.requests.filter((r) => r.mutation).length, 0);
  await view.props.done("missing-or-forbidden");
  const writes = h.requests.filter((r) => r.mutation);
  assert.equal(writes.length, 1);
  for (const [k, v] of [
    ["user_id", "staff-fixture"],
    ["location_id", "site-fixture"],
    ["status", "pending"],
  ])
    assert.ok(writes[0].filters.some(([, key, value]) => key === k && value === v));
  assert.match(text(h.render()), /check could not be saved/);
  h.cleanup();
});

test("an alerts response arriving after unmount cannot overwrite state", async () => {
  let resolve;
  const response = new Promise((done) => {
    resolve = done;
  });
  const h = harness("src/routes/app.index.tsx", "ActionsCard", () => response);
  await settle();
  h.cleanup();
  resolve(success());
  await settle();
  assert.doesNotMatch(text(h.render()), /No open alerts/);
});

test("capped dashboard tasks disclose the server total and link to all checks", async () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({
    id: String(i),
    title: "Check " + i,
    kind: "opening",
    status: "pending",
    created_at: new Date().toISOString(),
    user_id: "staff-fixture",
  }));
  const h = harness("src/routes/app.index.tsx", "Dashboard", (request) =>
    request.table === "checks"
      ? request.head
        ? {
            data: null,
            count: request.filters.some(([, key, v]) => key === "status" && v === "completed")
              ? 15
              : 0,
            error: null,
          }
        : { data: rows, count: 35, error: null }
      : success(),
  );
  await settle();
  const tree = h.render();
  assert.match(text(tree), /Showing 20 of 35 checks created today/);
  assert.equal(nodes(tree).find((n) => n.type?.name === "StaffView").props.completed, 15);
  assert.ok(
    nodes(tree).some(
      (node) => node.props?.to === "/app/checks" && text(node).includes("Selected kitchen checks"),
    ),
  );
  h.cleanup();
});

test("dashboard treats missing head counts as unavailable instead of zero", async () => {
  const h = harness("src/routes/app.index.tsx", "Dashboard", (request) =>
    request.table === "alerts" && request.head
      ? { data: null, count: null, error: null }
      : success(),
  );
  await settle();
  const tree = h.render();
  assert.match(text(tree), /Some dashboard data could not be loaded/);
  assert.ok(!nodes(tree).some((node) => node.type?.name === "StaffView"));
  h.cleanup();
});

test("dashboard and live metrics explicitly filter every operational query to the current organisation", async () => {
  for (const [file, component] of [
    ["src/routes/app.index.tsx", "Dashboard"],
    ["src/components/LiveMetrics.tsx", "LiveMetrics"],
    ["src/routes/app.index.tsx", "ActionsCard"],
  ]) {
    const h = harness(file, component, success);
    await settle();
    assert.ok(h.requests.length > 0);
    for (const request of h.requests.filter((item) => item.table !== "profiles")) {
      assert.ok(
        request.filters.some(
          ([operator, column, value]) =>
            operator === "eq" && column === "organization_id" && value === "org-fixture",
        ),
        `${component}: ${request.table} must use the selected organisation`,
      );
    }
    h.cleanup();
  }
});

test("a capped rota result cannot present a false complete dashboard", async () => {
  const h = harness("src/routes/app.index.tsx", "Dashboard", (request) =>
    request.table === "shifts" ? { data: [], count: 5, error: null } : success(),
  );
  await settle();
  assert.match(text(h.render()), /Some dashboard data could not be loaded/);
  assert.ok(!nodes(h.render()).some((node) => node.type?.name === "StaffView"));
  h.cleanup();
});

test("temperature counts include unclassified readings in their denominator", async () => {
  const h = harness("src/routes/app.index.tsx", "Dashboard", (request) => {
    if (request.table !== "temperature_logs") return success();
    const status = request.filters.find((item) => item[1] === "status");
    return { data: [], count: status ? (status[0] === "eq" ? 3 : 1) : 5, error: null };
  });
  await settle();
  assert.ok(
    h.requests.some(
      (request) =>
        request.table === "temperature_logs" &&
        !request.filters.some((item) => item[1] === "status"),
    ),
  );
  assert.ok(nodes(h.render()).some((node) => node.type?.name === "StaffView"));
  h.cleanup();
});
