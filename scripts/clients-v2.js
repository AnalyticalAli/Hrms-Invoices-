/* Clients: list, detail page and billing setup. Uses the shared helpers defined in index.html. */

/* ---------- Shared ---------- */
const clientCode = c => 'CL-' + pad(+c.id.slice(1));
const clientActive = c => c.status === 'active';
function touchClient(c){ c.modifiedAt = TODAY; c.modifiedBy = protoPerson().name; }
function clientMissing(c){
  const a = [];
  if(!c.recipients.some(r => r.email)) a.push('Invoice recipient');
  if(c.po === 'required' && !c.poNumber) a.push('PO number');
  if(!c.rule) a.push('Billing setup');
  return a;
}
const needsReview = c => ['pending','rejected'].includes(c.status);
const clientStatus = c => c.status==='pending' ? badge('Pending approval','warning') : c.status==='rejected' ? badge('Rejected','danger') : clientActive(c) ? badge('Active', 'success') : badge('Inactive', 'neutral');
function submitDirectoryRecord(record){
  return Object.assign(record,{status:'pending',submittedBy:protoPerson().name,submittedOn:TODAY});
}
function reviewButtons(c,kind){
  const action=(label,next,primary=false)=>btn(label,{act:'directoryReview',a:kind+'|'+c.id,b:next,cls:'btn-xs'+(primary?' btn-primary':''),aria:label+' '+c.name});
  if(c.status==='rejected') return action('Resubmit','pending');
  return c.status==='pending' && vendorAdmin()?action('Approve','active',true)+action('Reject','rejected'):'';
}
const clientToggle = c => needsReview(c) ? reviewButtons(c,'client') : btn(clientActive(c) ? 'Deactivate' : 'Activate', { act:'toggleClient', a:c.id, cls:'btn-sm' });

/* ---------- Client list ---------- */
VIEWS.clients = function vClients(){
  const tid = 'clients', f = S.ui.cli, q = f.q.trim().toLowerCase(), status = f.status || 'all';
  let list = S.data.clients.filter(c => (status === 'all' || status === c.status) && (!q || [clientCode(c), c.name, c.prefix].join(' ').toLowerCase().includes(q)));
  const sort = DT.getSort(tid);
  if(sort){
    const key = { code:clientCode, client:c => c.name, created:c => c.createdAt, modified:c => c.modifiedAt, modifiedBy:c => c.modifiedBy, contact:c => c.contact.name || '' }[sort.id] || (c => c.name);
    list = list.slice().sort((a, b) => key(a).localeCompare(key(b)) * (sort.dir === 'desc' ? -1 : 1));
  }
  const { layout } = DT.resolve(tid);
  const cut = v => `<span class="cell-trunc" title="${esc(v)}">${esc(v)}</span>`;
  const row = c => {
    const missing = clientMissing(c), to = c.recipients.find(r => r.primary) || c.recipients[0];
    const cells = {
      code:`<span class="mono small">${clientCode(c)}</span>`,
      client:`<a class="medium cell-trunc" href="#/client?id=${c.id}" title="Open ${esc(c.name)}">${esc(c.name)}</a>`,
      created:`<span class="nowrap">${fmtD(c.createdAt)}</span>`,
      modified:`<span class="nowrap">${fmtD(c.modifiedAt)}</span>`,
      modifiedBy:cut(c.modifiedBy),
      status:clientStatus(c),
      contact:cut(c.contact.name || '—'), cycle:cut(ruleText(c.rule)), terms:cut(termsText(c)), prefix:cut(c.prefix), recipient:cut(to ? to.email : '—'),
      po:{ required:'Required', optional:'Optional' }[c.po] || 'Not required',
      placements:String(S.data.placements.filter(p => p.client === c.id && plStatus(p)[0] !== 'Ended').length),
      readiness:missing.length ? `<span title="Missing: ${esc(missing.join(', '))}">${badge('Incomplete', 'danger')}</span>` : badge('Ready', 'success'),
      actions:`<div class="actions">${clientToggle(c)}${rowMenu('cl-' + c.id, [{ label:'Open client', icon:'eye', act:'openClientPage', a:c.id }, { label:'Edit client', icon:'edit', act:'openClient', a:c.id }])}</div>`
    };
    return layout.order.filter(id => layout.visible[id] !== false).map(id => `<td data-col="${id}">${cells[id]}</td>`).join('');
  };
  const heads = layout.order.map(id => DT.th(tid, id, esc(DT.configs[tid].columns.find(c => c.id === id).label), id === 'actions' ? 'right' : '')).join('');
  return `<div class="page">
    ${pageHead('Clients', 'Companies you bill. Open a client to see its details, documents and billing calendar.', btn('Add client', { act:'openClient', a:'new', cls:'btn-primary', icon:'plus' }))}
    <section class="card">
      <div class="toolbar" style="padding-top:16px"><label class="search">${ic('search', 16)}<input type="search" id="cli-q" data-model="ui.cli.q" data-live="input" value="${esc(f.q)}" placeholder="Client name or ID" aria-label="Search clients"></label>
        ${sel('cli-status', 'ui.cli.status', status, [['all', 'All statuses'], ['pending','Pending approval'], ['rejected','Rejected'], ['active', 'Active'], ['inactive', 'Inactive']], { style:'width:auto', aria:'Filter by status' })}
        <span class="grow"></span><span class="xs muted">${plural(list.length, 'client')}</span></div>
      <div style="padding:0 20px">${DT.toolbar(tid)}</div>
      ${list.length ? `${DT.wrapOpen(tid)}<thead><tr>${heads}</tr></thead><tbody>${list.map(c => `<tr class="clickable" data-row="openClientPage" data-id="${c.id}">${row(c)}</tr>`).join('')}</tbody>${DT.wrapClose()}` : emptyState('No clients found', 'Try another search term or status.', '', 'neutral')}
    </section></div>`;
};
ACT.openClientPage = id => go('#/client?id=' + id);
ACT.toggleClient = id => {
  if(needsReview(cl(id))) return;
  const c = cl(id);
  const set = status => { c.status = status; touchClient(c); toast(`${c.name} is now ${status}`, status === 'active' ? 'success' : 'info'); };
  if(!clientActive(c)){ set('active'); render(); return; }
  const n = S.data.placements.filter(p => p.client === id && plStatus(p)[0] !== 'Ended').length;
  confirmBox(`Deactivate ${c.name}?`, `You can’t create new invoices or placements for this client while it is inactive. Existing invoices, payments and documents stay available.${n ? ` ${plural(n, 'placement')} will stay open.` : ''}`, 'Deactivate', 'danger', () => set('inactive'));
};

/* ---------- Client detail page ---------- */
const clientPeriods = id => S.data.periods.filter(p => p.client === id).sort((a, b) => b.start.localeCompare(a.start));
/* A period with an invoice, timesheet or vendor document must keep its dates. */
const periodUsed = per => S.data.invoices.some(i => i.period === per.id) || S.data.vendorDocs.some(d => d.period === per.id) || Object.keys(S.data.timesheets).some(k => k.endsWith('|' + per.id));

VIEWS.client = function vClient(){
  const c = cl(ROUTE.params.id);
  const back = `<a class="cd-back" href="#/clients">${ic('chevR', 16, 2)}Back to clients</a>`;
  if(!c) return `<div class="page">${back}<section class="card">${emptyState('Client not found', 'It may belong to another demo session.', '', 'neutral')}</section></div>`;
  const periods = clientPeriods(c.id), current = periods.find(p => p.start <= TODAY && p.end >= TODAY), next = periods.filter(p => p.start > TODAY).pop();
  const placements = S.data.placements.filter(p => p.client === c.id), invoices = S.data.invoices.filter(i => i.client === c.id).sort((a, b) => b.invDate.localeCompare(a.invDate));
  const owed = sum(invoices.filter(i => i.status === 'sent'), balance);
  const card = (title, body, action = '', cls = '') => `<section class="card ${cls}"><div class="card-head"><h2 class="card-title grow">${title}</h2>${action}</div>${body}</section>`;
  const text = v => esc(v || '—');
  const doc = financeFiles.row;

  const details = card('Client details', `<div class="card-body">${kv([
    ['Client ID', `<span class="mono">${clientCode(c)}</span>`], ['Status', clientStatus(c)],
    ['Created', fmtD(c.createdAt)], ['Modified', `${fmtD(c.modifiedAt)} by ${esc(c.modifiedBy)}`],
    ['Billing address', text(c.address)], ['Contact person', text(c.contact.name)],
    ['Contact email', text(c.contact.email)], ['Contact phone', text(c.contact.phone)]
  ])}</div>`);
  const billing = card('Billing', `<div class="card-body">${kv([
    ['Billing cycle', esc(ruleText(c.rule))], ['Payment terms', esc(termsText(c))],
    ['Current period', current ? esc(current.label) : '—'], ['Next period', next ? esc(next.label) : '—'],
    ['Invoice prefix', `<span class="mono">${esc(c.prefix)}</span>`], ['Purchase order', { required:'Required', optional:'Optional' }[c.po] || 'Not required'],
    ['Invoices go to', c.recipients.filter(r => r.email).map(r => esc(r.email)).join('<br>') || '—'], ['Outstanding balance', money(owed)]
  ])}</div>`);
  const msa = c.msa || {};
  const documents = card('Documents', `<div class="card-body cd-docs">
    ${doc('Master service agreement (MSA)', msa.file, [msa.start ? 'Effective ' + fmtD(msa.start) : '', msa.review ? 'Review ' + fmtD(msa.review) : ''].filter(Boolean).join(' · '), btn(msa.file ? 'Update' : 'Add MSA', { act:'vtAgreement', a:'/' + c.id, cls:'btn-sm', icon:'upload' }))}
    ${doc('Client purchase order (PO)' + (c.poNumber ? ' · ' + c.poNumber : ''), c.poDoc, '', btn(c.poDoc ? 'Update' : 'Add PO', { act:'openClient', a:c.id, cls:'btn-sm', icon:'upload' }), c.po === 'none' && !c.poDoc ? badge('Not required', 'neutral') : null)}
    ${placements.filter(p => p.contract?.file || p.poFile).map(p => doc('Placement PO · ' + (p.contract?.po || p.poNumber || p.id), p.contract?.file || p.poFile, p.id + ' · ' + consOf(p).name, '')).join('')}
    <p class="help">Files are kept until you reload this prototype.</p></div>`);

  const table = (heads, rows, empty) => rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<div class="card-body muted small">${empty}</div>`;
  const placed = card(`Placements <span class="muted">(${placements.length})</span>`, table(['Consultant', 'Role', 'Dates', 'Bill rate', 'Status'], placements.map(p => { const st = plStatus(p);
    return `<tr class="clickable" data-row="openPlacement" data-id="${p.id}" tabindex="0"><td><div class="cell-2"><span class="medium">${esc(consOf(p).name)}</span><span class="s">${esc(p.id)}</span></div></td><td>${text(p.title)}</td><td class="nowrap">${fmtD(p.start)} – ${fmtD(p.end)}</td><td class="tnum">${p.bill ? money(p.bill) + '/hr' : '—'}</td><td>${badge(st[0], st[1])}</td></tr>`; }), 'No consultants are placed with this client yet.'));
  const billed = card(`Invoices <span class="muted">(${invoices.length})</span>`, table(['Invoice', 'Consultant', 'Billing period', 'Due date', 'Amount', 'Status'], invoices.slice(0, 10).map(i =>
    `<tr class="clickable" data-row="openInv" data-id="${i.id}" tabindex="0"><td class="mono">${esc(invNo(i))}</td><td>${esc(consOf(pl(i.placement)).name)}</td><td class="nowrap">${text((pe(i.period) || {}).label)}</td><td class="nowrap">${fmtD(i.due)}</td><td class="tnum">${money(invTotal(i))}</td><td>${wfBadge(i)}</td></tr>`), 'No invoices yet.'),
    invoices.length ? btn('View all', { act:'clientInvoices', a:c.id, cls:'btn-sm' }) : '');

  return `<div class="page cd-page">
    ${back}
    <div class="page-head"><div class="col gap4"><div class="row wrap" style="gap:10px"><h1 class="h1">${esc(c.name)}</h1>${clientStatus(c)}${sampleTag()}</div><p class="sub">${clientCode(c)} · ${esc(ruleText(c.rule))} · ${esc(termsText(c))}</p></div>
      <div class="row wrap">${clientToggle(c)}${btn('Edit client', { act:'openClient', a:c.id, icon:'edit' })}${needsReview(c)?'':btn('Billing setup', { act:'openRule', a:c.id, cls:'btn-primary', icon:'calendar' })}</div></div>
    ${needsReview(c) ? alertBox('warning','info',c.status==='pending'?'An administrator must approve this client before billing.':'Rejected: '+esc(c.rejectionReason||'')+'. Edit the client and resubmit for approval.') : c.rule ? '' : alertBox('warning', 'calendar', '<b>Billing isn’t set up yet.</b> Choose a billing cycle to create this client’s first billing periods. You need them before you can invoice.')}
    <div class="cd-grid">${details}${billing}</div>
    ${periodSection(c, periods)}
    ${documents}${placed}${billed}
  </div>`;
};
ACT.clientInvoices = id => { Object.assign(S.ui.inv, { q:'', quick:'all', status:'', pay:'', dueFilter:'', client:id, entity:'', period:'', page:0 }); go('#/invoices'); };

function periodSection(c, periods){
  const picked = S.ui.cper.sel, free = periods.filter(p => !periodUsed(p)), chosen = free.filter(p => picked[p.id]);
  const rows = periods.map(p => {
    const s = periodState(p), used = !free.includes(p), ready = p.end < TODAY && s.pls.length > s.inv && clientActive(c), missing = Math.max(0, s.pls.length - s.ts);
    return `<tr class="${picked[p.id] && !used ? 'selected' : ''}">
      <td><input type="checkbox" id="cper-${esc(p.id)}" data-model="ui.cper.sel.${esc(p.id)}" data-live="change" ${picked[p.id] && !used ? 'checked' : ''} ${used ? 'disabled title="In use, so it can’t be deleted"' : ''} aria-label="Select ${esc(p.label)}"></td>
      <td class="medium nowrap">${esc(p.label)}</td><td class="mono small nowrap muted">${p.start} → ${p.end}</td><td class="num">${p.workdays}</td><td class="num">${hrs(p.expected)}</td>
      <td>${s.ts} of ${s.pls.length}</td><td>${p.end < TODAY && missing ? `<span class="diff">${missing}</span>` : missing}</td><td>${s.inv} of ${s.pls.length}</td><td>${s.st[0].startsWith("In progress") ? badge("In progress", "info") : badge(s.st[0], s.st[1])}</td>
      <td><div class="actions">${ready ? btn('Create invoices', { act:'startBatch', a:p.id, cls:'btn-xs btn-primary' }) : s.inv ? btn('View invoices', { act:'periodInvoices', a:p.id, cls:'btn-xs' }) : ''}${btn('Edit', { act:'openPeriod', a:p.id, cls:'btn-xs', disabled:used, title:used ? 'This period has a timesheet or invoice, so its dates are locked' : '' })}</div></td></tr>`;
  }).join('');
  return `<section class="card"><div class="card-head"><div class="col grow"><h2 class="card-title">Billing calendar</h2><span class="card-sub">Expected hours = working days (Mon–Fri) × 8 h. Public holidays are not deducted yet.</span></div>
      ${chosen.length ? btn(`Delete ${plural(chosen.length, 'period')}`, { act:'deletePeriods', a:c.id, cls:'btn-sm btn-danger', icon:'trash' }) : ''}${btn(c.rule ? 'Add periods' : 'Set up billing', { act:'openRule', a:c.id, cls:'btn-sm', icon:'plus' })}</div>
    ${periods.length ? `<div class="tbl-wrap cper" id="cper-wrap" data-keep-scroll-x><table class="tbl" style="min-width:1080px"><thead><tr><th style="width:44px"><input type="checkbox" id="cper-all" data-act="pickPeriods" data-a="${c.id}" ${free.length && chosen.length === free.length ? 'checked' : ''} ${free.length ? '' : 'disabled'} aria-label="Select all unused periods"></th><th>Billing period</th><th>Dates</th><th class="num">Working days</th><th class="num">Expected hours</th><th>Timesheets received</th><th>Timesheets missing</th><th>Invoices</th><th>Status</th><th class="right">Action</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : emptyState('No billing periods yet', 'Set up billing to create the first periods.', '', 'neutral')}</section>`;
}
ACT.pickPeriods = id => {
  const free = clientPeriods(id).filter(p => !periodUsed(p)), all = free.every(p => S.ui.cper.sel[p.id]);
  S.ui.cper.sel = all ? {} : Object.fromEntries(free.map(p => [p.id, true])); render();
};
ACT.deletePeriods = id => {
  const gone = clientPeriods(id).filter(p => S.ui.cper.sel[p.id] && !periodUsed(p));
  confirmBox(`Delete ${plural(gone.length, 'billing period')}?`, 'You can create them again from Billing setup.', 'Delete', 'danger', () => {
    S.data.periods = S.data.periods.filter(p => !gone.includes(p)); S.ui.cper.sel = {}; touchClient(cl(id)); toast(plural(gone.length, 'billing period') + ' deleted', 'info');
  });
};

/* ---------- Edit one period ---------- */
MODALS.period = m => {
  const p = pe(m.id), f = m.f, err = periodError(p, f);
  return `${head('Edit billing period', esc(cl(p.client).name))}<div class="modal-body"><div class="form-grid">
    ${field('Start date', inp('per-s', 'ui.modal.f.start', f.start, { type:'date', live:'change' }), { for:'per-s', req:true })}
    ${field('End date', inp('per-e', 'ui.modal.f.end', f.end, { type:'date', live:'change' }), { for:'per-e', req:true })}</div>
    ${err ? alertBox('danger', 'alert', esc(err)) : `<p class="help">${workdays(f.start, f.end)} working days · ${hrs(workdays(f.start, f.end) * 8)} expected</p>`}</div>
    <div class="modal-foot"><span class="grow"></span>${btn('Cancel', { act:'closeModal' })}${btn('Save period', { act:'savePeriod', cls:'btn-primary', disabled:!!err })}</div>`;
};
function periodError(p, f){
  if(!f.start || !f.end) return 'Choose a start and end date.';
  if(f.end < f.start) return 'The end date must be on or after the start date.';
  if(diffDays(f.start, f.end) > 366) return 'A billing period can’t be longer than a year.';
  const hit = clientPeriods(p.client).find(x => x.id !== p.id && x.start <= f.end && x.end >= f.start);
  return hit ? `These dates overlap ${hit.label}.` : '';
}
ACT.openPeriod = id => { const p = pe(id); openModal({ type:'period', id, f:{ start:p.start, end:p.end } }); };
ACT.savePeriod = () => {
  const { id, f } = S.ui.modal, p = pe(id); if(periodError(p, f)) return;
  if(!vendorAdmin())return BillingReview.submit('Period change',id,p.label,{start:f.start,end:f.end});
  const wd = workdays(f.start, f.end);
  Object.assign(p, { start:f.start, end:f.end, label:periodLabel(f), workdays:wd, expected:wd * 8 });
  touchClient(cl(p.client)); S.ui.modal = null; toast('Billing period updated'); render();
};

/* ---------- Billing setup ---------- */
MODAL_SIZE.rule = 'rule-modal';
const RULE_TYPES = [['weekly', 'Weekly', 'calendar'], ['biweekly', 'Biweekly', 'calendar'], ['monthly', 'Monthly', 'calendar'], ['yearly', 'Yearly', 'calendar'], ['custom', 'Custom', 'settings']];
const THIS_MONTH = TODAY.slice(0, 7);
const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); return ISO(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7); };
const isFiscal = f => f.type === 'monthly' && f.cal === 'fiscal';

function fiscalYear(cal, fy){
  let at = cal.anchor;
  return cal.weeks.map((w, i) => { const p = { start:at, end:addDays(at, w * 7 - 1), n:i + 1, fy:+fy }; at = addDays(p.end, 1); return p; });
}
/* Unsaved years start the day after the year before and use the usual 4-4-5 pattern. */
function fiscalDraft(fy){
  const saved = S.data.fiscal[fy], prev = S.data.fiscal[fy - 1];
  if(saved) return { anchor:saved.anchor, weeks:saved.weeks.join(',') };
  return { anchor:prev ? addDays(fiscalYear(prev, fy - 1)[11].end, 1) : '', weeks:'4,4,5,4,4,5,4,4,5,4,4,5' };
}
const parseWeeks = s => String(s).split(',').map(x => +x.trim());
function fiscalError(f){
  const weeks = parseWeeks(f.weeks), total = sum(weeks);
  if(!f.fyAnchor) return 'Choose the first Saturday of the fiscal year.';
  if(dow(f.fyAnchor) !== 'Sat') return `${fmtD(f.fyAnchor)} is not a Saturday.`;
  if(weeks.length !== 12 || weeks.some(w => !Number.isInteger(w) || w < 1)) return 'Enter 12 whole numbers separated by commas.';
  if(total < 51 || total > 53) return `The weeks add up to ${total}. They must add up to 51, 52 or 53.`;
  const mine = fiscalYear({ anchor:f.fyAnchor, weeks }, f.fy);
  for(const [fy, cal] of Object.entries(S.data.fiscal)){
    if(+fy === +f.fy) continue;
    const other = fiscalYear(cal, fy);
    if(mine[0].start <= other[11].end && mine[11].end >= other[0].start) return `These dates overlap the ${fy} calendar.`;
  }
  return '';
}
const fiscalSaved = f => { const c = S.data.fiscal[f.fy]; return !!c && c.anchor === f.fyAnchor && c.weeks.join() === parseWeeks(f.weeks).join(); };

function ruleFromForm(f){
  if(isFiscal(f)) return { type:'monthly', cal:'fiscal' };
  if(f.type === 'custom') return { type:'custom', day:+f.day };
  if(f.type === 'yearly') return { type:'yearly', month:+f.month.slice(5) };
  if(f.type === 'monthly') return { type:'monthly' };
  return { type:f.type, anchor:f.anchor };
}
function ruleError(f){
  if(isFiscal(f)) return fiscalError(f) || (fiscalSaved(f) ? '' : `Save the ${f.fy} calendar before saving this setup.`);
  if(f.type === 'custom' && !(Number.isInteger(+f.day) && +f.day >= 1 && +f.day <= 28)) return 'Choose a start day from 1 to 28.';
  if(['weekly', 'biweekly'].includes(f.type)) return f.anchor ? '' : 'Choose when the first period starts.';
  return /^\d{4}-\d{2}$/.test(f.month) ? '' : 'Choose a starting month.';
}
/* The periods this form would create, before comparing them with what the client already has. */
function rulePeriods(f){
  const n = +f.count || 3;
  if(isFiscal(f)){
    if(fiscalError(f)) return [];
    const cals = { ...S.data.fiscal, [f.fy]:{ anchor:f.fyAnchor, weeks:parseWeeks(f.weeks) } };
    const own = fiscalYear(cals[f.fy], f.fy);
    if(n === 12) return own;
    const all = Object.keys(cals).filter(y => +y >= +f.fy).sort().flatMap(y => fiscalYear(cals[y], y));
    const at = own.find(p => p.start <= TODAY && p.end >= TODAY) || own[0], from = all.findIndex(p => p.start === at.start);
    return all.slice(from, from + n);
  }
  if(ruleError(f)) return [];
  const out = [];
  for(let i = 0; i < n; i++){
    if(f.type === 'weekly' || f.type === 'biweekly'){ const len = f.type === 'weekly' ? 7 : 14, start = addDays(f.anchor, i * len); out.push({ start, end:addDays(start, len - 1) }); continue; }
    const step = f.type === 'yearly' ? 12 : 1, day = f.type === 'custom' ? pad(+f.day, 2) : '01';
    out.push({ start:addMonths(f.month, i * step) + '-' + day, end:addDays(addMonths(f.month, (i + 1) * step) + '-' + day, -1) });
  }
  return out;
}
/* Would this existing period also be produced by the new rule? If not, and nobody uses it, the new rule replaces it. */
function fitsRule(rule, p){
  if(rule.cal === 'fiscal') return Object.entries(S.data.fiscal).some(([fy, cal]) => fiscalYear(cal, fy).some(x => x.start === p.start && x.end === p.end));
  if(rule.type === 'weekly' || rule.type === 'biweekly'){ const len = rule.type === 'weekly' ? 7 : 14; return diffDays(p.start, p.end) === len - 1 && diffDays(rule.anchor, p.start) % len === 0; }
  const day = rule.type === 'custom' ? pad(rule.day, 2) : '01', step = rule.type === 'yearly' ? 12 : 1;
  return p.start.slice(8) === day && (step === 1 || +p.start.slice(5, 7) === rule.month) && p.end === addDays(addMonths(p.start.slice(0, 7), step) + '-' + day, -1);
}
/* Works out the result once, so the preview and Save always agree. */
function planRule(f){
  const rule = ruleFromForm(f), fresh = rulePeriods(f), have = f.client ? clientPeriods(f.client) : [], notes = new Map(), add = [], drop = new Set();
  const overlap = (a, b) => a.start <= b.end && a.end >= b.start;
  if(fresh.length) have.forEach(p => { if(!periodUsed(p) && p.end >= fresh[0].start && !fitsRule(rule, p)) drop.add(p); });
  fresh.forEach(p => {
    const hits = have.filter(x => overlap(x, p)), same = hits.find(x => x.start === p.start && x.end === p.end), used = hits.find(periodUsed);
    if(same){ drop.delete(same); notes.set(p, 'Already exists'); }
    else if(used) notes.set(p, `Skipped: overlaps ${used.label}, which is in use`);
    else { hits.forEach(x => drop.add(x)); add.push(p); }
  });
  const result = have.filter(p => !drop.has(p)).concat(add).sort((a, b) => a.start.localeCompare(b.start)), gaps = [];
  result.forEach((p, i) => { const prev = result[i - 1]; if(prev && (add.includes(p) || add.includes(prev)) && addDays(prev.end, 1) < p.start) gaps.push(`${fmtDs(addDays(prev.end, 1))} – ${fmtD(addDays(p.start, -1))}`); });
  return { rule, fresh, add, drop, notes, gaps };
}

function ruleDefaults(c){
  const r = c && c.rule, day = r && r.day || 22, type = !r ? 'monthly' : r.type === 'fiscal445' ? 'monthly' : r.type;
  let anchor = r && r.anchor || TODAY;
  if(r && r.anchor){ const len = r.type === 'weekly' ? 7 : 14; anchor = addDays(anchor, Math.max(0, Math.floor(diffDays(anchor, TODAY) / len)) * len); }
  const fy = Object.keys(S.data.fiscal).find(y => { const x = fiscalYear(S.data.fiscal[y], y); return x[0].start <= TODAY && x[11].end >= TODAY; }) || TODAY.slice(0, 4), d = fiscalDraft(+fy);
  return { type, cal:r && (r.cal === 'fiscal' || r.type === 'fiscal445') ? 'fiscal' : 'standard', day, anchor, count:'3', month:type === 'custom' ? customMonth(day) : type === 'yearly' ? TODAY.slice(0, 4) + '-' + pad(r.month || 1, 2) : THIS_MONTH, fy, fyAnchor:d.anchor, weeks:d.weeks, cfg:false };
}
/* A custom cycle that starts on the 28th is still in last month's period on the 26th. */
const customMonth = day => +TODAY.slice(8) >= +day ? THIS_MONTH : addMonths(THIS_MONTH, -1);
function ruleHooks(path, val, f){
  if(path === 'ui.modal.f.client') Object.assign(f, ruleDefaults(cl(val)));
  if(path === 'ui.modal.f.type') f.month = val === 'custom' ? customMonth(f.day) : val === 'yearly' ? TODAY.slice(0, 4) + '-01' : THIS_MONTH;
  if(path === 'ui.modal.f.fy'){ const d = fiscalDraft(+val); Object.assign(f, { fyAnchor:d.anchor, weeks:d.weeks, cfg:!S.data.fiscal[val] }); }
}
ACT.openRule = id => id && needsReview(cl(id)) ? toast('Client approval required','warning') : openModal({ type:'rule', f:{ client:id || '', ...ruleDefaults(id ? cl(id) : null) } });

MODALS.rule = function mRule(m){
  const f = m.f, plan = planRule(f), err = ruleError(f), fiscal = isFiscal(f), name = RULE_TYPES.find(t => t[0] === f.type)[1];
  const count = sel('rl-n', 'ui.modal.f.count', f.count, [['3', 'Next 3'], ['6', 'Next 6'], ['12', fiscal ? 'Full year' : 'Next 12']], { style:'width:auto' });
  const month = `<div class="field"><label for="rl-m">Starting month</label><div class="row wrap">${inp('rl-m', 'ui.modal.f.month', f.month, { type:'month', live:'change' })}${btn('Last month', { act:'setModel', a:'ui.modal.f.month', b:addMonths(THIS_MONTH, -1) })}${btn('This month', { act:'setModel', a:'ui.modal.f.month', b:THIS_MONTH })}</div></div>`;
  const calErr = fiscal ? fiscalError(f) : '', ready = fiscal && fiscalSaved(f);
  const inputs = fiscal ? `<div class="rl-fiscal">
      <div class="row wrap"><label for="rl-fy">Fiscal year</label>${sel('rl-fy', 'ui.modal.f.fy', f.fy, [-1, 0, 1, 2].map(n => String(+TODAY.slice(0, 4) + n)), { style:'width:auto' })}<label for="rl-n">Periods</label>${count}
        ${badge(ready ? `${f.fy} calendar ready` : `${f.fy} calendar not saved`, ready ? 'success' : 'warning')}<span class="grow"></span>${btn(f.cfg ? 'Hide calendar' : 'Edit calendar', { act:'ruleCfg', cls:'btn-sm' })}</div>
      ${f.cfg ? `<div class="form-grid">${field('Year starts on (Saturday)', inp('rl-fa', 'ui.modal.f.fyAnchor', f.fyAnchor, { type:'date', live:'change' }), { for:'rl-fa' })}${field('Weeks in each of the 12 periods', inp('rl-fw', 'ui.modal.f.weeks', f.weeks, { live:'change' }), { for:'rl-fw', help:'51 to 53 weeks in total' })}</div>
        ${calErr ? `<span class="err">${ic('alertCircle', 13, 2)}${esc(calErr)}</span>` : ''}
        <div class="row wrap"><span class="help grow">Shared by every client on the company fiscal calendar. Existing billing periods don’t change.</span>${btn(`Save ${f.fy} calendar`, { act:'saveFiscal', cls:'btn-sm btn-primary', disabled:!!calErr || ready })}</div>` : ''}
    </div>`
    : `<div class="rl-when">${f.type === 'weekly' || f.type === 'biweekly' ? field('First period starts', inp('rl-a', 'ui.modal.f.anchor', f.anchor, { type:'date', live:'change' }), { for:'rl-a' }) : month}
      ${f.type === 'custom' ? field('Starts on day', inp('rl-d', 'ui.modal.f.day', f.day, { type:'number', min:1, max:28, live:'change' }), { for:'rl-d' }) : ''}${field('Periods', count, { for:'rl-n' })}</div>`;
  const label = (p, i) => i === 0 ? (p.start <= TODAY && p.end >= TODAY ? 'This period' : 'First period') : i === 1 ? 'Next period' : i === 2 ? 'Following period' : 'Period ' + (i + 1);
  const range = p => `${fmtDs(p.start)}${p.start.slice(0, 4) !== p.end.slice(0, 4) ? ' ' + p.start.slice(0, 4) : ''} – ${fmtD(p.end)}`;
  const short = fiscal && plan.fresh.length && plan.fresh.length < +f.count ? `Only ${plural(plan.fresh.length, 'period')} left in fiscal ${f.fy}. Save the ${+f.fy + 1} calendar to plan further ahead.` : '';
  const warn = f.client && plan.gaps.length ? `These dates won’t be in any billing period: ${plan.gaps.join('; ')}. To cover them, save and then edit the start date of the next period.` : '';
  return `${head('Billing setup', 'Choose a cycle once. Saving creates the billing periods shown below.')}
  <div class="modal-body">
    ${field('Client', sel('rl-c', 'ui.modal.f.client', f.client, [['', 'Select a client'], ...S.data.clients.map(c => [c.id, c.name])]), { for:'rl-c', req:true })}
    <div class="field"><span class="lbl-txt" id="rl-fq">Frequency <span class="req" aria-hidden="true">*</span></span><div class="radio-cards rl-types" role="radiogroup" aria-labelledby="rl-fq">${RULE_TYPES.map(([v, l, icon]) => `<label class="radio-card"><input type="radio" id="rl-t-${v}" name="rl-t" value="${v}" data-model="ui.modal.f.type" data-live="change" ${f.type === v ? 'checked' : ''}>${ic(icon, 16)}<span class="medium">${l}</span></label>`).join('')}</div></div>
    ${f.type === 'monthly' ? `<div class="rl-cal" role="group" aria-label="Monthly calendar">${[['standard', 'Standard (1st – last day)'], ['fiscal', 'Company fiscal calendar (Sat–Fri)']].map(([v, l]) => `<button type="button" class="btn ${f.cal === v ? 'is-on' : ''}" aria-pressed="${f.cal === v}" data-act="setModel" data-a="ui.modal.f.cal" data-b="${v}">${l}</button>`).join('')}</div>` : ''}
    ${inputs}
    <div class="rl-next" aria-live="polite"><div class="row"><h3 class="grow">Next billing periods</h3><span class="rl-tag">${name}</span></div>
      ${plan.fresh.length ? `<div class="rl-periods">${plan.fresh.map((p, i) => `<div><span class="muted">${label(p, i)}</span><b>${range(p)}</b>${plan.notes.has(p) ? `<span class="muted">${esc(plan.notes.get(p))}</span>` : ''}</div>`).join('')}</div>` : '<p class="muted small">Complete the fields above to see the dates.</p>'}</div>
    ${err && !(f.cfg && calErr) ? alertBox('warning', 'alert', esc(err)) : ''}
    ${short ? `<p class="help">${esc(short)}</p>` : ''}
    ${f.client && plan.drop.size ? `<p class="help">${plural(plan.drop.size, 'unused period')} from the current setup will be replaced. Periods with timesheets or invoices stay as they are.</p>` : ''}
    ${warn ? alertBox('warning', 'alert', esc(warn)) : ''}
  </div>
  <div class="modal-foot"><span class="grow"></span>${btn('Cancel', { act:'closeModal' })}${btn('Save billing setup', { act:'saveRule', cls:'btn-primary', disabled:!f.client || !!err })}</div>`;
};
ACT.ruleCfg = () => { const f = S.ui.modal.f; f.cfg = !f.cfg; render(); };
ACT.saveFiscal = () => {
  const f = S.ui.modal.f; if(fiscalError(f)) return;
  S.data.fiscal[f.fy] = { anchor:f.fyAnchor, weeks:parseWeeks(f.weeks) }; f.cfg = false; toast(`${f.fy} fiscal calendar saved`); render();
};
ACT.saveRule = () => {
  const f = S.ui.modal.f, c = cl(f.client); if(c && needsReview(c)) return toast('Client approval required','warning'); if(!c || ruleError(f)) return;
  if(!vendorAdmin()) return BillingReview.submit('Billing setup',c.id,c.name,structuredClone(f));
  const { rule, add, drop } = planRule(f);
  c.rule = rule;
  S.data.periods = S.data.periods.filter(p => !drop.has(p));
  add.forEach(p => {
    const wd = workdays(p.start, p.end); let id = c.id + ':' + p.start; if(pe(id)) id += ':' + uid('p');
    S.data.periods.push({ id, client:c.id, start:p.start, end:p.end, label:periodLabel(p, rule), workdays:wd, expected:wd * 8 });
  });
  touchClient(c); S.ui.cper.sel = {}; S.ui.modal = null;
  toast(`Billing setup saved for ${c.name}. ${add.length ? plural(add.length, 'period') + ' created.' : 'No new periods were needed.'}`); render();
};
