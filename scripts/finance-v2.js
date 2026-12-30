(() => {
  "use strict";
  const groups = {
    reviews:{reviews:'Approvals'},
    overview: {
      overview: "Needs attention",
      reports: "Reports",
      activityV2: "Activity",
    },
    batch: {
      batch: "Create invoices",
      invoices: "Invoice Overview",
      timesheets: "Timesheets",
      vendordocs: "Vendor invoices",
      verify: "Verification",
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
      agreements: "Contracts",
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
      ...(needsReview(v) || !parents(v.id).length ||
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
      "Create a client invoice",
      "Review the approved hours and billing amount, then generate the invoice.",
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
      "Expand Horizon and Xpand IT. Both link to Tech Soft. Open Edit sub-vendors to add another company.",
      "suppliers",
    ],
  ];
  window.financeGroup = (r) =>
    r === "client" ? "clients" : Object.keys(groups).find((g) => groups[g][r]);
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
    if (!g || r==='reviews') return;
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
            `<a href="#/${k}" ${r === k || (r === "client" && k === "clients") ? 'aria-current="page"' : ""}>${l}</a>`,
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
          `<a class="v2tip" href="#/agreements">${dueReviews().length} contract reviews due within 30 days →</a>`,
        );
  };
  const popup = document.createElement("dialog");
  popup.className = "v2dialog";
  // Keep wheel and touch scrolling inside native dialogs instead of the page.
  popup.setAttribute("data-lenis-prevent", "");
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
  function subVendorFields(f = {}, prefix = "") {
    const field = (key, label, type = "text", attrs = 'pattern=".*\\S.*"') =>
      input(prefix + key, label, f[key] || "", type, "required " + attrs);
    return `<small>Use sample data only. Type the authorized signer’s full name as the signature.</small>
      <div class="vf-pair">${field("displayName", "Name")}${field("legal", "Company name")}</div>
      <div class="vf-pair">${field("federalTaxId", "Federal Tax ID", "text", 'pattern="[0-9]{2}-?[0-9]{7}" placeholder="12-3456789" title="Enter nine digits, with an optional dash after the first two."')}${field("msaDate", "MSA date", "date", "")}</div>
      <div class="vf-pair">${field("contact", "Contact person")}${field("ar", "Email", "email", "")}</div>
      <div class="vf-pair">${field("phone", "Mobile number", "tel", 'pattern="[+]?(?:[ .\\(\\)\\-]*[0-9]){7,15}" title="Enter 7 to 15 digits."')}${field("signature", "Authorized signature")}</div>`;
  }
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
 <div class="vt-status">${v.status?clientStatus(v):""}${v.rejectionReason?"<p>"+esc(v.rejectionReason)+"</p>":""}<div title="${esc(needs.join(", "))}">${badge(needs.length ? needs.length + " items missing" : "Complete", needs.length ? "warning" : "success")}<p>${esc(record(v).ar)}</p></div></div>
 <div class="row wrap vd-actions">${reviewButtons(v,"vendor")}${action("View documents","vendorFiles",id,"file",true)}${msaAction(v,up)}${linkAction(v)}</div></div>` +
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
const action=(label,act,a,icon,primary=false)=>btn(label,{act,a,icon,cls:'btn-sm '+(primary?'btn-primary':'')})
const msaAction=(v,up)=>action((up?v.linkMSAs?.[up]:v.msa)?.file?'Review MSA':'Add MSA','vtAgreement',(up||'')+'/'+v.id,'file')
const linkAction=v=>action(children(v.id).length?'Edit sub-vendors':'Add sub-vendor','vtManage',v.id,'users')
ACT.vtManage=id=>{
 const v=ve(id),links=[...children(id)],pending=new Map()
 show('Sub-vendors of '+v.name,`<input type="hidden" name="legal" value="${esc(v.name)}"><section id="vt-edit"></section>`,()=>{
 if(!popup.querySelector('#vt-inline').hidden)return 'Add the company or cancel the link first.'
 if(!vendorAdmin()&&!needsReview(v)){
   S.data.vendors.push(...Array.from(pending.values(),x=>BillingReview.register('Vendor',x)));
   BillingReview.change('Vendor',v,{children:links});return;
 }
 v.children=links
 S.data.vendors.push(...Array.from(pending.values(),v=>BillingReview.register('Vendor',v)))
 expanded.add(id)
 audit('Sub-vendors updated · '+v.name)
 },'Save sub-vendors')
 editLinks(v,links,pending)
}
ACT.vendorFiles=id=>{
 ACT.openVendor(id,'documents')
 setTimeout(()=>{
   if(S.ui.drawer?.id===id && S.ui.drawer.tab==='documents')ACT.vmTab('documents')
 },450)
}
const urls=new WeakMap()
function fileRow(title,file,detail,controls,status){
 const name=typeof file==='string'?file.replace(/^F-[\w-]+ · /,''):file?.name
 if(file instanceof File&&!urls.has(file))urls.set(file,URL.createObjectURL(file))
 const url=blobs.get(file)||urls.get(file)
 const actions=url?`<a class="btn btn-sm" href="${esc(url)}" target="_blank" rel="noopener">${ic('eye',15)} View</a><a class="btn btn-sm" download="${esc(name)}" href="${esc(url)}">${ic('download',15)} Download</a>`:''
 return `<div class="vd-entry"><div><b>${esc(title)}</b>${detail?`<p>${esc(detail)}</p>`:''}${name?`<p>${esc(name)}${!url?' · Preview unavailable':''}</p>`:''}</div>${status||badge(name?'On file':'Missing',name?'success':'warning')}<div class="row wrap">${actions}${controls}</div></div>`
}
window.financeFiles={row:fileRow,add(file){const key=uid('F')+' · '+file.name;blobs.set(key,URL.createObjectURL(file));return key}}
const docNames={w9:'Signed W-9',insurance:'Insurance certificate',remit:'Bank instructions'}
ACT.changeDocument=key=>{
 const [id,k]=key.split('/'),v=ve(id),f=record(v)
 show((f[k]?'Replace ':'Upload ')+docNames[k],`<b>${esc(v.name)}</b>${attachment(k,'Choose a file',f[k])}${k==='insurance'?input('expires','Insurance valid through',f.expires,'date'):''}`,data=>{
 if(!data[k]?.name)return 'Choose a file first.'
 let err=upload(data,[k],f)
 if(err)return err
 if(!vendorAdmin()){BillingReview.change('Vendor',v,{paper:{...f,...data}});return}
 v.paper={...f,...data};audit(docNames[k]+' updated · '+v.name)
 },f[k]?'Replace file':'Upload file')
}
ACT.insuranceMail=id=>{
 const v=ve(id),f=record(v)
 show('Request renewed insurance',`${input('to','Recipient',f.ar,'email')}<label>Message<textarea name="message" required>${esc(`Hello ${f.contact||v.name},\n\nPlease send an updated insurance certificate for ${v.name}${f.expires?' covering the period after '+fmtD(f.expires):''}.\n\nThank you.`)}</textarea></label><small>Simulated email only.</small>`,data=>{
 if(!data.message)return 'Enter a message.'
 v.insuranceReminder=TODAY
 audit('Insurance reminder simulated · '+v.name+' · '+data.to)
 },'Send reminder')
}
window.vendorFilesSection=v=>{
 const f=record(v)
 const docs=Object.entries(docNames).filter(([k])=>vendorAdmin()||k!=="remit").map(([k,l])=>{
 const insurance=k==='insurance',expired=insurance&&f.expires&&f.expires<TODAY
 return fileRow(l,f[k],insurance?[f.expires?'Valid through '+fmtD(f.expires):'',v.insuranceReminder?'Reminder sent '+fmtD(v.insuranceReminder):''].filter(Boolean).join(' · '):'',action(f[k]?'Replace':'Upload','changeDocument',v.id+'/'+k,'upload')+(insurance?action('Send reminder','insuranceMail',v.id,'mail'):''),expired?badge('Expired','danger'):null)
 }).join('')
 const msas=agreements().filter(a=>a.id===v.id||a.parent===v.id).map(a=>{
 const m=a.msa||{},other=a.parent?(a.id===v.id?ve(a.parent).name:ve(a.id).name):m.other||'APT IT'
 return fileRow('MSA with '+other,m.file,[m.start?'Effective '+fmtD(m.start):'',m.review?'Review '+fmtD(m.review):''].filter(Boolean).join(' · '),action(m.file?'Edit MSA & reminder':'Add MSA','vtAgreement',(a.parent||'')+'/'+a.id,m.file?'clock':'upload'))
 }).join('')
 const orders=S.data.placements.filter(p=>vendorOf(p)?.id===v.id||p.vendorPath?.includes(v.id)).map(p=>{
 const c=p.contract||{},date=c.until||p.poExpiryDate,who=p.id+' · '+consOf(p).name
 const file=c.file||p.poFile
 return fileRow('PO · '+(c.po||p.poNumber||p.id),file,who+(date?' · Valid through '+fmtD(date):''),action(file?'Update PO':'Add PO','v2Chain',p.id,'file'),date&&date<TODAY?badge('Expired','danger'):null)+(c.file&&p.poFile?fileRow('Placement attachment',p.poFile,who,''):'')+(c.proof?fileRow('Signed vendor links',c.proof,who,''):'')
 }).join('')
 const card=(icon,title,html,control='')=>`<section class="pm-card vm-card">${vmCardHead(icon,title,'',control)}${html}</section>`
 return card('file','Company documents',`<p class="small muted">Use sample files only. Preview and download are available until you reload.</p>`+docs,action('Edit vendor details','v2Vendor',v.id,'edit'))+card('clock','Master services contracts',msas)+card('briefcase','Purchase orders',orders||'<p class="small muted">No linked placements yet.</p>')
}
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
  ) => `<section class="pm-card vm-card">${vmCardHead("users", "Sub-vendors", "", linkAction(v))}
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
          msaAction(ve(k),v.id),
      ),
    )
    .join("") || '<p class="small muted">No linked sub-vendors yet.</p>'
}</section>`;
  function editLinks(v, links, pending) {
    const box = popup.querySelector("#vt-edit"),
      form = box.closest("form");
    function draw() {
      const available = suppliers().filter(
        (x) => !needsReview(x) && !links.includes(x.id) && !reaches(x.id, v.id),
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
 ${newCompany ? subVendorFields({}, "child-") : `<label>Choose an existing company<select required><option value="">Select vendor</option>${available.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>`}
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
            const paper = Object.fromEntries(Array.from(pane.querySelectorAll("input"),
              el => [el.name.slice("child-".length), el.value.trim()]));
            const { legal, ar, contact, phone } = paper;
            paper.tax = paper.federalTaxId.slice(-4);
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
              contact,
              phone,
              terms: 30,
              contactPref: "yes",
              children: [],
              paper,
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
        let opts = children(id).filter(key=>!needsReview(ve(key)));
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
    const isSubVendor = !!f.displayName || (id !== "new" && parents(id).length > 0);
    const direct =
      id === "new" ||
      v.directSupplier ||
      !parents(id).length ||
      S.data.consultants.some((c) => c.vendor === id);
    let sample = false;
    show(
      id === "new" ? "Add vendor" : "Edit vendor",
      `<div class="vt-item"><p>${isSubVendor ? "Sub-vendor details" : "Only name and billing email are needed to save."}</p>${sampleButton}</div>
 ${isSubVendor ? subVendorFields({displayName:v.name, phone:v.phone, ...f}) : `
 ${input("legal", "Legal business name", f.legal)}
 <div class="vf-pair">${input("ar", "Billing email", f.ar, "email")}${input("contact", "Billing contact (optional)", f.contact, "text", "")}</div>`}
 <section id="vt-edit"></section>
 <details><summary>Tax & insurance</summary><p>Complete these documents before finishing onboarding.</p>
 <div class="vf-pair">${isSubVendor ? "" : input("tax", "Tax ID · last four digits", f.tax, "text", 'pattern="[0-9]{4}" maxlength="4" inputmode="numeric"')}${input("expires", "Insurance valid through", f.expires, "date", "")}</div>
 ${attachment("w9", "Signed W-9", f.w9)}${attachment("insurance", "Insurance certificate", f.insurance)}</details>
 ${vendorAdmin()||id==="new"?`<details><summary>Bank details ${direct ? "" : "(optional)"}</summary><p>${direct ? "Needed for direct payments." : "Only direct payees need bank instructions."}</p>${input("bank", "Bank name and last four digits", f.bank, "text", "")}${attachment("remit", "Payment instructions", f.remit)}</details>`:"<small>Bank instructions restricted to administrators</small>"}
 <small>Use sample data only. After saving, open View documents to add contracts.</small>`,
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
        if(!vendorAdmin()&&id!=="new"){data.bank=f.bank;data.remit=f.remit}
        if (isSubVendor) data.tax = data.federalTaxId.slice(-4);
        const updated={
          name: data.legal,
          phone: isSubVendor ? data.phone : v.phone,
          paper: data,
          email: data.ar,
          invoiceEmail: data.ar,
          contact: data.contact,
          contactEmail: data.ar,
          children: links,
        };
        if(id!=='new'&&!vendorAdmin()&&!needsReview(v)){
          S.data.vendors.push(...Array.from(pending.values(),x=>BillingReview.register('Vendor',x)));
          BillingReview.change('Vendor',v,updated);return;
        }
        Object.assign(v,updated);
        S.data.vendors.push(...Array.from(pending.values(),v=>BillingReview.register('Vendor',v)));
        if (id === "new") {
          v.directSupplier = true;
          S.data.vendors.push(BillingReview.register('Vendor',v));
        }
        expanded.add(v.id);
        audit(
          "Vendor saved · " + v.name + " · " + links.length + " sub-vendors",
        );
      },
      vendorAdmin() ? (id==="new"?"Save vendor":"Save changes") : "Submit for review",
    );
    editLinks(v, links, pending);
    const form = popup.querySelector("form");
    form.className = "vendor-form";
    if(id==="new"){
      if(window.vendorDraft){
        const draft=window.vendorDraft;delete window.vendorDraft;
        for(const [k,val] of Object.entries(draft.fields)){
          const input=form.elements.namedItem(k);
          if(input&&input.type!=="file") input.value=val;
        }
        links.splice(0,links.length,...draft.links);
        for(const [k,val] of draft.pending)pending.set(k,val);
        editLinks(v,links,pending);
      }
      const save=document.createElement("button");
      save.type="button";save.className="btn";save.textContent="Save draft";
      save.onclick=()=>{
        const fields=Object.fromEntries([...new FormData(form)].filter(([,v])=>typeof v==="string"));
        BillingReview.draft('Vendor',{fields,links,pending:[...pending]});
        popup.close();
      };
      form.querySelector('[type=submit]').before(save);
    }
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
        displayName: f.displayName || v.name || "Sample Staffing",
        federalTaxId: "00-0004312",
        msaDate: TODAY,
        phone: "+1 202 555 0100",
        signature: "Alex Example",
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
      "Contracts & purchase orders",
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
      `<b>${esc(v.name)}</b>${sampleButton}${input("other", "Other signing company", parent ? ve(parent).name : f.other || "APT IT", "text", parent ? "readonly" : "required")}${attachment("file", "Signed agreement", f.file)}${input("start", "Effective date", f.start || (parent && parents(v.id).length === 1 ? v.paper?.msaDate : ""), "date")}<label><span><input name="annual" type="checkbox" ${f.review ? "checked" : ""}> Remind me after one year</span></label>${input("owner", "Internal review email", f.owner || "finance@example.com", "email")}${input("review", "Reminder date · change to reschedule", f.review, "date", "")}<p>Turn off the reminder after review. Replacing this agreement replaces its reminder.</p>`,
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
        if(!vendorAdmin()){
          BillingReview.change(cl(v.id)?'Client':'Vendor',v,parent?{linkMSAs:{...v.linkMSAs,[parent]:data}}:{msa:data},'Contract');
          return;
        }
        if (parent) {
          v.linkMSAs ??= {};
          v.linkMSAs[parent] = data;
        } else v.msa = data;
        if (cl(v.id)) {
          v.msaFile = null;
          touchClient(v);
        }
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
        if(!vendorAdmin()){BillingReview.change('Placement',p,{vendorPath:path,contract:data},'Purchase order');return}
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
  ACT.collectionHistory = id => {
    const r=C().tsRows.find(row=>row.id===id);
    if(!r) return;
    const person=consOf(r.pl), rem=r.rem;
    const fields=[
      ['Placement ID',r.pl.id],
      ['Collection status',collectionTabs[collectionState(r)][0]],
      ['Request window opens',fmtD(addDays(r.per.end,1))],
      ['Submission deadline',fmtD(addDays(r.per.end,3))],
      ['Initial request',!rem?'Not sent':rem.first?fmtD(rem.first):rem.count>1?'Date unavailable':fmtD(rem.date)],
      ['Last reminder',rem?.count>1?fmtD(rem.date):'None'],
      ['Reminders sent',String(Math.max(0,(rem?.count||0)-1))],
      ['Recipient',rem?.to || person.email || 'Not available'],
      ['Received',r.ts?.received?fmtD(r.ts.received):r.invoice?.dates?.ts?fmtD(r.invoice.dates.ts):r.invoice?'Date unavailable':'Awaiting timesheet'],
      ['Invoice',r.invoice?invNo(r.invoice):'Not created']
    ];
    for(const change of collectionChanges(r).slice().reverse()){
      fields.push([fmtD(change.date)+' - '+change.by,collectionTabs[change.from][0]+' to '+collectionTabs[change.to][0]+(change.value?' (manual)':' (automatic)')]);
    }
    show('Collection history', '<p>'+esc([person.name,cl(r.pl.client).name,r.per.label].join(' / '))+'</p><dl style="display:grid;grid-template-columns:auto 1fr;gap:12px 18px">'+
      fields.map(([key,value])=>'<dt><b>'+key+'</b></dt><dd style="margin:0;overflow-wrap:anywhere">'+esc(value)+'</dd>').join('')+
      '</dl><button type="button" class="btn" data-close>Close</button>');
  };
  ACT.clearReceipts = () => {
    S.ui.receiptFilters = {};
    render();
  };
  VIEWS.receipts = () => {
    const f = S.ui.receiptFilters ||= {};
    const all = receipts().map(i => {
      const state = scheduleLabel(i).replace(/^On.*/, "On");
      return {i, state, next: state === "On" && scheduleNext(i), amount:balance(i),
        client:cl(i.client).name, consultant:consOf(pl(i.placement)).name};
    });
    const week = addDays(TODAY, 7);
    const rows = all.filter(({i,state,next,client,consultant,amount}) =>
      (!f.q || [client,consultant,invNo(i)].join(" ").toLowerCase().includes(f.q.trim().toLowerCase())) &&
      (!f.client || f.client === i.client) &&
      (!f.state || state === f.state) &&
      (!f.min || amount >= Number(f.min)) &&
      (!f.due || (f.due === "late" ? i.due < TODAY : f.due === "soon" ? i.due >= TODAY && i.due <= week : i.due > week)) &&
      (!f.next || (next && next <= f.next))
    );
    const total = list => money(list.reduce((sum,r) => sum+r.amount,0));
    const pick = (key,title,options) => `<select class="select" id="receipt-${key}" aria-label="${title}" data-model="ui.receiptFilters.${key}" data-live="change">
      <option value="">${title}</option>${options.map(([id,label]) => `<option value="${esc(id)}" ${id===f[key]?"selected":""}>${esc(label)}</option>`).join("")}</select>`;
    const field = (key,type,label,attrs="") => `<input class="input" id="receipt-${key}" type="${type}" aria-label="${label}" placeholder="${label}" ${attrs} data-model="ui.receiptFilters.${key}" data-live="${type==="search"?"input":"change"}" value="${esc(f[key]||"")}">`;
    const clients = [...new Map(all.map(r=>[r.i.client,r.client]))].sort((a,b)=>a[1].localeCompare(b[1]));
    const late = rows.filter(r=>r.i.due<TODAY);
    const soon = rows.filter(r=>r.i.due>=TODAY && r.i.due<=week);
    const upcoming = rows.filter(r=>r.next && r.next<=week);
    const stats = [
      ["Overdue payments",total(late),plural(late.length,"invoice")+" past due","danger","alertCircle"],
      ["Due in the next 7 days",total(soon),plural(soon.length,"invoice"),"warning","clock"],
      ["Outstanding balance",total(rows),plural(rows.length,"open invoice"),"neutral","calendar"],
      ["Upcoming reminders",upcoming.length,"Due by "+fmtDs(week),"info","mail"]
    ];
    return `<div class="page receipts-page">${pageHead("Client payments","Manage reminders and submit receipts for independent verification.",buttons("All invoices","go","#/invoices"))}
      <section class="grid g-kpi">${stats.map(([l,v,s,t,i])=>`<div class="kpi" style="min-height:0"><span class="kpi-top"><span class="kpi-ic" style="background:var(--${t==='neutral'?'surface-3':t+'-bg'});color:var(--${t==='neutral'?'text-3':t})">${ic(i,16)}</span><span class="kpi-lbl">${l}</span></span><span class="kpi-val" style="font-size:24px">${v}</span><span class="kpi-sub">${s}</span></div>`).join('')}</section>
      <section class="card">
      <div class="receipt-head">
        <h2 class="card-title">Open invoices</h2>
        <span role="status" class="receipt-count">${rows.length===all.length?all.length:rows.length+" of "+all.length}</span>
        ${Object.values(f).some(Boolean)?buttons("Clear filters","clearReceipts"):""}
      </div>
      <div class="toolbar receipt-tools">
        <label class="receipt-search">${ic("search",16)}${field("q","search","Invoice, client or consultant")}</label>
        ${pick("client","All clients",clients)}
        ${pick("state","All reminders",["On","Off","Stopped","Not set"].map(s=>[s,s]))}
        ${pick("due","All due dates",[["late","Overdue"],["soon","Today through "+fmtDs(week)],["later","After "+fmtDs(week)]])}
        <details ${f.next||f.min?"open":""}><summary class="btn btn-sm">${ic("filter",15)} More filters</summary>
          <label>Next reminder by ${field("next","date","Next reminder by")}</label>
          <label>Minimum balance ${field("min","number","Minimum balance",'min="0" step="0.01"')}</label>
        </details>
      </div>
      <div class="receipt-scroll" tabindex="0" role="region" aria-label="Open invoices"><table class="receipt-grid" aria-label="Client payments and reminders">
      <thead><tr><th>Invoice</th><th>Client / consultant</th><th>Due date</th><th class="right">Balance</th><th>Next reminder</th><th class="right">Actions</th></tr></thead>
      <tbody>${rows.map(({i,client,consultant,amount,state,next})=>`<tr>
        <td><button type="button" class="receipt-link" data-act="openInv" data-a="${esc(i.id)}">${esc(invNo(i))}</button></td><td class="receipt-client"><strong>${esc(client)}</strong><span>${esc(consultant)}</span></td>
        <td>${fmtD(i.due)} ${i.due<TODAY?badge("Overdue","danger"):""}</td>
        <td class="right receipt-balance">${money(amount)}</td><td class="receipt-next">${next?fmtD(next):state==="On"?"No upcoming dates":scheduleLabel(i)}</td>
        <td><div class="actions">${btn("Reminders",{act:"openSchedule",a:i.id,cls:"btn-sm receipt-remind",icon:"bell",aria:"Manage reminders for "+invNo(i)})}
          ${btn(BillingReview.pending("Receipt",i.id)?"In review":"Submit payment",{disabled:!!BillingReview.pending("Receipt",i.id),act:"openPayment",a:i.id,cls:"btn-sm receipt-record",aria:"Submit payment for "+invNo(i)})}</div></td>
      </tr>`).join("") || `<tr><td colspan="6">${all.length?"No matches. Clear filters to see all open invoices.":"No outstanding invoices."}</td></tr>`}</tbody></table></div></section></div>`;
  };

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
      "Request approval before scheduling a payout. Payments are simulated.",
      payable()
        .map(({ i, p }) =>
          row(
            p.vendor.name + " · " + invNo(i),
            money(p.remaining) + " remaining · Due " + fmtD(p.due),
            i.plan
              ? money(i.plan.amount) + " on " + fmtD(i.plan.date)
              : "No date selected",
            !BillingReview.payoutApproved(i)?BillingReview.vendorActions(i,p):buttons(
              i.plan ? "Reschedule" : "Schedule",
              "v2Plan",
              i.id,
              !i.plan,
            ) +
              (i.plan&&vendorAdmin()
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
    if(!BillingReview.payoutApproved(iv(id)))return toast("Request payout approval first.","warning");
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
        if(!vendorAdmin()){BillingReview.submit('Schedule',i.id,invNo(i),data);return}
        i.plan = data;
        audit("Payment scheduled · " + invNo(i) + " · " + fmtD(data.date));
      },
      vendorAdmin()?"Save schedule":"Request schedule",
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
          "Annual contract reviews",
          "Notify the internal owner on the selected date.",
          "",
          buttons("Manage contracts", "go", "#/agreements"),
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
      (vendorAdmin()?S.data.financeHistory || []:BillingReview.visible().flatMap(r=>r.history.map(h=>[h.date,r.label,h.state,h.by].join(" ? ")))).map((x) => row(x, "", "", "")).join("") +
        BillingReview.notifications()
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
  window.checkV2Batch = (list) => {
    if (!list.length) return false;
    for (const { p, d } of list) {
      if (invFor(p.id, S.ui.batch.period)) {
        toast("This period already has an invoice.", "warning");
        return false;
      }
      if (p.contract && p.contract.until < d.per.end) {
        toast("Renew the order in Directory → Contracts.", "warning");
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
          }
          render();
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
// Page-local selection. Keep table-specific bulk workflows intact.
(() => {
  function enhance(table) {
    const head = table.tHead?.rows[0];
    if (!head || head.querySelector('input[type=checkbox]') ||
        table.matches('.doc-lines,.is-lines,.pm-inv') || table.closest('[contenteditable=true]')) return;
    const rows = Array.from(table.tBodies).flatMap(body => Array.from(body.rows))
      .filter(row => !row.hidden && row.cells.length > 1 && row.cells[0].colSpan === 1);
    if (!rows.length) return;
    const batch = table.querySelector('[data-act=batchSel]');
    function add(row,label){
      const cell = batch ? row.cells[0] : document.createElement(row===head?'th':'td');
      if(!batch){
        cell.className='page-selection';
        if(row===head) cell.rowSpan=table.tHead.rows.length;
        row.prepend(cell);
      }
      const box=document.createElement('input');
      box.type='checkbox';
      box.setAttribute('aria-label',label);
      box.title=label;
      box.onclick=e=>e.stopPropagation();
      cell.prepend(box);
      return box;
    }
    const label='Select all rows on this page';
    const master=add(head,label);
    if(!batch){
      table.querySelector('colgroup')?.prepend(document.createElement('col'));
      for(const row of table.rows)
        if(row.cells.length && row.parentElement!==table.tHead && !rows.includes(row)) row.cells[0].colSpan++;
    }
    const boxes=rows.map((row,n)=>batch ? row.querySelector('[data-act=batchSel]') :
      add(row,'Select row '+(n+1)+' '+row.cells[0].textContent.trim().slice(0,60))).filter(b=>b&&!b.disabled);
    function sync(){
      const count=boxes.filter(b=>b.checked).length;
      master.disabled=!boxes.length;
      master.checked=count>0 && count===boxes.length;
      master.indeterminate=count>0 && count<boxes.length;
      master.title=count ? count+' of '+boxes.length+' selected' : label;
      boxes.forEach(b=>b.closest('tr').classList.toggle('page-selected',b.checked));
    }
    master.onchange=()=>{
      if(batch){
        const ids=boxes.filter(b=>b.checked!==master.checked).map(b=>b.dataset.a);
        const batchState=S.ui.batch;
        if(!master.checked && ids.some(id=>batchState.files[id]||batchState.rows[id]||batchState.drafts[id])){
          confirmBox('Clear selected placements?', 'This removes uploaded files and invoice drafts for the selected rows on this page.', 'Clear selection', 'danger', ()=>ACT.batchSel(ids));
        } else if(ids.length) ACT.batchSel(ids);
        return;
      }
      boxes.forEach(b=>b.checked=master.checked);
      sync();
    };
    boxes.forEach(b=>b.addEventListener('change',sync));
    sync();
  }
  function refresh(){document.querySelectorAll('table').forEach(enhance);}
  new MutationObserver(records=>{
    if(records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1 &&
      (n.matches('table,thead,tbody,tr')||n.querySelector('table'))))) refresh();
  }).observe(document.body,{childList:true,subtree:true});
  refresh();
})();
