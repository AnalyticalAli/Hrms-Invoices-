(() => {
  "use strict";
  const groups = {
    overview: {
      overview: "Needs attention",
      reports: "Reports",
      activityV2: "Activity",
    },
    batch: {
      batch: "Create invoices",
      timesheets: "Timesheets",
      vendordocs: "Vendor invoices",
      verify: "Verification",
      invoices: "Invoices & sending",
    },
    receipts: {
      receipts: "Client payments",
      vendor: "Vendor payments",
      plans: "Payment schedule",
    },
    clients: {
      clients: "Clients",
      suppliers: "Vendors",
      consultants: "Consultants",
      placements: "Placements",
      agreements: "Agreements",
    },
    templates: {
      templates: "Invoice templates",
      calendars: "Billing calendars",
      emails: "Email reminders",
    },
  };
  const practice = new URLSearchParams(location.search).get("practice");
  const buttons = (l, act, a = "", primary = false) =>
    btn(l, { act, a, cls: "btn-sm " + (primary ? "btn-primary" : "") });
  const row = (name, detail, status, actions) =>
    `<div class="v2row"><div><b>${esc(name)}</b><p>${esc(detail)}</p></div><span>${esc(status)}</span><div class="row wrap">${actions}</div></div>`;
  const view = (title, sub, content, action = "") =>
    `<div class="page">${pageHead(title, sub, action)}<section class="card">${content || emptyState("Nothing pending", "New items will appear here.")}</section></div>`;
  const suppliers = () => S.data.vendors.filter((v) => !v.direct);
  const record = (v) =>
    v.paper || {
      legal: v.name,
      ar: v.invoiceEmail || v.email,
      contact: v.contact || "",
      tax: "",
      bank: "",
    };
  const missing = (v) => {
    let f = record(v);
    return [
      "legal",
      "ar",
      "contact",
      "tax",
      "bank",
      "insurance",
      "expires",
      "w9",
      "remit",
    ]
      .filter((k) => !f[k])
      .concat(f.expires && f.expires < TODAY ? ["renew insurance"] : []);
  };
  const parties = () => [...S.data.clients, ...suppliers()];
  const party = (id) => parties().find((v) => v.id === id);
  const agreements = () =>
    parties().flatMap((v) => [
      ...(!parents(v.id).length ||
      v.directSupplier ||
      v.msa ||
      S.data.consultants.some((c) => c.vendor === v.id)
        ? [v]
        : []),
      ...parents(v.id).map((a) => ({
        ...v,
        name: a.name + " → " + v.name,
        msa: v.linkMSAs?.[a.id],
        parent: a.id,
      })),
    ]);
  const dueReviews = () =>
    agreements().filter(
      (v) => v.msa?.review && v.msa.review <= addDays(TODAY, 30),
    );
  const audit = (text) => {
    (S.data.financeHistory ??= []).unshift(text);
    saveSession();
    render();
    toast(text);
  };
  const examples = [
    [
      "Complete vendor paperwork",
      "Add a sample W-9, insurance and bank instructions. Save the vendor profile.",
      "suppliers",
    ],
    [
      "Set an annual MSA reminder",
      "Load a signed agreement, enable the review and check the date.",
      "agreements",
    ],
    [
      "Choose a client and period",
      "Select consultants and continue to the upload step.",
      "batch",
    ],
    [
      "Upload timesheets",
      "Use the sample files and retry a low-quality scan if prompted.",
      "batch",
    ],
    [
      "Match a vendor invoice",
      "Compare 168 vendor hours with 160 approved hours. Return it or load a corrected invoice.",
      "batch",
    ],
    [
      "Bill a direct employee",
      "Review the employee timesheet. Vendor paperwork is skipped.",
      "batch",
    ],
    [
      "Verify an invoice",
      "Review a flagged invoice and correct it before approval.",
      "verify",
    ],
    [
      "Send an invoice",
      "Open a verified invoice, check the recipient and preview the email.",
      "invoices?quick=ready",
    ],
    [
      "Record a partial receipt",
      "Enter less than the remaining balance, then check the amount still due.",
      "receipts",
    ],
    [
      "Schedule a payout",
      "Choose a future date and confirm the approved amount.",
      "plans",
    ],
    [
      "Remind a client",
      "Check the dates and recipients before saving a reminder schedule.",
      "receipts",
    ],
    [
      "Review vendor documents",
      "Open a supplier and check the received invoices.",
      "vendordocs",
    ],
    ["Configure email rules", "Review the timing and email wording.", "emails"],
    ["Explore reports", "Compare overdue and upcoming payments.", "reports"],
    [
      "Review a placement",
      "Check the work client, payer, vendor chain and purchase order.",
      "agreements",
    ],
    [
      "Explore sub-vendors",
      "Expand Horizon and Xpand IT. Both link to Tech Soft. Open Manage links to add another company.",
      "suppliers",
    ],
  ];
  window.financeGroup = (r) => Object.keys(groups).find((g) => groups[g][r]);
  for (const [g, tabs] of Object.entries(groups))
    for (const [key, label] of Object.entries(tabs))
      META[key] = [
        {
          overview: "Overview",
          batch: "Billing",
          receipts: "Payments",
          clients: "Directory",
          templates: "Settings",
        }[g],
        label,
      ];
  window.financeTabs = () => {
    const r = ROUTE.path,
      g = window.financeGroup(r);
    if (!g) return;
    const root =
      document.querySelector("#view .page") || document.querySelector("#view");
    root.classList.add("finance-view");
    const intro = practice && examples[+practice - 1];
    root.insertAdjacentHTML(
      "afterbegin",
      `<div class="v2nav"><nav aria-label="Invoicing tabs">${Object.entries(
        groups[g],
      )
        .map(
          ([k, l]) =>
            `<a href="#/${k}" ${r === k ? 'aria-current="page"' : ""}>${l}</a>`,
        )
        .join(
          "",
        )}</nav>${buttons("Try a sample", "v2Samples")}</div>${intro ? `<div class="v2tip"><div><b>Practice · ${intro[0]}</b><p>${intro[1]}</p></div>${buttons("Restart", "v2Restart")}<a href="./#/overview">Exit sample</a></div>` : ""}`,
    );
    if (r === "overview" && dueReviews().length)
      root
        .querySelector(".page-head")
        ?.insertAdjacentHTML(
          "afterend",
          `<a class="v2tip" href="#/agreements">${dueReviews().length} agreement reviews due within 30 days →</a>`,
        );
    if (r === "batch" && S.ui.batch.step === 4 && !S.ui.batch.created) {
      root.querySelector(".wiz")?.insertAdjacentHTML(
        "afterend",
        `<div class="card-body">${selPls()
          .map((p) => {
            const v = vendorOf(p),
              h = draftFor(p).hours;
            return v && !v.direct
              ? row(
                  consOf(p).name,
                  v.name + " · " + h + " approved hours",
                  matchOK(p, h) ? "Matched" : "Check vendor invoice",
                  buttons("Check invoice", "v2Match", p.id),
                )
              : row(
                  consOf(p).name,
                  "Direct employee",
                  "No vendor invoice needed",
                  "",
                );
          })
          .join("")}</div>`,
      );
    }
  };
  const popup = document.createElement("dialog");
  popup.className = "v2dialog";
  document.body.append(popup);
  function show(title, html, submit, label = "Save") {
    popup.innerHTML = `<form><div class="v2head"><h2>${esc(title)}</h2><button class="btn btn-sm" type="button" data-close aria-label="Close">×</button></div><div class="v2body">${html}<p role="alert"></p></div>${submit ? `<div class="v2head"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-primary">${label}</button></div>` : ""}</form>`;
    popup
      .querySelectorAll("[data-close]")
      .forEach((el) => (el.onclick = () => popup.close()));
    popup.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      if (!submit) return;
      let f = Object.fromEntries(new FormData(e.target));
      for (let k of Object.keys(f))
        if (typeof f[k] === "string") f[k] = f[k].trim();
      let err = submit(f);
      if (err) popup.querySelector("[role=alert]").textContent = err;
      else popup.close();
    };
    popup.showModal();
  }
  const input = (k, l, value = "", type = "text", options = "required") =>
    `<label>${esc(l)}<input name="${k}" type="${type}" value="${esc(value)}" ${options}></label>`;
  const sampleButton =
    '<button type="button" class="btn" id="v2fill">Use sample details</button>';
  function fill(values) {
    for (let [k, v] of Object.entries(values)) {
      let el = popup.querySelector(`[name="${k}"]`);
      if (el) {
        el.value = v;
        el.dispatchEvent(new Event("input"));
      }
    }
  }
  const blobs = new Map();
  const attachment = (key, label, file) =>
    `<label>${label}<small>${esc(file || "PDF, JPG or PNG · up to 10 MB")} ${blobs.has(file) ? `<a target="_blank" href="${blobs.get(file)}">Preview</a>` : ""}</small><input type="file" name="${key}" accept=".pdf,.png,.jpg,.jpeg"></label>`;
  function upload(f, keys, old) {
    for (let k of keys) {
      let a = f[k];
      if (!a?.name) {
        f[k] = old[k] || "";
        continue;
      }
      if (
        !a.size ||
        a.size > 10485760 ||
        !["application/pdf", "image/jpeg", "image/png"].includes(a.type)
      )
        return "Choose a nonempty PDF, JPG or PNG up to 10 MB.";
      f[k] = uid("F") + " · " + a.name;
      blobs.set(f[k], URL.createObjectURL(a));
    }
  }
  ACT.v2Samples = () =>
    show(
      "Try a sample",
      `<p>Practice with a fresh copy of the demo data. Your main workspace stays separate. All emails and payments are simulated.</p>${examples.map(([l, h, r], i) => `<a class="v2example" href="?practice=${i + 1}#/${r}"><b>${i + 1}. ${l} →</b><p>${h}</p></a>`).join("")}`,
    );
  ACT.v2Restart = () => {
    sessionStorage.removeItem(STORE_KEY);
    location.replace(
      "?practice=" +
        practice +
        "&restart=" +
        Date.now() +
        "#/" +
        examples[+practice - 1][2],
    );
  };
  const children = (id) =>
    (ve(id)?.children || []).filter((k) => ve(k) && !ve(k).direct);
  const parents = (id) =>
    suppliers().filter((v) => children(v.id).includes(id));
  function reaches(id, target, seen = new Set()) {
    if (id === target) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return children(id).some((k) => reaches(k, target, seen));
  }
  const used = (a, b) =>
    S.data.placements.some((p) =>
      p.vendorPath?.some((id, i) => id === a && p.vendorPath[i + 1] === b),
    );
  const expanded = new Set();
  const pathNames = (ids) => ids.map((id) => ve(id)?.name).join(" → ");
  function tree(v, path = []) {
    const id = v.id,
      key = [...path, id].join("/"),
      kids = children(id),
      up = path.at(-1),
      open = expanded.has(key);
    const needs = missing(v).filter(
      (k) => !up || !["bank", "remit"].includes(k),
    );
    if (!(up ? v.linkMSAs?.[up] : v.msa)?.file) needs.push("signed MSA");
    let level = path.length;
    return (
      `<div class="vt-row" style="--depth:${Math.min(level, 5)}">
 <div class="vt-identity">${kids.length ? `<button type="button" aria-label="${open ? "Collapse" : "Expand"} ${esc(v.name)}" aria-expanded="${open}" data-act="vtToggle" data-a="${key}">${ic(open ? "chevD" : "chevR", 16)}</button>` : '<span class="vt-space"></span>'}
 <div><button class="vt-name" data-act="openVendor" data-a="${id}">${esc(v.name)}</button>
 <p>${up ? "Under " + esc(ve(up).name) : "Direct vendor"} · ${kids.length} sub-vendor${kids.length === 1 ? "" : "s"}</p></div></div>
 <div class="vt-status" title="${esc(needs.join(", "))}">${badge(needs.length ? needs.length + " items missing" : "Complete", needs.length ? "warning" : "success")}<p>${esc(record(v).ar)}</p></div>
 <div class="row wrap">${buttons("Documents", "v2Vendor", id)}${buttons("MSA", "vtAgreement", (up || "") + "/" + id)}${buttons("Manage links", "vtManage", id)}</div></div>` +
      (open
        ? kids
            .filter((k) => !path.includes(k))
            .map((k) => tree(ve(k), [...path, id]))
            .join("")
        : "")
    );
  }
  ACT.vtToggle = (key) => {
    if (expanded.has(key)) expanded.delete(key);
    else expanded.add(key);
    render();
  };
  ACT.vtAgreement = (key) => {
    let [parent, id] = key.split("/");
    ACT.v2Msa(id, parent);
  };
  ACT.vtManage = (id) => {
    ACT.v2Vendor(id);
    popup.querySelector("#vt-edit").scrollIntoView({ block: "center" });
  };
  VIEWS.suppliers = () =>
    view(
      "Vendors",
      "Expand a vendor to see its sub-vendors. Select a name to open its profile.",
      suppliers()
        .filter(
          (v) =>
            !parents(v.id).length ||
            S.data.consultants.some((c) => c.vendor === v.id) ||
            v.directSupplier,
        )
        .map((v) => tree(v))
        .join(""),
      buttons("Add vendor", "v2Vendor", "new", true),
    );
  window.vendorSection = (
    v,
  ) => `<section class="pm-card vm-card">${vmCardHead("users", "Sub-vendors", "", buttons("Manage links", "vtManage", v.id, true))}
${
  parents(v.id).length
    ? `<p class="small">Parent vendors · ${parents(v.id)
        .map((a) => esc(a.name))
        .join(", ")}</p>`
    : ""
}
${
  children(v.id)
    .map((k) =>
      row(
        ve(k).name,
        record(ve(k)).ar,
        ve(k).linkMSAs?.[v.id] ? "MSA on file" : "MSA missing",
        buttons("Profile", "openVendor", k) +
          buttons("MSA", "vtAgreement", v.id + "/" + k),
      ),
    )
    .join("") || '<p class="small muted">No linked sub-vendors yet.</p>'
}</section>`;
  function editLinks(v, links, pending) {
    const box = popup.querySelector("#vt-edit"),
      form = box.closest("form");
    function draw() {
      const available = suppliers().filter(
        (x) => !links.includes(x.id) && !reaches(x.id, v.id),
      );
      box.innerHTML = `<div class="vt-item"><b>Sub-vendors (${links.length})</b><small>Optional</small></div>
 ${links.map((k) => `<div class="vt-item linked"><span>${esc((ve(k) || pending.get(k)).name)}${pending.has(k) ? " · New" : ""}</span>${used(v.id, k) ? "<small>Used by a placement</small>" : `<button type="button" class="btn btn-sm" data-unlink="${k}">Unlink</button>`}</div>`).join("")}
 <p>${links.length ? "Changes apply when you save this vendor." : "If another company supplies consultants through this vendor, add it here."}</p>
 <div class="vf-pair"><button type="button" class="btn" id="vt-link" ${available.length ? "" : "disabled"}>Link existing vendor</button><button type="button" class="btn" id="vt-create">+ New sub-vendor</button></div><div id="vt-inline" hidden></div>`;
      const pane = box.querySelector("#vt-inline");
      box.querySelectorAll("[data-unlink]").forEach(
        (b) =>
          (b.onclick = () => {
            links.splice(links.indexOf(b.dataset.unlink), 1);
            pending.delete(b.dataset.unlink);
            draw();
          }),
      );
      function add(newCompany) {
        const name = form.elements.legal.value.trim();
        if (!name) {
          form.elements.legal.focus();
          form.elements.legal.reportValidity();
          return;
        }
        box.querySelector(".vf-pair").hidden = true;
        pane.hidden = false;
        pane.innerHTML = `<b>${newCompany ? "New sub-vendor" : "Link a vendor"} under ${esc(name)}</b>
 ${newCompany ? '<label>Legal business name<input id="child-name" required></label><label>Billing email<input id="child-email" required type="email"></label><p>You can complete this company’s documents from its own profile later.</p>' : `<label>Choose an existing company<select required><option value="">Select vendor</option>${available.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>`}
 <p role="alert"></p><div class="row"><button type="button" class="btn btn-sm">Cancel</button><button type="button" class="btn btn-primary btn-sm">Add to list</button></div>`;
        const [cancel, confirm] = pane.querySelectorAll("button");
        const submit = form.querySelector("[type=submit]");
        submit.disabled = true;
        function finish() {
          submit.disabled = false;
          draw();
          box.querySelector("#vt-create").focus({ preventScroll: true });
        }
        cancel.onclick = finish;
        confirm.onclick = () => {
          for (const el of pane.querySelectorAll("input,select"))
            if (!el.reportValidity()) return;
          if (newCompany) {
            const legal = pane.querySelector("#child-name").value.trim(),
              ar = pane.querySelector("#child-email").value.trim();
            if (
              !legal ||
              [
                form.elements.legal.value.trim(),
                ...suppliers().map((a) => a.name),
                ...[...pending.values()].map((a) => a.name),
              ].some((n) => n.toLowerCase() === legal.toLowerCase())
            ) {
              pane.querySelector("[role=alert]").textContent =
                "Use a unique company name. To reuse a vendor, cancel and choose Link existing vendor.";
              return;
            }
            const id = uid("V");
            pending.set(id, {
              id,
              name: legal,
              email: ar,
              invoiceEmail: ar,
              contactEmail: ar,
              contact: "",
              phone: "",
              terms: 30,
              contactPref: "yes",
              children: [],
              paper: { legal, ar },
            });
            links.push(id);
          } else links.push(pane.querySelector("select").value);
          finish();
        };
        pane.onkeydown = (e) => {
          if (e.key === "Enter" && !e.target.matches("button")) {
            e.preventDefault();
            confirm.click();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            cancel.click();
          }
        };
        pane.querySelector("input,select").focus();
        pane.scrollIntoView({ block: "nearest" });
      }
      box.querySelector("#vt-link").onclick = () => add(false);
      box.querySelector("#vt-create").onclick = () => add(true);
    }
    draw();
  }
  function chainControls(list) {
    if (!list?.length || !ve(list[0]) || ve(list[0]).direct) return "";
    return `<div class="vt-chain">${list
      .map((id, i) => {
        let opts = children(id);
        if (!opts.length) return "";
        return `<label>Sub-vendor under ${esc(ve(id).name)}<select data-chain="${i}"><option value="">Stop here · ${esc(ve(id).name)} employs the consultant</option>${opts.map((k) => `<option value="${k}" ${list[i + 1] === k ? "selected" : ""}>${esc(ve(k).name)}</option>`).join("")}</select></label>`;
      })
      .join(
        "",
      )}<p>Pay ${esc(ve(list[0]).name)} · Employer ${esc(ve(list.at(-1)).name)}</p></div>`;
  }
  window.chainFields = (f) =>
    chainControls(f.vendorPath?.[0] === f.vendor ? f.vendorPath : [f.vendor]);
  const choose = (path, el) =>
    path.slice(0, +el.dataset.chain + 1).concat(el.value ? [el.value] : []);
  document.addEventListener(
    "change",
    (e) => {
      let el = e.target;
      if (el.id === "ob-v" && S.ui.modal?.type === "onboard")
        S.ui.modal.f.vendorPath = [el.value];
      if (!el.matches("[data-chain]") || !el.closest('[data-trap="modal"]'))
        return;
      const f = S.ui.modal.f;
      f.vendorPath = choose(f.vendorPath || [f.vendor], el);
      render();
    },
    true,
  );
  ACT.v2Vendor = (id) => {
    const links = [...children(id)],
      pending = new Map(),
      v = ve(id) || { id: uid("V"), name: "", terms: 30, contactPref: "yes" },
      f = record(v);
    const direct =
      id === "new" ||
      v.directSupplier ||
      !parents(id).length ||
      S.data.consultants.some((c) => c.vendor === id);
    let sample = false;
    show(
      id === "new" ? "Add vendor" : "Edit vendor",
      `<div class="vt-item"><p>Only name and billing email are needed to save.</p>${sampleButton}</div>
 ${input("legal", "Legal business name", f.legal)}
 <div class="vf-pair">${input("ar", "Billing email", f.ar, "email")}${input("contact", "Billing contact (optional)", f.contact, "text", "")}</div>
 <section id="vt-edit"></section>
 <details><summary>Tax & insurance</summary><p>Complete these documents before finishing onboarding.</p>
 <div class="vf-pair">${input("tax", "Tax ID · last four digits", f.tax, "text", 'pattern="[0-9]{4}" maxlength="4" inputmode="numeric"')}${input("expires", "Insurance valid through", f.expires, "date", "")}</div>
 ${attachment("w9", "Signed W-9", f.w9)}${attachment("insurance", "Insurance certificate", f.insurance)}</details>
 <details><summary>Bank details ${direct ? "" : "(optional)"}</summary><p>${direct ? "Needed for direct payments." : "Only direct payees need bank instructions."}</p>${input("bank", "Bank name and last four digits", f.bank, "text", "")}${attachment("remit", "Payment instructions", f.remit)}</details>
 <small>Use sample data only. Manage signed agreements from the MSA button after saving.</small>`,
      (data) => {
        if (!popup.querySelector("#vt-inline").hidden)
          return "Add the company to the list or cancel the link first.";
        if (
          !data.legal ||
          [...pending.values(), ...suppliers()].some(
            (a) =>
              a.id !== id && a.name.toLowerCase() === data.legal.toLowerCase(),
          )
        )
          return "Enter a unique legal business name.";
        const err = upload(
          data,
          ["w9", "insurance", "remit"],
          sample
            ? {
                w9: "Sample W-9.pdf",
                insurance: "Sample insurance.pdf",
                remit: "Sample remit.pdf",
              }
            : f,
        );
        if (err) return err;
        Object.assign(v, {
          name: data.legal,
          paper: data,
          email: data.ar,
          invoiceEmail: data.ar,
          contact: data.contact,
          contactEmail: data.ar,
          children: links,
        });
        S.data.vendors.push(...pending.values());
        if (id === "new") {
          v.directSupplier = true;
          S.data.vendors.push(v);
        }
        expanded.add(v.id);
        audit(
          "Vendor saved · " + v.name + " · " + links.length + " sub-vendors",
        );
      },
      id === "new" ? "Save vendor" : "Save changes",
    );
    editLinks(v, links, pending);
    const form = popup.querySelector("form");
    form.className = "vendor-form";
    form.addEventListener(
      "invalid",
      (e) => {
        const group = e.target.closest("details");
        if (group) group.open = true;
      },
      true,
    );
    popup.querySelector("#v2fill").onclick = (e) => {
      sample = true;
      fill({
        legal: f.legal || "Sample Staffing LLC",
        tax: "4312",
        expires: addDays(TODAY, 365),
        bank: "Sample Bank • 7890",
        contact: "Taylor Lee",
        ar: "billing@example.com",
      });
      e.target.textContent = "Sample data added";
      form
        .querySelectorAll("details small")
        .forEach((el) => (el.textContent = "Sample file ready"));
    };
  };
  const anniversary = (d) => {
    let dt = new Date(d + "T00:00:00Z");
    dt.setUTCFullYear(dt.getUTCFullYear() + 1);
    return dt.toISOString().slice(0, 10);
  };
  VIEWS.agreements = () =>
    view(
      "Agreements & purchase orders",
      "Review each signed relationship. An annual reminder does not set an expiry date.",
      agreements()
        .map((v) =>
          row(
            v.name,
            v.msa?.file || v.msaFile?.name || "No signed agreement recorded",
            v.msa?.review ? "Review " + fmtD(v.msa.review) : "Review off",
            buttons("Manage MSA", "vtAgreement", (v.parent || "") + "/" + v.id),
          ),
        )
        .join("") +
        '<div class="card-head"><h2 class="card-title">Placement details</h2></div>' +
        S.data.placements
          .map((p) =>
            row(
              consOf(p).name,
              p.id + " · " + (p.contract?.client || cl(p.client).name),
              p.contract?.po || "Add order",
              buttons("Review chain", "v2Chain", p.id),
            ),
          )
          .join(""),
    );
  ACT.v2Msa = (id, parent) => {
    const v = party(id),
      f = parent
        ? v.linkMSAs?.[parent] || {}
        : v.msa || { file: v.msaFile?.name };
    let demo = false;
    show(
      "Master services agreement",
      `<b>${esc(v.name)}</b>${sampleButton}${input("other", "Other signing company", parent ? ve(parent).name : f.other || "APT IT", "text", parent ? "readonly" : "required")}${attachment("file", "Signed agreement", f.file)}${input("start", "Effective date", f.start, "date")}<label><span><input name="annual" type="checkbox" ${f.review ? "checked" : ""}> Remind me after one year</span></label>${input("owner", "Internal review email", f.owner || "finance@example.com", "email")}${input("review", "Reminder date · change to reschedule", f.review, "date", "")}<p>Turn off the reminder after review. Replacing this agreement replaces its reminder.</p>`,
      (data) => {
        const err = upload(
          data,
          ["file"],
          demo ? { file: "Signed demo MSA.pdf" } : f,
        );
        if (err) return err;
        if (!data.file || !data.other)
          return "Add the signed file and both parties.";
        if (!data.annual) data.review = "";
        else if (!data.review || data.review <= data.start)
          return "Choose a review date after the effective date.";
        if (parent) {
          v.linkMSAs ??= {};
          v.linkMSAs[parent] = data;
        } else v.msa = data;
        audit("Agreement updated · " + v.name);
      },
    );
    const form = popup.querySelector("form"),
      a = form.elements;
    a.start.oninput = a.annual.onchange = () => {
      a.review.disabled = !a.annual.checked;
      a.review.value =
        a.start.value && a.annual.checked ? anniversary(a.start.value) : "";
    };
    a.review.disabled = !a.annual.checked;
    popup.querySelector("#v2fill").onclick = (e) => {
      demo = true;
      fill({ start: "2026-04-01" });
      e.target.textContent = "Signed demo MSA attached";
    };
  };
  ACT.v2Chain = (id) => {
    let p = pl(id),
      f = p.contract || {},
      v = vendorOf(p),
      path = p.vendorPath?.[0] === v?.id ? [...p.vendorPath] : [v?.id];
    show(
      "Placement · " + consOf(p).name,
      `<p>APT IT bills the payer. Only the direct supplier receives a vendor payment.</p>${input("client", "Where the consultant works", f.client || cl(p.client).name)}${input("payer", "Prime payer", f.payer || cl(p.client).name, "text", "readonly")}<b>${esc(v?.direct ? "APT IT employee" : "Direct supplier · " + v?.name)}</b><div id="vt-path">${chainControls(path)}</div>${f.chain && !p.vendorPath ? `<small>Previous entry · ${esc(f.chain)}. Confirm the linked vendors above.</small>` : ""}${input("po", "Purchase order number", f.po)}${input("until", "Valid through", f.until || p.end, "date")}${attachment("file", "Signed purchase order", f.file)}${attachment("proof", "Other signed links · combined file", f.proof)}${sampleButton}`,
      (data) => {
        data.chain = pathNames(path.slice(1));
        if (f.chain && !p.vendorPath && !data.chain)
          return "Link the previous vendors in Directory first.";
        const changed = path.join("/") !== (p.vendorPath || [v.id]).join("/");
        let err = upload(
          data,
          ["file", "proof"],
          changed && p.contract === f ? { ...f, proof: "" } : f,
        );
        if (err) return err;
        if (!data.file || !data.po || (data.chain && !data.proof))
          return "Attach the signed order and evidence for any additional vendors.";
        p.vendorPath = path;
        p.contract = data;
        audit("Purchase order saved · " + id);
      },
    );
    popup.querySelector("#vt-path").onchange = (e) => {
      path = choose(path, e.target);
      popup.querySelector("#vt-path").innerHTML = chainControls(path);
    };
    popup.querySelector("#v2fill").onclick = (e) => {
      f = { file: "Sample PO.pdf", proof: "Signed links.pdf" };
      fill({ po: "PO-" + id, until: "2027-12-31" });
      e.target.textContent = "Sample signed files attached";
    };
  };
  const receipts = () =>
    S.data.invoices
      .filter((i) => i.status === "sent" && balance(i) > 0)
      .sort((a, b) => a.due.localeCompare(b.due));
  VIEWS.receipts = () =>
    view(
      "Client payments",
      "Record a full or partial payment. Reminders stop once the balance reaches zero.",
      receipts()
        .map((i) =>
          row(
            invNo(i) + " · " + cl(i.client).name,
            consOf(pl(i.placement)).name + " · Due " + fmtD(i.due),
            money(balance(i)) + " remaining",
            buttons("Reminders", "openSchedule", i.id) +
              buttons("Record payment", "openPayment", i.id, true),
          ),
        )
        .join(""),
      buttons("All invoices", "go", "#/invoices"),
    );
  const payable = () =>
    C()
      .payouts.filter((x) => x.p.remaining > 0)
      .sort(
        (a, b) =>
          Number(!!b.i.plan) - Number(!!a.i.plan) ||
          a.p.due.localeCompare(b.p.due),
      );
  VIEWS.plans = () =>
    view(
      "Payment schedule",
      "Choose a date for a vendor payout. Record it after payment. The demo never moves money.",
      payable()
        .map(({ i, p }) =>
          row(
            p.vendor.name + " · " + invNo(i),
            money(p.remaining) + " remaining · Due " + fmtD(p.due),
            i.plan
              ? money(i.plan.amount) + " on " + fmtD(i.plan.date)
              : "No date selected",
            buttons(
              i.plan ? "Reschedule" : "Schedule",
              "v2Plan",
              i.id,
              !i.plan,
            ) +
              (i.plan
                ? buttons("Cancel", "v2Cancel", i.id) +
                  buttons("Record payment", "openPayout", i.id)
                : ""),
          ),
        )
        .join(""),
    );
  ACT.v2Cancel = (id) =>
    confirmBox(
      "Cancel planned payment?",
      "The outstanding balance and due date stay the same.",
      "Cancel payment",
      "danger",
      () => {
        delete iv(id).plan;
        audit("Payment schedule cancelled");
      },
    );
  ACT.v2Plan = (id) => {
    let i = iv(id),
      p = payoutInfo(i);
    if (!canPerm("payments"))
      return toast("Payment access required", "warning");
    show(
      "Schedule vendor payment",
      `<b>${esc(p.vendor.name)} · ${esc(invNo(i))}</b><p>${money(p.remaining)} remaining · Due ${fmtD(p.due)}. The due date stays the same if the client pays late.</p>${input("amount", "Payment amount ($)", i.plan?.amount || p.remaining, "number", `required min=".01" max="${p.remaining}" step=".01"`)}${input("date", "Planned payment date", i.plan?.date || addDays(TODAY, 1), "date", `required min="${TODAY}"`)}${input("reason", "Reason if paying late", i.plan?.reason, "text", "")}<label><span><input type="checkbox" required> I checked the bank instructions and payment approval.</span></label>`,
      (data) => {
        if (data.date > p.due && !data.reason)
          return "Enter the reason this payment will be late.";
        if (+data.amount > payoutInfo(i).remaining)
          return "Check the remaining balance.";
        i.plan = data;
        audit("Payment scheduled · " + invNo(i) + " · " + fmtD(data.date));
      },
      "Save schedule",
    );
  };
  VIEWS.emails = () =>
    view(
      "Email reminders",
      "Preview the message and timing before scheduling. Delivery is simulated.",
      row(
        "Client balances",
        "Follow up before and after the due date.",
        "",
        buttons("Edit defaults", "openReminderSettings") +
          buttons("By invoice", "go", "#/receipts"),
      ) +
        row(
          "Timesheets",
          "Contact consultants with missing proof.",
          "",
          buttons("View timesheets", "go", "#/timesheets"),
        ) +
        row(
          "Annual agreement reviews",
          "Notify the internal owner on the selected date.",
          "",
          buttons("Manage agreements", "go", "#/agreements"),
        ) +
        agreements()
          .filter((v) => v.msa?.review)
          .map((v) =>
            row(
              v.name,
              v.msa.owner,
              fmtD(v.msa.review),
              buttons("Review", "vtAgreement", (v.parent || "") + "/" + v.id),
            ),
          )
          .join(""),
    );
  VIEWS.activityV2 = () =>
    view(
      "Activity",
      "Recent billing changes and notifications.",
      (S.data.financeHistory || []).map((x) => row(x, "", "", "")).join("") +
        S.data.notifications
          .map((n) =>
            row(
              n.text,
              fmtD(n.date),
              "",
              buttons("Open", "go", n.go || "#/overview"),
            ),
          )
          .join(""),
    );
  const matchOK = (p, h) => {
    let d = vendorDocFor(p.id, S.ui.batch.period);
    return d?.status === "Accepted" && +d.hours === +h && +d.rate === +p.pay;
  };
  ACT.v2Match = (id) => {
    const p = pl(id),
      b = S.ui.batch,
      v = vendorOf(p),
      d = vendorDocFor(id, b.period),
      hours = draftFor(p).hours;
    let sample = false;
    show(
      "Match vendor invoice",
      `<b>${esc(v.name)} · ${esc(consOf(p).name)}</b><p>${fmtD(pe(b.period).start)} – ${fmtD(pe(b.period).end)} · ${hours} approved hours × ${money(p.pay)}</p>${sampleButton}${attachment("fileName", "Vendor invoice", d?.fileName)}${input("ref", "Vendor invoice number", d?.ref)}${input("hours", "Vendor hours", d?.hours, "number", 'min="0" step=".01" required')}${input("rate", "Rate per hour", d?.rate, "number", 'min=".01" step=".01" required')}<label><span><input type="checkbox" required> I checked the consultant, period and approved timesheet.</span></label><p>Differences return the invoice for correction. Matching figures unlock invoice creation.</p>`,
      (data) => {
        let err = upload(
          data,
          ["fileName"],
          sample ? { fileName: "Example vendor invoice.pdf" } : d || {},
        );
        if (err) return err;
        if (!data.fileName || !data.ref)
          return "Attach the vendor invoice and enter its reference.";
        let docs = (S.data.vendorDocs ??= []);
        if (
          docs.some(
            (a) =>
              a !== d &&
              a.vendor === v.id &&
              a.ref?.toLowerCase() === data.ref.toLowerCase(),
          )
        )
          return "Reference already used by this vendor.";
        const ok = +data.hours === +hours && +data.rate === +p.pay;
        let doc = d || {
          id: uid("VD"),
          consultant: p.consultant,
          placement: id,
          period: b.period,
          vendor: v.id,
          uploaded: TODAY,
          by: "Ganesh",
          size: 0,
        };
        if (!d) docs.unshift(doc);
        Object.assign(doc, data, {
          ext: vdExt(data.fileName),
          status: ok ? "Accepted" : "Returned",
          note: ok ? "Matched" : "Hours or rate differ",
        });
        audit(
          (ok ? "Matched" : "Returned for correction") +
            " · " +
            v.name +
            " · " +
            data.hours +
            " h",
        );
      },
      "Check match",
    );
    popup.querySelector("#v2fill").onclick = (e) => {
      sample = true;
      fill({ hours, rate: p.pay, ref: "V-" + p.id + "-" + b.period });
      e.target.textContent = "Corrected sample invoice attached";
    };
  };
  window.checkV2Batch = (list) => {
    if (!list.length) return false;
    for (const { p, d } of list) {
      if (invFor(p.id, S.ui.batch.period)) {
        toast("This period already has an invoice.", "warning");
        return false;
      }
      if (p.contract && p.contract.until < d.per.end) {
        toast("Renew the order in Directory → Agreements.", "warning");
        return false;
      }
      const v = vendorOf(p);
      if (v && !v.direct && !matchOK(p, d.hours)) {
        ACT.v2Match(p.id);
        return false;
      }
    }
    return true;
  };
  document.addEventListener("DOMContentLoaded", () => {
    if (window.financeGroup(parseHash().path)) onRoute();
  });
  if (practice && examples[+practice - 1] && !S.data.startedV2) {
    S.data.startedV2 = true;
    if (practice === "16") {
      S.data.vendors.push(
        ...[
          ["VTS", "Tech Soft"],
          ["VBR", "Bridge IT"],
        ].map(([id, name]) => ({
          id,
          name,
          terms: 30,
          email: "ar@example.com",
          invoiceEmail: "ar@example.com",
          contactPref: "yes",
        })),
      );
      ve("V1").children = ["VBR"];
      ve("VBR").children = ["VTS"];
      ve("V2").children = ["VTS"];
      expanded.add("V1");
      expanded.add("V1/VBR");
      expanded.add("V2");
    }
    const n = +practice;
    window.addEventListener("load", () => {
      if (n === 7) {
        const i = S.data.invoices.find((i) => i.status === "awaiting");
        if (i) {
          i.hours = Number(i.tsHours) + 8;
          S.ui.ver.tab = "blocked";
          render();
        }
      }
      if ([3, 4, 5, 6].includes(n)) {
        let pair = S.data.periods
          .filter((t) => t.start <= TODAY)
          .sort(
            (a, b) =>
              Number(a.end > TODAY) - Number(b.end > TODAY) ||
              b.start.localeCompare(a.start),
          )
          .flatMap((t) =>
            periodPlacements(t)
              .filter(
                (p) =>
                  !invFor(p.id, t.id) &&
                  !plIssues(p).length &&
                  !vendorOf(p).direct,
              )
              .map((p) => ({ p, t })),
          )[0];
        if (pair) {
          let { p, t } = pair;
          if (n === 6) consOf(p).vendor = "V0";
          let b = (S.ui.batch = newBatch());
          b.period = t.id;
          b.client = t.client;
          b.sel[p.id] = true;
          b.step = n === 3 ? 1 : 2;
          if (n === 5) {
            b.rows[p.id] = daysIn(t.start, t.end)
              .filter((d) => ![0, 6].includes(new Date(d).getUTCDay()))
              .slice(0, 20)
              .map((date) => ({
                date,
                orig: 8,
                hours: 8,
                include: true,
                file: "Sample.pdf",
              }));
            b.ocr = "done";
            b.confirmed[p.id] = true;
            b.step = 4;
            S.data.vendorDocs.unshift({
              id: uid("VD"),
              placement: p.id,
              period: t.id,
              vendor: vendorOf(p).id,
              consultant: p.consultant,
              hours: 168,
              rate: p.pay,
              status: "Uploaded",
              fileName: "Sample.pdf",
              ext: "pdf",
              ref: "SAMPLE-168",
              size: 4000,
              uploaded: TODAY,
              by: "Ganesh",
            });
          }
          render();
          if (n === 5) ACT.v2Match(p.id);
          if (n === 4 || n === 6) ACT.sampleFiles(p.id);
        }
      }
      if (n === 1) ACT.v2Vendor("V1");
      if (n === 2) ACT.v2Msa("V1");
      if (n === 9 && receipts().length) ACT.openPayment(receipts()[0].id);
      if (n === 10 && payable().length)
        ACT.v2Plan(
          (payable().find((x) => x.p.due > TODAY) || payable()[0]).i.id,
        );
      if (n === 11 && receipts().length) ACT.openSchedule(receipts()[0].id);
      if (n === 13) ACT.openReminderSettings();
      if (n === 15) ACT.v2Chain(S.data.placements[0].id);
    });
  }
})();
