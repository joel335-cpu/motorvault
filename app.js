import {readAll, save, remove, replace} from './db.js';
import {types, sections, pounds, miles, ukDate, today, daysTo, titleOf, totalCost, leaseMileage} from './model.js';
import {exportBackup, importBackup, validateField, allowedFile} from './backup.js';

const app = document.querySelector('#app');
const nav = document.querySelector('#nav');
const dialog = document.querySelector('#dialog');
const message = document.querySelector('#message');
const tabs = [
  ['dashboard','Overview','◈'], ['garage','Garage','⬡'], ['maintenance','Maintenance','◷'],
  ['projects','Projects','◇'], ['costs','Costs','£'], ['settings','Settings','⚙']
];
let records = [];
let vehicleFilter = '';
let objectURLs = [];
let dialogURLs = [];
let noticeTimer;
let busy = false;

const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const vehicles = () => records.filter(record => record.type === 'vehicle').sort((a,b) => titleOf(a).localeCompare(titleOf(b)));
const vehicleOf = record => records.find(item => item.id === record.vehicleId);
const button = (label, action, value='', className='quiet') =>
  `<button type="button" class="${className}" data-action="${action}" data-value="${escape(value)}">${escape(label)}</button>`;
const empty = text => `<div class="empty">${escape(text)}</div>`;
const link = (page, label) => `<a class="text-link" href="#${page}">${escape(label)}</a>`;
const icon = symbol => `<span class="symbol" aria-hidden="true">${symbol}</span>`;

function notify(text) {
  clearTimeout(noticeTimer);
  message.textContent = text;
  noticeTimer = setTimeout(() => { message.textContent = ''; }, 5000);
}

function fileURL(file, list=objectURLs) {
  const url = URL.createObjectURL(file.blob);
  list.push(url);
  return url;
}

function release(list) {
  list.splice(0).forEach(url => URL.revokeObjectURL(url));
}

function photo(file, label, list=objectURLs) {
  return `<figure><a href="${fileURL(file,list)}" target="_blank" rel="noopener"><img loading="lazy" src="${fileURL(file,list)}" alt="${escape(label)}"></a><figcaption>${escape(label)}</figcaption></figure>`;
}

function attachments(record) {
  return (record.files?.receipt || []).map(file =>
    `<a class="file-link" href="${fileURL(file)}" download="${escape(file.name)}">↓ ${escape(file.name)}</a>`).join('');
}

function dueStatus(record) {
  if (record.done) return ['Completed','complete'];
  const days = daysTo(record.date);
  if (days < 0) return [`${-days}d overdue`,'urgent'];
  if (days === 0) return ['Due today','urgent'];
  return [`In ${days}d`, days <= 30 ? 'soon' : ''];
}

function badge(label, tone='') {
  return `<span class="badge ${tone}">${escape(label)}</span>`;
}

function meta(...values) {
  return `<p class="meta">${values.filter(value=>value !== '' && value != null).map(escape).join(' · ')}</p>`;
}

function dueRow(record) {
  return `<div class="due-row">${icon('◷')}<div><strong>${escape(record.category)}</strong>
    ${meta(titleOf(vehicleOf(record) || {title:'Vehicle'}), ukDate(record.date))}</div>
    ${badge(...dueStatus(record))} ${button('Edit','edit',record.id,'text-link')}</div>`;
}

function metric(label,value,description,symbol) {
  return `<article class="metric card"><div>${icon(symbol)}<span>${label}</span></div><strong>${value}</strong><small>${description}</small></article>`;
}

function dashboard() {
  const fleet = vehicles();
  const lead = fleet.find(vehicle => vehicle.id === vehicleFilter) || fleet[0];
  const cover = lead?.files?.cover?.[0];
  const due = records.filter(record=>record.type === 'due' && !record.done).sort((a,b)=>a.date.localeCompare(b.date));
  const pending = records.filter(record=>record.type === 'modification' && !record.done).length;
  const month = today().slice(0,7);
  return `<section class="hero" style="${cover ? `--hero-image:url('${fileURL(cover)}')` : ''}">
    <div class="hero-content"><h1>Garage overview</h1>
    <p>${lead ? escape(titleOf(lead)) + ' · ' + escape(miles(lead.mileage)) : 'Manage your vehicles, maintenance and costs in one place.'}</p>
    ${fleet.length ? link('garage','Open garage') : button('＋ Add a vehicle','new','vehicle','primary')}</div></section>
    <div class="metrics">
    ${metric('Vehicles',fleet.length,'In your garage','⬡')}
    ${metric('Due in 30 days',due.filter(record=>daysTo(record.date)<=30).length,'Includes overdue items','◷')}
    ${metric('Open projects',pending,'Planned modifications','◇')}
    ${metric('Spent this month',pounds(totalCost(records.filter(record=>record.date?.startsWith(month)))),'Logged ownership costs','£')}
    </div>
    <div class="dashboard-grid"><section class="card panel"><div class="panel-head"><div><h2>Upcoming maintenance</h2><p>MOT, tax, insurance and service dates</p></div>${link('maintenance','View all')}</div>
      ${due.length ? due.slice(0,4).map(dueRow).join('') : empty('No upcoming due dates. Add one in Maintenance to see it here.')}
      </section>
    <section class="card panel"><div class="panel-head"><div><h2>Your garage</h2><p>${fleet.length ? `${fleet.length} vehicle${fleet.length===1?'':'s'}` : 'Start with your first vehicle'}</p></div>${link('garage','View garage')}</div>
    ${fleet.length ? fleet.slice(0,3).map(vehicle=>`<div class="due-row">${icon('⬡')}<div><strong>${escape(titleOf(vehicle))}</strong>${meta(vehicle.registration, miles(vehicle.mileage))}</div>${button('Edit','edit',vehicle.id,'text-link')}</div>`).join('') : empty('Add a vehicle to track its mileage, photos and ownership records.')}</section></div>`;
}

function summary(record) {
  const cash = name => record[name] === '' ? '' : pounds(record[name]);
  switch (record.type) {
    case 'vehicle':
      return meta(record.registration,record.year,miles(record.mileage),record.engine,record.fuel,record.transmission,record.colour);
    case 'due':
      return meta(ukDate(record.date)) + badge(...dueStatus(record));
    case 'service':
      return meta(ukDate(record.date),record.mileage === '' ? '' : miles(record.mileage),record.provider,cash('amount'));
    case 'modification':
      return meta(cash('budget') && `Budget ${cash('budget')}`);
    case 'part':
      return meta(cash('amount')) + (record.link ? `<a class="file-link" href="${escape(record.link)}" target="_blank" rel="noopener noreferrer">Product page</a>` : '');
    case 'saving': {
      const percent = Math.floor(Math.min(100,Number(record.saved)/Number(record.target)*100));
      return `<div class="progress"><progress max="100" value="${percent}" aria-label="Savings progress"></progress>${percent}%</div>${meta(`${cash('saved')} saved of ${cash('target')}`)}`;
    }
    case 'expense':
      return meta(record.category,ukDate(record.date),cash('amount'));
    case 'lease': {
      const calculation = leaseMileage(record,vehicleOf(record));
      return `${meta(ukDate(record.date) + ' to ' + ukDate(calculation.end), `${record.term} months`)}
      ${meta(`${cash('payment')} per month`,cash('deposit') && `${cash('deposit')} initial payment`)}
      ${meta(`${miles(record.allowance)} per year`,`${miles(calculation.allowance)} total allowance`,`${miles(calculation.allowanceToDate)} allowance to date`)}
      ${meta(calculation.used == null ? 'Set the vehicle odometer to calculate mileage' : `${miles(calculation.used)} used`,
        calculation.excess == null ? '' : `${miles(calculation.excess)} over full allowance`,
        calculation.charge == null ? '' : `${pounds(calculation.charge)} estimated excess charge`)}`;
    }
    case 'gallery':
      return meta(ukDate(record.date));
    case 'checklist':
      return meta(record.category);
  }
}

function recordCard(record) {
  const files = record.files || {};
  const checked = ['modification','part','checklist','due'].includes(record.type);
  const checkbox = checked ? `<label class="toggle"><input type="checkbox" data-toggle="${escape(record.id)}" ${record.done?'checked':''}> ${record.type==='part'?'Purchased':'Completed'}</label>` : '';
  const gallery = record.type === 'gallery' ? `<div class="photos">
    ${files.before?.[0] ? photo(files.before[0],'Before') : ''}
    ${files.after?.[0] ? photo(files.after[0],'After') : ''}
    ${(files.photos || []).map(file=>photo(file,file.name)).join('')}</div>` : '';
  return `<article class="card record">${files.cover?.[0] ? `<img class="vehicle-cover" src="${fileURL(files.cover[0])}" alt="${escape(titleOf(record))}">` : record.type==='vehicle' ? '<div class="vehicle-cover default-cover"></div>' : ''}
    <div class="record-body"><div class="record-head"><div><h3>${escape(titleOf(record))}</h3>
    ${record.type !== 'vehicle' ? meta(titleOf(vehicleOf(record) || {title:'Vehicle'})) : ''}</div>
    ${button('Edit','edit',record.id,'text-link')}</div>
    ${summary(record)}${record.notes ? `<p class="notes">${escape(record.notes)}</p>` : ''}
    ${gallery}${attachments(record)}${checkbox}</div></article>`;
}

function filters() {
  return `<label class="filter">Vehicle <select id="filter"><option value="">All vehicles</option>${vehicles().map(vehicle=>
    `<option value="${escape(vehicle.id)}" ${vehicleFilter===vehicle.id?'selected':''}>${escape(titleOf(vehicle))}</option>`).join('')}</select></label>`;
}

const subtitles = {
  garage:'Vehicle profiles and before-and-after photos.',
  maintenance:'Track due dates, service history and seasonal checklists.',
  projects:'Plan modifications, save parts and work towards savings goals.',
  costs:'Track ownership spending and lease mileage.'
};

function section(page) {
  const selected = records.filter(record=>!vehicleFilter || (record.type==='vehicle' ? record.id : record.vehicleId)===vehicleFilter);
  const heading = tabs.find(([key])=>key===page)[1];
  return `<div class="page-head"><div><h1>${heading}</h1><p>${subtitles[page]}</p></div>${vehicles().length ? filters() : ''}</div>
  ${page === 'maintenance' ? '<p class="info">Due-date reminders appear here and on the dashboard when you open MotorVault. MotorVault does not send push notifications.</p>' : ''}
  ${page === 'costs' ? `<p class="info"><strong>${pounds(totalCost(selected))}</strong> logged expenditure. Includes service costs and expenses. Log lease payments as expenses to count them here.</p>` : ''}
  ${sections[page].map(type=>{
    const matching = selected.filter(record=>record.type===type).sort((a,b)=>
      type==='due' ? Number(a.done)-Number(b.done) || a.date.localeCompare(b.date) :
        (b.date || '').localeCompare(a.date || '') || titleOf(a).localeCompare(titleOf(b)));
    return `<section class="record-section"><div class="panel-head"><h2>${type==='vehicle'?'Vehicles':types[type].plural}</h2>
      ${button(`＋ ${types[type].label}`,'new',type)}</div>
      ${matching.length ? `<div class="record-grid">${matching.map(recordCard).join('')}</div>` : empty(`No ${type==='vehicle'?'vehicles':types[type].plural.toLowerCase()} yet.`)}
      </section>`;
  }).join('')}`;
}

function settings() {
  return `<div class="page-head"><div><h1>Settings</h1><p>Manage your MotorVault data.</p></div></div>
  <section class="card panel settings"><h2>Backup and restore</h2>
    <p>Your records, photos and receipts live in this browser or installed app. Export a backup before clearing website data or switching devices.</p>
    <div class="actions">${button('Export backup','export','','primary')}${button('Restore backup','restore')}</div>
    <input type="file" id="backup-input" accept=".json,application/json" hidden>
    <p class="meta">Restoring replaces all records here with the selected backup, including its attachments.</p></section>
  <section class="card panel settings"><h2>Offline and reminders</h2><p>After MotorVault finishes loading online, it can open offline on this device. External product links require internet access.</p>
  <p>Due-date reminders are shown inside MotorVault. There are no push notifications.</p></section>`;
}

function render() {
  release(objectURLs);
  if (vehicleFilter && !vehicles().some(vehicle=>vehicle.id===vehicleFilter)) vehicleFilter='';
  const page = tabs.some(([id])=>id===location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
  nav.innerHTML = tabs.map(([id,label,symbol])=>`<a href="#${id}" ${page===id?'aria-current="page"':''}>${icon(symbol)}<span>${label}</span></a>`).join('');
  app.innerHTML = page==='dashboard' ? dashboard() : page==='settings' ? settings() : section(page);
}

function fieldHTML(field, record) {
  const id = `field-${field.name}`;
  const value = record[field.name] ?? '';
  const required = field.required?'required':'';
  if (field.kind==='checkbox') return `<label class="toggle"><input type="checkbox" name="${field.name}" ${value?'checked':''}> ${record.type==='part'?'Purchased':field.label}</label>`;
  if (field.kind==='files') return `<div class="field"><label for="${id}">${field.label}</label><input id="${id}" type="file" name="${field.name}" accept="${field.accept}" ${field.multiple?'multiple':''}>
    ${(record.files?.[field.name] || []).map((file,index)=>`<label class="toggle"><input type="checkbox" name="remove-${field.name}" value="${index}"> Remove ${escape(file.name)}</label>`).join('')}</div>`;
  let control;
  if (field.kind==='textarea') control = `<textarea id="${id}" name="${field.name}" rows="3">${escape(value)}</textarea>`;
  else if (field.kind==='select') control = `<select id="${id}" name="${field.name}">${field.options.map(option=>
    `<option ${option===value?'selected':''}>${escape(option)}</option>`).join('')}</select>`;
  else control = `<input id="${id}" type="${field.kind}" name="${field.name}" value="${escape(value)}" ${required}
    ${field.kind==='number'?`min="${field.name==='target'?'0.01':field.name==='term'?'1':'0'}" step="${field.step}"`:''}>`;
  return `<div class="field"><label for="${id}">${field.label}${required?' <span aria-hidden="true">*</span>':''}</label>${control}</div>`;
}

function openDialog(contents) {
  release(dialogURLs);
  dialog.innerHTML = contents;
  if (!dialog.open) dialog.showModal();
}

const close = () => button('Close','close','','quiet');
const heading = title => `<div class="panel-head"><h2 id="dialog-title">${title}</h2>${close()}</div>`;

function editor(type, existing) {
  if (type !== 'vehicle' && !vehicles().length) {
    openDialog(`${heading('Add a vehicle first')}<p>Every record belongs to a vehicle.</p>${button('＋ Add a vehicle','new','vehicle','primary')}`);
    return;
  }
  const record = existing || {type, date:['service','expense','lease'].includes(type)?today():'', vehicleId:vehicleFilter || vehicles()[0]?.id};
  openDialog(`${heading(`${existing?'Edit':'Add'} ${types[type].label.toLowerCase()}`)}
    <form id="editor">
    ${type==='vehicle'?'':`<div class="field"><label for="record-vehicle">Vehicle</label><select name="vehicleId" id="record-vehicle" required>${
      vehicles().map(vehicle=>`<option value="${escape(vehicle.id)}" ${vehicle.id===record.vehicleId?'selected':''}>${escape(titleOf(vehicle))}</option>`).join('')}</select></div>`}
    ${types[type].fields.map(field=>fieldHTML(field,record)).join('')}
    <p class="error" role="alert"></p>
    <div class="actions"><button class="primary" type="submit">Save ${types[type].label.toLowerCase()}</button>
    ${existing?button('Delete','delete',existing.id,'danger'):''}</div></form>`);
  dialog.querySelector('form').addEventListener('submit',async event=>{
    event.preventDefault();
    const form = event.currentTarget;
    if (busy) return;
    const data = new FormData(form);
    const next = {id:existing?.id || crypto.randomUUID(), type, files:{}};
    if (type!=='vehicle') next.vehicleId=data.get('vehicleId');
    try {
      for (const field of types[type].fields) {
        if (field.kind==='files') {
          const added = data.getAll(field.name).filter(file=>file.name);
          if (added.some(file=>!allowedFile(file.type,field.accept))) throw new Error(`Choose supported files for ${field.label}.`);
          const removed = data.getAll(`remove-${field.name}`);
          const kept = (record.files?.[field.name] || []).filter((_,index)=>!removed.includes(String(index)));
          const incoming = added.map(blob=>({name:blob.name,blob}));
          next.files[field.name] = field.multiple || !incoming.length ? [...kept,...incoming] : incoming;
        } else {
          const value = field.kind==='checkbox' ? data.has(field.name) : data.get(field.name).trim();
          if (!validateField(field,value)) throw new Error(`Check the value for ${field.label}.`);
          next[field.name]=value;
        }
      }
      await commit(()=>save(next), 'Record saved.');
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
    }
  });
}

let channel;
if ('BroadcastChannel' in globalThis) {
  channel = new BroadcastChannel('motorvault-updates');
  channel.addEventListener('message',()=>readAll().then(next=>{records=next;render();}).catch(()=>notify('Could not refresh records.')));
}

async function commit(operation, success) {
  if (busy) return;
  busy = true;
  try {
    await operation();
    records = await readAll();
    dialog.close();
    render();
    channel?.postMessage('refresh');
    notify(success);
  } finally {
    busy = false;
  }
}

async function actions(event) {
  const element = event.target.closest('[data-action]');
  if (!element || busy) return;
  const {action,value} = element.dataset;
  const record = records.find(item=>item.id===value);
  try {
    if (action==='new') editor(value);
    if (action==='close') dialog.close();
    if (action==='edit' && record) editor(record.type,record);
    if (action==='delete' && record) {
      openDialog(`${heading('Delete record?')}<p>${escape(titleOf(record))} will be removed.${record.type==='vehicle'?' Its records and attachments will also be deleted.':''}</p>
        ${button('Delete permanently','confirm-delete',record.id,'danger')}`);
    }
    if (action==='confirm-delete' && record) await commit(()=>remove(record),'Record deleted.');
    if (action==='restore') document.querySelector('#backup-input').click();
    if (action==='export') {
      busy = true;
      try {
        const blob = await exportBackup(await readAll());
        const anchor = document.createElement('a');
        anchor.href = URL.createObjectURL(blob);
        anchor.download = `MotorVault-${today()}.json`;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(()=>URL.revokeObjectURL(anchor.href),60000);
        notify('Backup ready.');
      } finally { busy = false; }
    }
  } catch (error) {
    notify(error.message || 'Something went wrong.');
  }
}

document.addEventListener('click',actions);
document.querySelector('#quick-add').addEventListener('click',()=>{
  if (!busy) openDialog(`${heading('Add record')}<div class="record-picker">${Object.entries(types).map(([type,config])=>button(config.label,'new',type)).join('')}</div>`);
});
dialog.addEventListener('close',()=>release(dialogURLs));
window.addEventListener('hashchange',()=>{render();app.focus();});
app.addEventListener('change',async event=>{
  const input = event.target;
  if (input.id==='filter') {vehicleFilter=input.value; render(); return;}
  if (input.dataset.toggle) {
    const record=records.find(item=>item.id===input.dataset.toggle);
    if (!record || busy) {render();return;}
    try {await commit(()=>save({...record,done:input.checked}),'Record updated.');}
    catch {render();notify('Could not update the record.');}
  }
  if (input.id==='backup-input' && input.files.length && !busy) {
    const file=input.files[0];
    input.value='';
    busy = true;
    try {
      const imported=await importBackup(file);
      openDialog(`${heading('Replace current records?')}<p>Restore ${imported.length} record${imported.length===1?'':'s'} and all included attachments from this backup?</p>
        <button class="danger" id="confirm-restore">Replace and restore</button>`);
      dialog.querySelector('#confirm-restore').addEventListener('click',async()=>{
        try {await commit(()=>replace(imported),'Backup restored.');}
        catch {notify('Restore failed. Existing records are still available.');}
      });
    } catch (error) {notify(error.message);}
    finally {busy=false;}
  }
});

try {
  records=await readAll();
  render();
} catch {
  app.innerHTML='<p class="info">MotorVault could not open local storage. Reload and check that browser storage is available.</p>';
  document.querySelector('#quick-add').disabled=true;
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>notify('Offline setup failed. Reload while online to try again.'));
}
