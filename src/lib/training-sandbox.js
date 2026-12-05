(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  let data = null;
  let active = new URLSearchParams(window.location.search).get("lesson") ?? "";
  let busy = false;
  let walkthroughOpen = false;
  let walkthroughStep = 0;
  const message = (text) => {
    byId("message").textContent = text;
  };
  const roleName = (role) => role.replaceAll("_", " ");
  const option = (value, label) => {
    const node = document.createElement("option");
    node.value = value;
    node.textContent = label;
    return node;
  };
  function choices(id, items, selected) {
    const element = byId(id);
    element.replaceChildren(...items.map(([value, label]) => option(value, label)));
    element.value = selected;
  }
  function showLogin() {
    data = null;
    byId("workspace").hidden = true;
    byId("login").hidden = false;
    byId("signout").hidden = true;
  }
  async function api(payload) {
    if (busy) return;
    busy = true;
    message("");
    const buttons = Array.from(document.querySelectorAll("button, select"));
    buttons.forEach((node) => {
      node.disabled = true;
    });
    try {
      const response = await fetch("/api/training-sandbox", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, revision: data?.revision }),
      });
      const value = await response.json();
      if (!response.ok) {
        if (response.status === 401) showLogin();
        if (response.status === 409) {
          message("Workspace changed in another tab. Refresh before saving.");
          return;
        }
        throw new Error(value.error || "Training request failed");
      }
      if (value.signedOut) showLogin();
      if (value.snapshot) {
        data = value.snapshot;
        render();
      }
      if (payload.action === "record") message("Practice record saved.");
      if (payload.action === "resolve") message("Linked corrective action resolved.");
      if (payload.action === "review-evidence") message("Evidence walkthrough reviewed.");
      if (payload.action === "add-business") message("Practice business created.");
    } catch (error) {
      if (payload.action === "switch" && data) render();
      message(error instanceof Error ? error.message : "Unable to connect. Please retry.");
    } finally {
      busy = false;
      buttons.forEach((node) => {
        node.disabled = false;
      });
      if (data) renderWalkthrough();
    }
  }
  function render() {
    if (!data) return;
    byId("login").hidden = true;
    byId("workspace").hidden = false;
    byId("signout").hidden = false;
    const business = data.businesses.find((item) => item.id === data.business);
    byId("company").textContent = business.name;
    byId("scope").textContent = business.type + " · " + data.site + " · " + roleName(data.role);
    choices(
      "business",
      data.businesses.map((item) => [item.id, item.name]),
      data.business,
    );
    choices(
      "site",
      business.sites.map((site) => [site, site]),
      data.site,
    );
    choices(
      "role",
      data.roles.map((role) => [role, roleName(role)]),
      data.role,
    );
    byId("add-panel").hidden =
      data.role !== "owner" || data.businesses.some((item) => item.id === "new-business");
    byId("count").textContent = String(data.records.length);
    byId("issues").textContent = String(data.openIssues.length);
    const completed = data.modules.filter((item) => item.completed).length;
    byId("progress-count").textContent = completed + " / " + data.modules.length;
    byId("lesson-progress").max = data.modules.length;
    byId("lesson-progress").value = completed;
    byId("tools").textContent = String(data.modules.length);
    if (!data.modules.some((item) => item.id === active)) {
      active = data.modules[0].id;
      walkthroughOpen = false;
      walkthroughStep = 0;
    }
    renderTools();
    const module = data.modules.find((item) => item.id === active);
    byId("module-title").textContent = module.title;
    byId("exercise").textContent = module.explanation;
    const isAction = active === "actions";
    const writable = module.writable && !isAction;
    byId("record-form").hidden = !writable;
    byId("readonly").hidden = module.writable;
    byId("title").value = module.item;
    byId("note").value = "";
    byId("result").value = "recorded";
    byId("reading-field").hidden = active !== "temperature";
    byId("temperature").required = active === "temperature" && writable;
    byId("temperature").value = "";
    const batchModule = active === "goods-in" || active === "stock";
    byId("batch-fields").hidden = !batchModule;
    byId("batch").required = batchModule && writable;
    byId("quantity").required = batchModule && writable;
    byId("batch").value = "";
    byId("quantity").value = "";
    renderWalkthrough();
    renderCases();
    byId("records").replaceChildren(
      ...data.records
        .filter((item) => item.module === active)
        .reverse()
        .map((record) => {
          const container = document.createElement("article");
          container.className = "record";
          const heading = document.createElement("strong");
          heading.textContent = record.title + " · " + record.result;
          const note = document.createElement("p");
          note.textContent = record.note;
          const time = document.createElement("small");
          time.textContent =
            roleName(record.actor) +
            " · " +
            new Date(record.created).toLocaleString("en-GB", { timeZone: "Europe/London" });
          container.append(heading, note, time);
          const details = [];
          if (record.temperatureC !== undefined) details.push(record.temperatureC + "°C");
          if (record.batch) details.push("Batch " + record.batch, record.quantity + " units");
          if (record.sourceId) details.push("Linked source: " + record.sourceId);
          if (details.length) {
            const detail = document.createElement("p");
            detail.textContent = details.join(" · ");
            container.append(detail);
          }
          if (!module.writable) {
            const review = document.createElement("button");
            review.textContent = "Review this evidence";
            review.addEventListener(
              "click",
              () => void api({ action: "review-evidence", id: record.id }),
            );
            container.append(review);
          }
          return container;
        }),
    );
    if (!byId("records").children.length)
      byId("records").textContent = "No practice records for this tool yet.";
  }

  function renderTools() {
    if (!data) return;
    const query = byId("tool-search").value.trim().toLowerCase();
    const tools = data.modules.filter((module) =>
      (module.title + " " + module.lesson).toLowerCase().includes(query),
    );
    byId("modules").replaceChildren(
      ...tools.map((module) => {
        const button = document.createElement("button");
        button.textContent = (module.completed ? "✓ " : "") + module.title;
        button.setAttribute("aria-current", String(module.id === active));
        button.addEventListener("click", () => {
          if (busy) return;
          active = module.id;
          walkthroughOpen = false;
          walkthroughStep = 0;
          render();
        });
        return button;
      }),
    );
    if (!tools.length) byId("modules").textContent = "No matching lessons.";
  }

  function renderWalkthrough() {
    const module = data.modules.find((item) => item.id === active);
    const steps = [module.explanation, module.example, module.next];
    byId("walkthrough").hidden = !walkthroughOpen;
    byId("watch-example").setAttribute("aria-expanded", String(walkthroughOpen));
    byId("watch-example").textContent = walkthroughOpen ? "Hide walkthrough" : "Watch walkthrough";
    byId("walkthrough-step").textContent = steps[walkthroughStep];
    byId("walk-count").textContent = "Step " + (walkthroughStep + 1) + " of " + steps.length;
    byId("walk-back").disabled = walkthroughStep === 0;
    byId("walk-next").disabled = walkthroughStep === steps.length - 1;
    byId("try-example").hidden = !module.writable || active === "actions";
  }

  function renderCases() {
    byId("case-panel").hidden = active !== "actions";
    byId("resolve-form").hidden = !data.canResolve || data.openIssues.length === 0;
    byId("resolution-note").value = "";
    const cases = data.openIssues;
    choices(
      "case-id",
      cases.map((record) => [record.id, record.title]),
      cases[0]?.id ?? "",
    );
    byId("open-cases").replaceChildren(
      ...cases.map((record) => {
        const row = document.createElement("article");
        row.className = "record";
        const title = document.createElement("strong");
        title.textContent = record.title;
        const note = document.createElement("p");
        note.textContent = record.note;
        row.append(title, note);
        return row;
      }),
    );
    if (!cases.length)
      byId("open-cases").textContent = "No unresolved exceptions at this premises.";
  }
  function change() {
    if (!data) return;
    const business = data.businesses.find((item) => item.id === byId("business").value);
    if (!business) return;
    const site = business.sites.includes(byId("site").value)
      ? byId("site").value
      : business.sites[0];
    void api({ action: "switch", business: business.id, site, role: byId("role").value });
  }
  byId("login-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const code = byId("code").value;
    byId("code").value = "";
    void api({ action: "login", code });
  });
  for (const id of ["business", "site", "role"]) byId(id).addEventListener("change", change);
  byId("signout").addEventListener("click", () => void api({ action: "logout" }));
  byId("reset").addEventListener("click", () => {
    if (window.confirm("Clear this practice session and restore its fictional starting data?"))
      void api({ action: "reset" });
  });
  byId("add-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void api({
      action: "add-business",
      name: byId("new-name").value,
      site: byId("new-site").value,
    });
  });
  byId("tool-search").addEventListener("input", renderTools);
  byId("watch-example").addEventListener("click", () => {
    if (!data || busy) return;
    walkthroughOpen = !walkthroughOpen;
    walkthroughStep = 0;
    renderWalkthrough();
  });
  byId("walk-back").addEventListener("click", () => {
    if (walkthroughStep > 0) walkthroughStep--;
    renderWalkthrough();
  });
  byId("walk-next").addEventListener("click", () => {
    if (walkthroughStep < 2) walkthroughStep++;
    renderWalkthrough();
  });
  byId("try-example").addEventListener("click", () => {
    if (!data || busy) return;
    const module = data.modules.find((item) => item.id === active);
    if (!module?.writable || active === "actions") return;
    byId("title").value = module.item;
    byId("note").value = module.example.slice(0, 250);
    if (active === "temperature") byId("temperature").value = "8";
    if (active === "goods-in" || active === "stock") {
      byId("batch").value = "TRAIN-BATCH-001";
      byId("quantity").value = "12";
    }
    byId("result").value = "recorded";
    byId("note").focus();
    message("Sample loaded. Review and save it to complete the practice exercise.");
  });
  byId("resolve-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void api({
      action: "resolve",
      id: byId("case-id").value,
      note: byId("resolution-note").value,
    });
  });
  byId("record-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void api({
      action: "record",
      module: active,
      title: byId("title").value,
      result: byId("result").value,
      note: byId("note").value,
      temperatureC: active === "temperature" ? byId("temperature").valueAsNumber : undefined,
      batch: byId("batch").value,
      quantity: byId("quantity").valueAsNumber,
    });
  });
  byId("export").addEventListener("click", () => {
    if (!data) return;
    const cell = (value) => {
      let text = String(value);
      if (/^[=+\-@\s]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const rows = [
      [
        "Training only",
        "Business",
        "Premises",
        "Module",
        "Record",
        "Outcome",
        "Note",
        "Role",
        "Date",
        "Source ID",
        "Batch",
        "Quantity",
        "Temperature C",
      ],
      ...data.records.map((record) => [
        "Fictional",
        record.business,
        record.site,
        record.module,
        record.title,
        record.result,
        record.note,
        record.actor,
        record.created,
        record.sourceId ?? "",
        record.batch ?? "",
        record.quantity ?? "",
        record.temperatureC ?? "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "haccora-practice-evidence.csv";
    link.click();
    URL.revokeObjectURL(url);
  });
  void api({ action: "load" });
})();
