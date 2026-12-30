/* Invoicing demo. Identities, requests and approved records share one session. */
window.BillingReview = (() => {
  const people = {
    ganesh:{name:'Ganesh',title:'Admin',init:'GA'},
    hr:{name:'Meera Rao',title:'HR',init:'MR'},
    arun:{name:'Arun Mehta',title:'Admin',init:'AM'}
  };
  const me=()=>people[S.settings.invoiceActor] || people.ganesh;
  const admin=()=>me().title==='Admin';
  const heading=()=>admin()?'Approvals':'My requests';
  const ledger=()=>S.data.billingReviews ||= [];
  const pending=(type,key)=>ledger().find(r=>r.type===type && r.key===key && r.state==='Pending');
  const directory={Client:cl,Vendor:ve,Consultant:co,Placement:pl};
  const record=r=>directory[r.target||r.type]?.(r.key);
  const blocked=message=>{toast(message,'warning');return false};
  const action=(label,act,a,primary=false)=>btn(label,{act,a,cls:'btn-sm '+(primary?'btn-primary':'')});
  function note(r,state,reason=''){
    r.state=state;
    r.history.push({state,reason,date:TODAY,by:me().name});
    const message=me().name+' · '+state+' · '+r.type+' · '+r.label+(reason?' · '+reason:'');
    (S.data.financeHistory ||= []).unshift(message);
    notify(message,state==='Rejected'?'warning':'info','#/reviews?id='+r.id);
    S.data.notifications[0].audience=state==='Pending'?'Admin':r.by;
    save();
  }
  function request(type,key,label,data={},extra={}){
    if(pending(type,key)) return blocked('This record already has a pending request.');
    const r={id:uid('RQ'),type,key,label,data,by:me().name,date:TODAY,history:[],...extra};
    ledger().unshift(r);
    note(r,'Pending');
    return r;
  }
  function submit(type,key,label,data,extra){
    if(!request(type,key,label,structuredClone(data),extra)) return false;
    S.ui.modal=null;S.ui.drawer=null;
    render();toast('Submitted for independent review.','info');
    return true;
  }
  const drafts=()=>S.data.invoiceDraftForms ||= [];
  let resumed;
  function draft(type,data){
    const label=data.name||data.fields?.legal||'Untitled '+type.toLowerCase();
    const existing=drafts().find(d=>d.id===resumed&&d.by===me().name&&d.type===type);
    const item={id:existing?.id||uid('D'),type,label,by:me().name,data:structuredClone(data)};
    if(existing)Object.assign(existing,item);else drafts().unshift(item);
    resumed=null;S.ui.drawer=null;S.ui.modal=null;save();render();
    toast('Draft saved', 'success',{label:'View drafts',fn:()=>go('#/reviews')});
  }
  ACT.saveDirectoryDraft=type=>draft(type,(type==='Client'?S.ui.drawer:S.ui.modal).f);
  ACT.resumeDirectory=id=>{
    const item=drafts().find(d=>d.id===id&&d.by===me().name);
    if(!item)return;
    if(item.type==='Client'){ACT.openClient('new');S.ui.drawer.f=structuredClone(item.data)}
    if(item.type==='Consultant'){ACT.openOnboard();S.ui.modal.f=structuredClone(item.data)}
    if(item.type==='Vendor'){window.vendorDraft=structuredClone(item.data);ACT.v2Vendor('new')}
    resumed=id;render();
  };
  function register(type,obj){
    if(resumed&&drafts().some(d=>d.id===resumed&&d.type===type&&d.by===me().name)){
      S.data.invoiceDraftForms=drafts().filter(d=>d.id!==resumed);resumed=null;
    }
    const label=type==='Placement'?consOf(obj).name+' · '+obj.id:obj.name;
    obj.submittedBy=me().name;obj.submittedOn=TODAY;
    const snapshot=structuredClone(Object.fromEntries(Object.entries(obj).filter(([k])=>['name','email','contact','address','prefix','terms','vendor','bill','pay','client','start','end','paper','recipients','poNumber','title','vendorPath','msaFile'].includes(k))));
    const r=request(type,obj.id,label,{}, {snapshot});
    if(type==='Placement') obj.reviewState=admin()?'active':'pending';
    else obj.status=admin()?'active':'pending';
    if(admin()&&r) note(r,'Approved','Created by administrator');
    return obj;
  }
  function change(type,obj,data,label){
    const keys=Object.keys(data).filter(k=>JSON.stringify(obj[k])!==JSON.stringify(data[k]));
    if(!keys.length) return blocked('No changes to submit.');
    const only=o=>Object.fromEntries(keys.map(k=>[k,o[k]??null]));
    return submit(label||type+' change',obj.id,obj.name||obj.id,only(data),{target:type,before:only(obj)});
  }
  function invoice(i){
    if(!pending('Invoice',i.id)) request('Invoice',i.id,invNo(i),{amount:invTotal(i),client:cl(i.client).name});
  }
  function canDecide(r){return admin()&&r?.state==='Pending'&&r.by!==me().name}
  function decisionAllowed(i){
    const r=pending('Invoice',i.id);
    return (admin()&&i.status==='awaiting'&&(!r||canDecide(r))) || blocked('Another administrator must review this invoice.');
  }
  function finishInvoice(i,state,reason){
    const r=pending('Invoice',i.id);
    if(r) note(r,state,reason);
  }
  function payoutApproved(i){
    return i.vendorDecision?.status==='Approved' && (!i.vendorDecision.limit || i.vendorDecision.limit>=payoutInfo(i).remaining);
  }
  ACT.askPayout=id=>{
    const i=iv(id),p=payoutInfo(i);
    if(p.payMissing||p.remaining<=0) return blocked('Check the outstanding amount and pay rate.');
    confirmBox('Request payout approval?',esc(p.vendor.name)+' · '+money(p.remaining)+' · '+esc(invNo(i)),'Submit request','primary',()=>{
      submit('Payout',id,invNo(i),{vendor:p.vendor.name,amount:p.remaining,due:p.due});
    });
  };
  function vendorActions(i,p){
    const r=pending('Payout',i.id);
    if(r) return action(canDecide(r)?'Review payout':'Pending review','reviewDetails',r.id);
    if(!payoutApproved(i)) return action(i.vendorDecision?.status==='Rejected'?'Resubmit payout':'Request approval','askPayout',i.id);
    return admin()?btn(p.partial?'Record remaining':'Record payment',{act:'openPayout',a:i.id,cls:'btn-sm payout-record'}):badge('Approved','success');
  }
  function decide(r,ok,reason=''){
    if(!canDecide(r)) return blocked('A different administrator must review this request.');
    if(!ok&&!reason.trim()) return blocked('Enter a reason for rejection.');
    const obj=record(r), i=iv(r.key), data=r.data;
    if(ok&&r.snapshot&&obj&&Object.entries(r.snapshot).some(([k,val])=>JSON.stringify(obj[k])!==JSON.stringify(val)))return blocked('Record changed after submission. Reject it for resubmission.');
    if(r.type==='Invoice'){ACT.openAudit(r.key);return}
    if(r.target){
      if(ok){
        if(!obj || Object.keys(r.before).some(k=>JSON.stringify(obj[k]??null)!==JSON.stringify(r.before[k]))) return blocked('This record changed. Reject the request and request a fresh submission.');
        Object.assign(obj,structuredClone(data));
      }
    } else if(obj){
      obj[r.type==='Placement'?'reviewState':'status']=ok?'active':'rejected';
      obj.rejectionReason=reason;
      obj.modifiedBy=me().name;obj.modifiedAt=TODAY;
    } else if(r.type==='Payout'){
      if(ok&&(!i||payoutInfo(i).remaining!==data.amount)) return blocked('The payout amount changed. Request a fresh review.');
      i.vendorDecision={status:ok?'Approved':'Rejected',limit:data.amount,date:TODAY,by:me().name};
      log(i,'Payout '+i.vendorDecision.status+' '+reason);
    } else if(ok){
      if(r.type==='Period change'){
        const period=pe(r.key);
        if(!period||periodError(period,data)||S.data.invoices.some(x=>x.period===r.key))return blocked('This period is no longer editable.');
        S.ui.modal={id:r.key,f:{...data}};ACT.savePeriod();
      } else if(r.type==='Transfer'){
        const p=pl(r.key);
        if(!p||!cl(data.client)||cl(data.client).status!=='active'||data.date<=moveMinDate(p)||p.client===data.client)return blocked('This transfer is no longer valid.');
        S.ui.modal={id:p.id,f:{...data}};ACT.saveMove();
      } else if(r.type==='Receipt'){
        if(!i||i.status!=='sent'||balance(i)!==r.balance||paymentError(data,balance(i))) return blocked('Payment details changed. Reject and resubmit the payment.');
        i.payments.push({...data,id:uid('PM'),recorded:TODAY,by:me().name});
        if(i.schedule){i.schedule.status='stopped';i.schedule.reason='payment'}
        log(i,'Payment confirmed · '+money(data.amount)+' · '+r.by);
      } else if(r.type==='Schedule'){
        if(!payoutApproved(i)||+data.amount>payoutInfo(i).remaining||data.date<TODAY) return blocked('Check payout approval, amount and date.');
        i.plan={...data};
      } else if(r.type==='Billing setup'){
        if(!cl(r.key)||needsReview(cl(r.key))||ruleError(data)) return blocked('Check the billing setup and client status.');
        S.ui.modal={type:'rule',f:structuredClone(data)};
        ACT.saveRule();
      } else if(r.type==='Cancellation'){
        if(!i||i.status!=='sent'||i.payments.length||i.payout?.paid||pending('Receipt',i.id)||pending('Payout',i.id)) return blocked('Resolve all payments before cancelling.');
        i.status='cancelled';if(i.schedule)i.schedule.status='stopped';delete i.plan;
        log(i,'Cancelled · '+data.reason);
      } else return blocked('This request cannot be applied.');
    }
    note(r,ok?'Approved':'Rejected',reason);
    render();toast(ok?'Approved':'Returned with a reason',ok?'success':'info');
    return true;
  }
  const dialog=document.createElement('dialog');
  dialog.className='v2dialog review-dialog';
  dialog.setAttribute('data-lenis-prevent','');
  document.body.append(dialog);
  const find=id=>ledger().find(r=>r.id===id);
  const text=v=>v==null||v===''?'—':typeof v==='object'?Object.entries(v).filter(([k])=>(admin()||!/bank|account|routing|remit/i.test(k))&&!['data','base64','url'].includes(k)).map(([k,x])=>(isNaN(+k)?k+' · ':'')+text(x)).join(', '):String(v).slice(0,300);
  function detail(r){
    const obj=record(r), info=r.snapshot|| (obj&&!r.target?Object.fromEntries(Object.entries(obj).filter(([k])=>['name','email','contact','address','prefix','terms','vendor','bill','pay','client','start','end','paper','recipients','poNumber','title','vendorPath','msaFile'].includes(k))):r.data);
    return Object.entries(info).map(([k,v])=>{
      if((!admin()&&/bank|account|routing/i.test(k))||k==='proof'&&r.type==='Receipt')return '';
      const value=k==='amount'?money(+v):text(v);
      return '<dt>'+esc(k.replace(/[A-Z]/g,c=>' '+c.toLowerCase()))+'</dt><dd>'+(r.before?'<del>'+esc(text(r.before[k]))+'</del> → ':'')+esc(value)+'</dd>';
    }).join('');
  }
  ACT.reviewDetails=id=>{
    const r=find(id);if(!r||(!admin()&&r.by!==me().name)) return;
    const obj=record(r),active=r.state==='Pending', allowed=canDecide(r);
    dialog.innerHTML=`<form><div class="v2head"><h2>${esc(r.label)}</h2><button class="btn btn-sm" type="button" data-close>Close</button></div>
    <div class="v2body"><strong>${esc(r.type)} · ${r.state}</strong>
    <dl class="review-fields">${detail(r)}</dl>
    ${r.type==="Receipt"&&r.data.proof?financeFiles.row("Payment proof",r.data.proof,"","",""):""}
    <h3>History</h3>${r.history.map(h=>'<p>'+esc([fmtD(h.date),h.by,h.state,h.reason].filter(Boolean).join(' · '))+'</p>').join('')}
    ${active&&!allowed?'<p>Waiting for another administrator to review.</p>':''}
    ${allowed&&r.type!=='Invoice'?'<label>Reason for rejection<textarea name="reason" rows="2" maxlength="500"></textarea></label>':''}
    <p role="alert"></p></div><div class="v2head">
    ${allowed?r.type==='Invoice'?'<button class="btn btn-primary" value="audit">Review invoice</button>':'<button class="btn" value="reject">Reject</button><button class="btn btn-primary" value="approve">Approve</button>':''}
    ${active&&r.by===me().name?'<button class="btn" value="withdraw">Withdraw request</button>':''}
    ${['Rejected','Withdrawn'].includes(r.state)&&r.by===me().name&&!pending(r.type,r.key)&&directory[r.type]&&needsReview({status:r.type==='Placement'?obj?.reviewState:obj?.status})?'<button class="btn" value="resubmit">Resubmit</button>':''}
    </div></form>`;
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const mode=e.submitter?.value,reason=e.target.elements.reason?.value.trim()||'';
      if(mode==='reject'&&!reason){dialog.querySelector('[role=alert]').textContent='Enter a reason to reject this request.';return}
      if(mode==='withdraw'&&r.state==='Pending'&&r.by===me().name){
        if(directory[r.type]) obj[r.type==='Placement'?'reviewState':'status']='rejected';
        if(r.type==='Invoice')iv(r.key).status='draft';
        note(r,'Withdrawn');render();
      } else if(mode==='resubmit'){register(r.type,obj);render()}
      else if(mode==='audit') ACT.openAudit(r.key);
      else if(['approve','reject'].includes(mode)) decide(r,mode==='approve',reason);
      dialog.close();
    };
    dialog.showModal();
  };
  let filter='Pending',category='',query='';
  const visible=()=>ledger().filter(r=>admin()||r.by===me().name);
  const delayed=r=>r.state==='Pending'&&diffDays(r.date,TODAY)>=2;
  const count=()=>visible().filter(r=>r.state==='Pending').length;
  function setup(){
    if(!S.data.billingReviews){
      for(const i of S.data.invoices.filter(i=>i.status==='awaiting')){
        ledger().push({type:'Invoice',id:uid('RQ'),key:i.id,label:invNo(i),state:'Pending',by:'Existing records',date:i.dates?.gen||TODAY,data:{client:cl(i.client).name,amount:invTotal(i)},history:[{state:'Pending',by:'Existing records',date:i.dates?.gen||TODAY}]});
      }
      for(const [kind,list] of [['Client',S.data.clients],['Consultant',S.data.consultants],['Vendor',S.data.vendors]]){
        for(const obj of list.filter(o=>o.status==='pending')) request(kind,obj.id,obj.name,{}, {by:obj.submittedBy||'Existing records'});
      }
      ledger();
    }
    for(const r of ledger()){
      if(!r.alerted&&delayed(r)){
        r.alerted=true;
        notify('Pending for at least two days ? '+r.label,'warning','#/reviews?id='+r.id);
        S.data.notifications[0].audience='Admin';
      }
    }
    META.reviews=['Invoicing',heading()];
    const item=NAV_SECTIONS.find(n=>n.id==='finance').items[0].children.find(c=>c[0]==='reviews');
    item[1]=heading()+' ('+count()+')';
  }
  const accounts=()=>Object.entries(people).map(([key,user])=>`<button type="button" class="k-acct-item" data-act="billingActor" data-a="${key}" role="menuitemradio" aria-checked="${me()===user}">${ic(me()===user?'check':'user',16)}${user.name} · ${user.title}</button>`).join('');
  ACT.billingActor=key=>{
    if(!Object.hasOwn(people,key))return;
    resumed=null;S.settings.invoiceActor=key;S.ui.acct=false;S.ui.modal=null;S.ui.drawer=null;S.ui.confirm=null;
    S.ui.inv.sel={};S.ui.menu=null;
    filter='Pending';category=query='';
    saveSession();go('#/reviews');render();
  };
  ACT.reviewFilter=v=>{filter=v;render()};
  ACT.reviewReset=()=>{category=query='';filter='All';render()};
  function results(){
    const rows=visible().filter(r=>(filter==='All'||r.state===filter)&&(!category||r.type===category)&&[r.label,r.by,r.type].join(' ').toLowerCase().includes(query.toLowerCase()));
    return rows.length?`<div class="tbl-wrap"><table class="tbl review-table"><thead><tr><th>Record</th><th>Request</th><th>Submitted by</th><th>Submitted</th><th>Status</th><th class="right">Action</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td><strong>${esc(r.label)}</strong>${r.data.amount?'<div class="small muted">'+money(r.data.amount)+'</div>':''}</td>
    <td>${esc(r.type)}</td><td>${esc(r.by)}</td><td>${fmtD(r.date)}${delayed(r)?'<div class="xs" style="color:var(--danger)">'+diffDays(r.date,TODAY)+' days waiting</div>':''}</td><td>${badge(r.state,({Approved:'success',Rejected:'danger',Pending:'warning'})[r.state]||'neutral')}</td>
    <td class="right">${action(canDecide(r)?'Review':'Details','reviewDetails',r.id,canDecide(r))}</td></tr>`).join('')}</tbody></table></div>`:
      emptyState(filter==='Pending'?'No pending requests':'No matching requests',visible().length?'Choose another status or show all requests.':admin()?'Submitted records and payments will appear here.':'Submit a record or payment to track its progress here.',action('Show all requests','reviewReset'));
  }
  VIEWS.reviews=()=>{
    const mine=drafts().filter(d=>d.by===me().name);
    const all=visible(),types=[...new Set(all.map(r=>r.type))].sort();
    return `<div class="page finance-view review-page">
      ${pageHead(heading(),admin()?'Review submitted records and payments. Another admin reviews your financial requests.':'Track your submissions, review feedback and withdraw pending requests.',action('Switch role','toggleAcct'))}
      <section class="grid g-kpi">${['Pending','Approved','Rejected','Withdrawn'].map((state,n)=>`<button class="kpi review-stat" data-act="reviewFilter" data-a="${state}" aria-pressed="${state===filter}">
        <span class="kpi-top"><span class="kpi-ic">${ic(['clock','check','alertCircle','undo'][n],16)}</span>${state}</span>
        <span class="kpi-val">${all.filter(r=>r.state===state).length}</span></button>`).join('')}</section>
      ${mine.length?'<section class="card"><div class="card-head"><h2 class="card-title">My drafts</h2></div>'+mine.map(d=>'<div class="review-tools"><strong>'+esc(d.label)+'</strong>'+d.type+action('Continue','resumeDirectory',d.id)+'</div>').join('')+'<p class="card-foot">Reattach local documents after refreshing the page.</p></section>':''}
      <section class="card"><div class="review-tools">
        <label class="search">${ic('search',16)}<input id="review-query" aria-label="Search requests" placeholder="Search records or names" value="${esc(query)}"></label>
        <select class="select" id="review-type" aria-label="Request type"><option value="">All request types</option>${types.map(t=>'<option '+(t===category?'selected':'')+'>'+esc(t)+'</option>').join('')}</select>
        ${action('Show all','reviewReset')}</div><div id="review-results">${results()}</div></section></div>`;
  };
  document.addEventListener('input',e=>{
    if(e.target.id==='review-query')query=e.target.value;
    else if(e.target.id==='review-type')category=e.target.value;
    else return;
    document.getElementById('review-results').innerHTML=results();
  });
  for(const name of ['fixHours','fixHoursCustom','fixPO','fixRate']){
    const original=ACT[name];
    ACT[name]=(id,...args)=>{
      const i=iv(id);
      if(i?.status==='awaiting'&&!decisionAllowed(i))return;
      return original(id,...args);
    };
  }
  const restricted=['openOverride','resetDataNow','applyOverride','resetData','saveReminders','openReminderSettings','saveFiscal','deletePeriods','v2Cancel','reviewVendorPayment','savePayout','openPayout','approve','returnInv','vdRemove','deleteSummary'];
  for(const name of restricted){
    const original=ACT[name];
    if(original) ACT[name]=(...args)=>admin()?original(...args):blocked('Administrator access required.');
  }
  for(const [kind,fn,get] of [['Client','toggleClient',cl],['Consultant','toggleConsultant',co]]){
    const original=ACT[fn];
    ACT[fn]=id=>{
      const obj=get(id);
      if(needsReview(obj))return;
      if(admin())return original(id);
      const status=obj.status==='active'?'inactive':'active';
      confirmBox('Request status change?',esc(obj.name)+' · '+status,'Submit request','primary',()=>change(kind,obj,{status}));
    };
  }
  ACT.directoryReview=(key,next)=>{
    const [kind,id]=key.split('|'),type=kind[0].toUpperCase()+kind.slice(1);
    const r=pending(type,id), obj=directory[type]?.(id);
    if(!obj)return;
    if(next==='pending'&&obj.status==='rejected'){
      register(type,obj);render();return;
    }
    if(r){
      ACT.reviewDetails(r.id);
      if(next==='rejected')dialog.querySelector('textarea')?.focus();
    }
  };
  function after(){
    if(S.ui.modal?.type==='audit'){
      const request=pending('Invoice',S.ui.modal.id);
      if(request&&!canDecide(request)){
        document.querySelectorAll('[data-act="approve"],[data-act="returnInv"]').forEach(b=>b.hidden=true);
        document.querySelector('.modal-foot')?.insertAdjacentHTML('afterbegin','<span class="small muted">Awaiting independent admin review</span>');
      }
    }
    if(!admin()){
      for(const name of restricted)document.querySelectorAll('[data-act="'+name+'"]').forEach(b=>b.hidden=true);
      document.querySelectorAll('[data-act="toggleClient"],[data-act="toggleConsultant"]').forEach(b=>b.textContent='Request status change');
    }
    if(!admin() && ['templates','emails'].includes(ROUTE.path)){
      document.querySelectorAll('#view button,#view input,#view textarea,#view select').forEach(el=>{el.disabled=true});
      document.querySelector('#view .page-head')?.insertAdjacentHTML('afterend','<div class="review-banner">Read only ? An administrator manages billing settings.</div>');
    }
    if(!S.ui.drawer&&!S.ui.modal&&!document.querySelector('dialog[open] .vendor-form')) resumed=null;
    if(ROUTE.path==='overview'){
      document.querySelector('#view .page-head')?.insertAdjacentHTML('afterend','<a class="review-banner" href="#/reviews">'+heading()+' · '+count()+' pending '+ic('arrowR',16)+'</a>');
    }
    if(ROUTE.path==='reviews'&&ROUTE.params.id&&ROUTE.params.id!==dialog.dataset.opened){
      dialog.dataset.opened=ROUTE.params.id;ACT.reviewDetails(ROUTE.params.id);
    }
    if(ROUTE.path!=='reviews')dialog.dataset.opened='';
  }
  function templates(){
    return '<div class="page">'+pageHead('Invoice templates','Published and draft invoice templates.')+
      '<section class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Version</th><th>Status</th></tr></thead><tbody>'+
      TB.templates.map(t=>'<tr><td>'+esc(t.name)+'</td><td>'+esc(t.version||1)+'</td><td>'+esc(t.status||'Draft')+'</td></tr>').join('')+'</tbody></table></div></section></div>';
  }
  function hrReport(){
    const items=S.data.invoices;
    return '<div class="page">'+pageHead('Invoice progress','Track invoice status and outstanding work.')+
      '<section class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Invoice</th><th>Client</th><th>Status</th><th>Payment</th></tr></thead><tbody>'+
      items.map(i=>'<tr><td>'+esc(invNo(i))+'</td><td>'+esc(cl(i.client).name)+'</td><td>'+wfBadge(i)+'</td><td>'+esc(payStatus(i)||'?')+'</td></tr>').join('')+'</tbody></table></div></section></div>';
  }
  const notifications=()=>S.data.notifications.filter(n=>!n.audience||n.audience===me().name||n.audience===me().title);
  document.addEventListener('change',e=>{
    if(e.target.id==='review-proof'&&S.ui.modal){
      const file=e.target.files[0];
      if(file&&!['application/pdf','image/jpeg','image/png'].includes(file.type)){e.target.value='';S.ui.modal.f.proof='';return blocked('Choose a PDF, JPEG or PNG.')}
      S.ui.modal.f.proof=file?financeFiles.add(file):'';
    }
  });
  ACT.askCancellation=id=>{
    const i=iv(id);
    if(i.status!=='sent'||i.payments.length)return;
    dialog.innerHTML='<form><div class="v2head"><h2>Request cancellation</h2></div><div class="v2body">'+esc(invNo(i))+'<label>Reason<textarea name="reason" required></textarea></label></div><div class="v2head"><button type="button" class="btn">Close</button><button class="btn btn-primary">Submit request</button></div></form>';
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();const reason=e.target.elements.reason.value.trim();
      if(reason && submit('Cancellation',id,invNo(i),{reason}))dialog.close();
    };
    dialog.showModal();
  };
  return {templates,draft,hrReport,notifications,me,admin,accounts,setup,after,submit,change,register,invoice,decisionAllowed,finishInvoice,payoutApproved,vendorActions,pending,visible,heading};
})();
