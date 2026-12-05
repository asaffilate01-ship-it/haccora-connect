(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  let data = null;
  let active = "";
  let busy = false;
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
      if (payload.action === "add-business") message("Practice business created.");
    } catch (error) {
      if (payload.action === "switch" && data) render();
      message(error instanceof Error ? error.message : "Unable to connect. Please retry.");
    } finally {
      busy = false;
      buttons.forEach((node) => {
        node.disabled = false;
      });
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
    byId("issues").textContent = String(
      data.records.filter((item) => item.result === "review").length,
    );
    byId("tools").textContent = String(data.modules.length);
    if (!data.modules.some((item) => item.id === active)) active = data.modules[0].id;
    byId("modules").replaceChildren(
      ...data.modules.map((module) => {
        const button = document.createElement("button");
        button.textContent = module.title;
        button.setAttribute("aria-current", String(module.id === active));
        button.addEventListener("click", () => {
          if (busy) return;
          active = module.id;
          render();
        });
        return button;
      }),
    );
    const module = data.modules.find((item) => item.id === active);
    byId("module-title").textContent = module.title;
    byId("exercise").textContent =
      module.action +
      ". Use fictional evidence and mark exceptions for review. This does not certify legal compliance.";
    byId("record-form").hidden = !module.writable;
    byId("readonly").hidden = module.writable;
    byId("title").value = module.item;
    byId("note").value = "";
    byId("result").value = "recorded";
    byId("result").options[2].disabled = active !== "actions";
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
          return container;
        }),
    );
    if (!byId("records").children.length)
      byId("records").textContent = "No practice records for this tool yet.";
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
  byId("record-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void api({
      action: "record",
      module: active,
      title: byId("title").value,
      result: byId("result").value,
      note: byId("note").value,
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
      ["Training only", "Module", "Record", "Outcome", "Note", "Role", "Date"],
      ...data.records.map((record) => [
        "Fictional",
        record.module,
        record.title,
        record.result,
        record.note,
        record.actor,
        record.created,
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
