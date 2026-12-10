(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const demoMode = ["/demo", "/demo/", "/training", "/training/"].includes(
    window.location.pathname,
  );
  if (demoMode) {
    byId("workspace-brand").textContent = "Interactive demo · UK";
    byId("entry-kind").textContent = "Private simulated demonstration";
    byId("entry-title").textContent = "Explore the Haccora workspace.";
    byId("open-workspace").textContent = "Open interactive demo";
    byId("request-access").href = "https://haccora.co.uk/contact?access=demo";
  }
  let data = null;
  let active = new URLSearchParams(window.location.search).get("lesson") ?? "";
  let busy = false;
  let walkthroughOpen = false;
  let walkthroughStep = 0;
  let selectedAsset = "";
  let activeAssetScope = "";
  let scanControls = null;
  let scanGeneration = 0;
  let scannerLoading = false;
  let decoderPromise;
  let reportAsset = null;
  let mediaUrl = "";
  let mediaMime = "";
  let preparingMedia = false;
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
    stopScanner();
    closeMedia();
    selectedAsset = "";
    activeAssetScope = "";
    byId("asset-workspace").hidden = true;
    byId("audit-panel").hidden = true;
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
        headers: {
          "Content-Type": "application/json",
          ...(payload.attachment ? { "X-Haccora-Training-Media": "1" } : {}),
        },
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
      if (value.media && data) displayMedia(value.media);
      if (value.label && data) {
        byId("asset-qr").src = value.label.qr;
        byId("asset-token").textContent = value.label.value;
        byId("asset-label-code").textContent =
          data.assets.find((item) => item.id === selectedAsset)?.code ?? "";
        byId("asset-label").hidden = false;
      }
      if (value.snapshot) {
        data = value.snapshot;
        if (payload.action === "asset-register" || payload.action === "asset-scan") {
          const newest = data.records.findLast(
            (item) =>
              item.assetId && (item.eventKind === "registered" || item.eventKind === "scan"),
          );
          if (newest) {
            selectedAsset = newest.assetId;
            byId("asset-label").hidden = true;
          }
        }
        render();
      }
      if (payload.action === "record") message("Practice record saved.");
      if (payload.action === "resolve") message("Linked corrective action resolved.");
      if (payload.action === "review-evidence") message("Evidence walkthrough reviewed.");
      if (payload.action === "assess-practice") message("Supervisor assessment saved.");
      if (payload.action === "add-business") message("Practice business created.");
      if (payload.action === "asset-register")
        message("Asset identity created. Generate its QR label.");
      if (payload.action === "asset-scan")
        message("Asset scan recorded. Review its history or add evidence.");
      if (payload.action === "asset-event") {
        byId("asset-photo").value = "";
        byId("asset-video").value = "";
        message("Asset evidence saved to the audit history.");
      }
      if (payload.action === "reset") {
        closeMedia();
        byId("asset-photo").value = "";
        byId("asset-video").value = "";
      }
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
    byId("shortcut-qr").hidden = !data.modules.some((module) => module.id === "equipment");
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
    byId("record-form").hidden = !writable || active === "equipment";
    byId("readonly").hidden = module.writable;
    byId("title").value = module.item;
    byId("note").value = "";
    byId("result").value = "recorded";
    byId("reading-field").hidden = active !== "temperature";
    byId("temperature").required = active === "temperature" && writable;
    byId("temperature").value = "";
    const linkedBatch = active === "traceability" || active === "recalls";
    const linkedRecipe = active === "allergens" || active === "labels";
    const linked = linkedBatch || linkedRecipe;
    const sources = linkedRecipe
      ? (data.recipeSources?.[active] ?? []).map((item) => [item.id, item.title])
      : (data.traceSources ?? [])
          .filter((item) => (active === "recalls" ? item.traceId && !item.recalled : !item.traceId))
          .map((item) => [
            item.id,
            item.title + " · " + item.batch + " · " + item.quantity + " units",
          ]);
    byId("trace-fields").hidden = !linked;
    byId("trace-source").required = linked && writable;
    byId("title-field").hidden = linked;
    byId("title").required = !linked && writable;
    byId("outcome-field").hidden = linkedBatch;
    choices("trace-source", [["", "Choose source evidence"], ...sources], "");
    byId("trace-hint").textContent = linkedRecipe
      ? sources.length
        ? "Linked to the current recipe version. Flag any uncertainty for corrective action."
        : "No eligible current version. Review the recipe and resolve discrepancies first."
      : sources.length
        ? "The server links this exercise to the original batch and received quantity."
        : active === "recalls"
          ? "Trace an accepted delivery first. Already recalled batches cannot be recalled again."
          : "Save an accepted Goods in delivery first. Already traced batches are not repeated.";
    const batchModule = active === "goods-in" || active === "stock";
    byId("batch-fields").hidden = !batchModule;
    byId("batch").required = batchModule && writable;
    byId("quantity").required = batchModule && writable;
    byId("batch").value = "";
    byId("quantity").value = "";
    renderWalkthrough();
    renderCases();
    renderAssessments();
    renderAssetWorkspace();
    if (!byId("audit-panel").hidden) renderAudit(reportAsset);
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
          if (record.assessmentOutcome)
            details.push("Practice assessment: " + record.assessmentOutcome, record.learnerRole);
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
          if (module.id === "equipment") openAssetWorkspace();
          else {
            stopScanner();
            byId("asset-workspace").hidden = true;
          }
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
    byId("try-example").hidden = !module.writable || active === "actions" || active === "equipment";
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
  function renderAssessments() {
    const visible = active === "training" && data.canAssessPractice;
    const candidates = data.assessmentCandidates ?? [];
    byId("assessment-panel").hidden = !visible;
    byId("assessment-form").hidden = !visible || candidates.length === 0;
    byId("assessment-empty").textContent = candidates.length
      ? "Select submitted evidence and record the supervisor's decision."
      : "No unassessed exercises here. Switch to staff or chef and complete a practice record.";
    choices(
      "assessment-source",
      candidates.map((record) => [record.id, record.title + " · " + roleName(record.actor)]),
      candidates[0]?.id ?? "",
    );
    byId("assessment-note").value = "";
    byId("assessment-outcome").value = "demonstrated";
  }
  function assetScope() {
    return [data?.business, data?.site, data?.role].join("|");
  }
  function formatTime(value) {
    return value
      ? new Date(value).toLocaleString("en-GB", { timeZone: "Europe/London" })
      : "Not supplied";
  }
  function geoText(geo) {
    if (geo?.status === "provided")
      return (
        "Device GPS " +
        geo.latitude.toFixed(4) +
        ", " +
        geo.longitude.toFixed(4) +
        " (reported ±" +
        geo.accuracy +
        " m)"
      );
    return geo?.status === "unavailable" ? "GPS unavailable / declined" : "GPS not requested";
  }
  function recordCard(record) {
    const item = document.createElement("article");
    item.className = "record";
    const title = document.createElement("strong");
    title.textContent = record.title + " · " + record.result;
    const note = document.createElement("p");
    note.textContent = record.note;
    const time = document.createElement("small");
    time.textContent = "Server: " + formatTime(record.created) + " · " + roleName(record.actor);
    item.append(title, note, time);
    if (record.eventKind) {
      const details = document.createElement("p");
      details.textContent = [
        "Event: " + record.eventKind,
        record.scanSource ? "Reported scan: " + record.scanSource : "",
        "Device time: " + formatTime(record.deviceAt),
        geoText(record.geo),
        record.scanId ? "Linked scan: " + record.scanId : "",
      ]
        .filter(Boolean)
        .join(" · ");
      item.append(details);
    }
    if (record.attachment) {
      const metadata = document.createElement("p");
      metadata.textContent =
        "Attachment: " +
        record.attachment.mime +
        " · " +
        record.attachment.bytes +
        " bytes · SHA-256 " +
        record.attachment.sha256;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = record.attachment.mime.startsWith("image/")
        ? "View saved photo"
        : "Play saved video";
      button.addEventListener(
        "click",
        () => void api({ action: "media-get", mediaId: record.attachment.id }),
      );
      item.append(metadata, button);
    }
    if (record.assessmentOutcome) {
      const assessment = document.createElement("p");
      assessment.textContent =
        "Practice assessment: " + record.assessmentOutcome + " · Learner: " + record.learnerRole;
      item.append(assessment);
    }
    if (record.batch || record.sourceId) {
      const details = document.createElement("p");
      details.textContent = [
        record.batch ? "Batch " + record.batch : "",
        record.quantity !== undefined ? record.quantity + " units" : "",
        record.sourceId ? "Linked source: " + record.sourceId : "",
      ]
        .filter(Boolean)
        .join(" · ");
      item.append(details);
    }
    const identity = document.createElement("small");
    identity.textContent = "Record ID: " + record.id;
    item.append(identity);
    return item;
  }
  function renderAssetWorkspace() {
    if (!data) return;
    const scope = assetScope();
    if (scope !== activeAssetScope) {
      if (activeAssetScope) selectedAsset = "";
      activeAssetScope = scope;
      stopScanner();
      closeMedia();
      byId("asset-photo").value = "";
      byId("asset-video").value = "";
      byId("asset-label").hidden = true;
      byId("asset-gps").checked = false;
      byId("asset-name").value = "";
      byId("asset-category").value = "";
      byId("asset-area").value = "";
      byId("asset-code").value = "";
    }
    const allowed = data.modules.some((module) => module.id === "equipment");
    byId("open-assets").hidden = !allowed;
    if (!allowed) {
      byId("asset-workspace").hidden = true;
      return;
    }
    const assets = data.assets ?? [];
    byId("asset-register-form").hidden = !data.canManageAssets;
    if (!assets.some((asset) => asset.id === selectedAsset)) selectedAsset = assets[0]?.id ?? "";
    byId("asset-list").replaceChildren(
      ...assets.map((asset) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent =
          asset.name + " · " + asset.code + (asset.status === "retired" ? " · Retired" : "");
        button.setAttribute("aria-current", String(asset.id === selectedAsset));
        button.addEventListener("click", () => {
          if (busy) return;
          selectedAsset = asset.id;
          closeMedia();
          byId("asset-photo").value = "";
          byId("asset-video").value = "";
          byId("asset-label").hidden = true;
          renderAssetWorkspace();
        });
        return button;
      }),
    );
    const asset = assets.find((item) => item.id === selectedAsset);
    const writable = data.modules.find((module) => module.id === "equipment")?.writable;
    byId("selected-asset-title").textContent = asset?.name ?? "Create or select an asset";
    byId("selected-asset-meta").textContent = asset
      ? asset.code + " · " + asset.category + " · " + asset.area + " · " + asset.status
      : "No assets at this premises.";
    byId("generate-label").hidden = !asset;
    byId("asset-event-form").hidden = !asset || !writable || asset.status !== "active";
    byId("asset-event-kind").options[4].disabled = !data.canManageAssets;
    if (!data.canManageAssets && byId("asset-event-kind").value === "retired")
      byId("asset-event-kind").value = "check";
    byId("asset-report").disabled = !asset;
    const history = data.records
      .filter((item) => item.assetId === selectedAsset)
      .slice()
      .reverse();
    byId("asset-history").replaceChildren(...history.map(recordCard));
    if (!history.length)
      byId("asset-history").textContent = "No practice history for this asset yet.";
    byId("asset-note").value = "";
    if (!asset || byId("asset-label-code").textContent !== asset.code)
      byId("asset-label").hidden = true;
  }
  function openAssetWorkspace() {
    if (!data?.modules.some((module) => module.id === "equipment")) return;
    byId("asset-workspace").hidden = false;
    byId("audit-panel").hidden = true;
    renderAssetWorkspace();
    byId("asset-workspace").scrollIntoView({ block: "start", behavior: "smooth" });
  }
  async function locationStamp() {
    if (!byId("asset-gps").checked) return { status: "not-requested" };
    if (!navigator.geolocation) return { status: "unavailable" };
    return new Promise((resolve) =>
      navigator.geolocation.getCurrentPosition(
        (position) =>
          resolve({
            status: "provided",
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          }),
        () => resolve({ status: "unavailable" }),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 },
      ),
    );
  }
  async function logScan(code, scanSource) {
    if (busy || !data || !data.modules.some((module) => module.id === "equipment")) return;
    const scope = assetScope();
    const revision = data.revision;
    const deviceAt = new Date().toISOString();
    stopScanner();
    const geo = await locationStamp();
    if (!data || assetScope() !== scope || data.revision !== revision || busy) return;
    await api({ action: "asset-scan", code, scanSource, deviceAt, geo });
  }
  function decoder() {
    if (window.ZXingBrowser?.BrowserQRCodeReader) return Promise.resolve(window.ZXingBrowser);
    if (!decoderPromise) {
      decoderPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/training-qr-decoder.js";
        script.onload = () =>
          window.ZXingBrowser?.BrowserQRCodeReader
            ? resolve(window.ZXingBrowser)
            : reject(Error("QR decoder unavailable"));
        script.onerror = () => reject(Error("QR decoder unavailable"));
        document.head.append(script);
      }).catch((error) => {
        decoderPromise = undefined;
        throw error;
      });
    }
    return decoderPromise;
  }
  function stopScanner() {
    scanGeneration++;
    scanControls?.stop();
    scanControls = null;
    const video = byId("scan-video");
    if (video.srcObject) {
      for (const track of video.srcObject.getTracks()) track.stop();
      video.srcObject = null;
    }
    video.hidden = true;
    byId("camera-stop").hidden = true;
  }
  async function startScanner() {
    if (scannerLoading || busy || !data) return;
    stopScanner();
    const generation = scanGeneration;
    scannerLoading = true;
    byId("scan-video").hidden = false;
    byId("camera-stop").hidden = false;
    try {
      const library = await decoder();
      if (generation !== scanGeneration) return;
      const reader = new library.BrowserQRCodeReader();
      const controls = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" } } },
        byId("scan-video"),
        (result, _error, controls) => {
          if (result && generation === scanGeneration) {
            controls.stop();
            void logScan(result.getText(), "camera");
          }
        },
      );
      if (generation !== scanGeneration) controls.stop();
      else scanControls = controls;
    } catch {
      if (generation === scanGeneration) {
        stopScanner();
        message("Camera unavailable. Allow permission, scan an image, or enter the printed code.");
      }
    } finally {
      scannerLoading = false;
    }
  }
  function closeMedia() {
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaUrl = "";
    mediaMime = "";
    byId("media-player").replaceChildren();
    byId("media-preview").hidden = true;
  }
  function displayMedia(media) {
    const record = data.records.find(
      (item) => item.id === media.recordId && item.attachment?.id === media.id,
    );
    if (
      !record ||
      !["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"].includes(media.mime)
    )
      return;
    closeMedia();
    const bytes = Uint8Array.from(atob(media.base64), (char) => char.charCodeAt(0));
    mediaUrl = URL.createObjectURL(new Blob([bytes], { type: media.mime }));
    mediaMime = media.mime;
    const player = document.createElement(media.mime.startsWith("image/") ? "img" : "video");
    player.src = mediaUrl;
    if (player.tagName === "VIDEO") {
      player.controls = true;
      player.playsInline = true;
    } else player.alt = "Fictional asset evidence";
    byId("media-player").append(player);
    byId("media-stamp").textContent =
      record.title +
      " · " +
      record.note +
      " · Server recorded " +
      formatTime(record.created) +
      " · Device time " +
      formatTime(record.deviceAt) +
      " · " +
      geoText(record.geo) +
      " · SHA-256 " +
      record.attachment.sha256;
    byId("media-preview").hidden = false;
    byId("media-preview").scrollIntoView({ block: "start" });
  }
  async function prepareAttachment() {
    const photo = byId("asset-photo").files?.[0];
    const video = byId("asset-video").files?.[0];
    if (photo && video) throw Error("Choose one photo or video for this evidence event.");
    if (!photo && !video) return undefined;
    let file = photo || video;
    if (photo) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type) || photo.size > 20000000)
        throw Error("Choose a JPEG, PNG or WebP photo below 20 MB.");
      const bitmap = await createImageBitmap(photo);
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw Error("Photo could not be prepared.");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        file = await new Promise((resolve, reject) =>
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(Error("Photo could not be prepared."))),
            "image/jpeg",
            0.75,
          ),
        );
      } finally {
        bitmap.close();
      }
      if (file.size > 1024 * 1024) throw Error("Prepared photo exceeds 1 MB. Try a smaller photo.");
    } else if (!["video/mp4", "video/webm"].includes(file.type) || file.size > 3 * 1024 * 1024) {
      throw Error("Choose a short MP4 or WebM video up to 3 MB.");
    }
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(Error("Attachment could not be read."));
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(file);
    });
    return { mime: file.type, base64 };
  }
  function renderAudit(assetId = null) {
    if (!data) return;
    const records = data.records.filter((item) => !assetId || item.assetId === assetId);
    reportAsset = assetId;
    byId("audit-scope").textContent =
      data.businesses.find((item) => item.id === data.business).name +
      " · " +
      data.site +
      " · " +
      roleName(data.role) +
      " · " +
      records.length +
      " records" +
      (assetId ? " · Selected asset" : "");
    byId("audit-rows").replaceChildren(...records.slice().reverse().map(recordCard));
    if (!records.length) byId("audit-rows").textContent = "No evidence in this report.";
  }
  function printMode(mode) {
    document.body.classList.add(mode);
    window.print();
    document.body.classList.remove(mode);
  }
  function csvDownload(records, filename) {
    const cell = (value) => {
      let text = String(value ?? "");
      if (/^[=+\-@\s]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const columns = [
      "Record ID",
      "Business",
      "Premises",
      "Module",
      "Asset ID",
      "Event",
      "Title",
      "Outcome",
      "Notes",
      "Role",
      "Server UTC",
      "Device UTC",
      "GPS status",
      "Latitude",
      "Longitude",
      "Reported accuracy m",
      "Scan source",
      "Linked scan",
      "Source ID",
      "Assessment outcome",
      "Learner role",
      "Batch",
      "Quantity",
      "Attachment ID",
      "Attachment MIME",
      "Attachment bytes",
      "Attachment SHA-256",
    ];
    const rows = records.map((item) => [
      item.id,
      item.business,
      item.site,
      item.module,
      item.assetId,
      item.eventKind,
      item.title,
      item.result,
      item.note,
      item.actor,
      item.created,
      item.deviceAt,
      item.geo?.status,
      item.geo?.latitude,
      item.geo?.longitude,
      item.geo?.accuracy,
      item.scanSource,
      item.scanId,
      item.sourceId,
      item.assessmentOutcome,
      item.learnerRole,
      item.batch,
      item.quantity,
      item.attachment?.id,
      item.attachment?.mime,
      item.attachment?.bytes,
      item.attachment?.sha256,
    ]);
    const url = URL.createObjectURL(
      new Blob([[columns, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")], {
        type: "text/csv",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function change() {
    if (!data) return;
    stopScanner();
    byId("audit-panel").hidden = true;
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
    if (["traceability", "recalls", "allergens", "labels"].includes(active)) {
      const first = byId("trace-source").options[1];
      if (first) byId("trace-source").value = first.value;
    }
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
  byId("assessment-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void api({
      action: "assess-practice",
      id: byId("assessment-source").value,
      outcome: byId("assessment-outcome").value,
      note: byId("assessment-note").value,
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
      sourceId: byId("trace-source").value,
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
  function returnToPractice(target) {
    if (!data || busy) return;
    stopScanner();
    closeMedia();
    byId("asset-workspace").hidden = true;
    byId("audit-panel").hidden = true;
    const section = byId(target);
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: "start" });
  }
  byId("shortcut-overview").addEventListener("click", () => returnToPractice("training-overview"));
  byId("shortcut-lessons").addEventListener("click", () => returnToPractice("training-lessons"));
  byId("shortcut-qr").addEventListener("click", () => {
    if (!data || busy) return;
    closeMedia();
    openAssetWorkspace();
  });
  byId("shortcut-report").addEventListener("click", () => {
    if (!data || busy) return;
    stopScanner();
    closeMedia();
    byId("asset-workspace").hidden = true;
    byId("open-audit").click();
  });
  byId("open-assets").addEventListener("click", openAssetWorkspace);
  byId("show-assets").addEventListener("click", () => {
    stopScanner();
    byId("asset-workspace").hidden = true;
  });
  byId("open-audit").addEventListener("click", () => {
    byId("audit-panel").hidden = false;
    renderAudit();
    byId("audit-panel").scrollIntoView({ block: "start" });
  });
  byId("close-audit").addEventListener("click", () => {
    byId("audit-panel").hidden = true;
  });
  byId("asset-register-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void api({
      action: "asset-register",
      name: byId("asset-name").value,
      category: byId("asset-category").value,
      area: byId("asset-area").value,
      deviceAt: new Date().toISOString(),
    });
  });
  byId("asset-scan-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void logScan(byId("asset-code").value, "manual");
  });
  byId("camera-start").addEventListener("click", () => void startScanner());
  byId("camera-stop").addEventListener("click", stopScanner);
  window.addEventListener("pagehide", stopScanner);
  async function decodeQrImage(reader, url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height || width * height > 24000000) {
      throw new Error("Unsupported QR image dimensions");
    }
    // Normalise the uploaded image locally. A white quiet zone and integer upscaling
    // preserve small QR modules when a label was captured on a high-DPI phone.
    const baseScale = Math.min(1, 2400 / Math.max(width, height));
    const scales = [
      baseScale,
      Math.min(2, Math.max(1, 640 / Math.min(width, height)), 2400 / Math.max(width, height)),
    ];
    for (const scale of new Set(scales)) {
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const padding = Math.max(16, Math.round(Math.min(w, h) / 12));
      const canvas = document.createElement("canvas");
      canvas.width = w + 2 * padding;
      canvas.height = h + 2 * padding;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("QR image processing unavailable");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(image, padding, padding, w, h);
      try {
        return reader.decodeFromCanvas(canvas);
      } catch {
        // Try the alternate scale before asking the user for a clearer label.
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    throw new Error("QR image could not be decoded");
  }
  byId("qr-image").addEventListener("change", async () => {
    const file = byId("qr-image").files?.[0];
    byId("qr-image").value = "";
    if (!file) return;
    if (file.size > 5000000 || busy || !data) return message("Choose a QR image under 5 MB.");
    stopScanner();
    const generation = scanGeneration;
    const scope = assetScope();
    const revision = data.revision;
    const current = () =>
      generation === scanGeneration && data && assetScope() === scope && data.revision === revision;
    const url = URL.createObjectURL(file);
    message("Reading QR image locally…");
    try {
      const library = await decoder();
      if (!current()) return;
      const reader = new library.BrowserQRCodeReader();
      const result = await decodeQrImage(reader, url);
      if (current()) await logScan(result.getText(), "image");
    } catch {
      if (current())
        message("QR image could not be decoded. Try a clearer label or enter its code.");
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  byId("generate-label").addEventListener("click", () => {
    if (selectedAsset) void api({ action: "asset-label", assetId: selectedAsset });
  });
  byId("print-label").addEventListener("click", () => printMode("print-label"));
  byId("download-label").addEventListener("click", () => {
    const src = byId("asset-qr").src;
    if (!src.startsWith("data:image/svg+xml")) return;
    const link = document.createElement("a");
    link.href = src;
    link.download = "haccora-training-qr.svg";
    link.click();
  });
  byId("asset-event-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selectedAsset || !data || busy || preparingMedia) return;
    const scope = assetScope();
    const revision = data.revision;
    const assetId = selectedAsset;
    const scan = data.records.findLast(
      (record) =>
        record.assetId === selectedAsset &&
        record.eventKind === "scan" &&
        record.actor === data.role,
    );
    const payload = {
      action: "asset-event",
      assetId,
      eventKind: byId("asset-event-kind").value,
      result: byId("asset-outcome").value,
      note: byId("asset-note").value,
      deviceAt: new Date().toISOString(),
      scanId: scan?.id,
    };
    if (
      payload.eventKind === "retired" &&
      !window.confirm("Retire this fictional asset? History is retained.")
    )
      return;
    preparingMedia = true;
    try {
      const attachment = await prepareAttachment();
      if (attachment && payload.eventKind === "retired")
        throw Error("Save photo or video evidence before retiring the asset.");
      const geo = await locationStamp();
      if (
        data &&
        scope === assetScope() &&
        selectedAsset === assetId &&
        data.revision === revision &&
        !busy
      ) {
        await api({ ...payload, geo, ...(attachment ? { attachment } : {}) });
      } else {
        message("Workspace changed. Review your asset before saving.");
      }
    } catch (error) {
      message(error instanceof Error ? error.message : "Attachment could not be prepared.");
    } finally {
      preparingMedia = false;
    }
  });
  byId("close-media").addEventListener("click", closeMedia);
  byId("download-media").addEventListener("click", () => {
    if (!mediaUrl) return;
    const extension = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "video/mp4": "mp4",
      "video/webm": "webm",
    }[mediaMime];
    if (!extension) return;
    const link = document.createElement("a");
    link.href = mediaUrl;
    link.download = "haccora-training-evidence." + extension;
    link.click();
  });
  window.addEventListener("pagehide", closeMedia);
  byId("asset-report").addEventListener("click", () => {
    if (!selectedAsset) return;
    byId("audit-panel").hidden = false;
    renderAudit(selectedAsset);
    printMode("print-report");
  });
  byId("print-audit").addEventListener("click", () => printMode("print-report"));
  byId("audit-csv").addEventListener("click", () => {
    if (data)
      csvDownload(
        data.records.filter((item) => !reportAsset || item.assetId === reportAsset),
        "haccora-practice-audit.csv",
      );
  });
  void api({ action: "load" });
})();
