const text = (name, label, required = false) => ({name, label, required, kind: 'text'});
const number = (name, label, step = '1', required = false) => ({name, label, step, required, kind: 'number'});
const money = (name, label, required = false) => number(name, label, '0.01', required);
const date = (name, label, required = false) => ({name, label, required, kind: 'date'});
const select = (name, label, options) => ({name, label, options, required: true, kind: 'select'});
const notes = {name:'notes', label:'Notes', kind:'textarea'};
const done = {name:'done', label:'Completed', kind:'checkbox'};
const receipt = {name:'receipt', label:'Photo or PDF receipts', kind:'files', accept:'image/*,application/pdf', multiple:true};
const photo = (name, label) => ({name, label, kind:'files', accept:'image/*'});
const title = text('title', 'Title', true);

export const types = {
  vehicle: {label:'Vehicle', plural:'Garage', fields:[
    text('make','Make',true), text('model','Model',true), text('registration','Registration'),
    number('year','Year'), number('mileage','Odometer (mi)'), text('engine','Engine or motor'),
    text('fuel','Fuel or powertrain'), text('transmission','Transmission'), text('colour','Colour'),
    photo('cover','Cover photograph'), notes
  ]},
  due: {label:'Due date', plural:'Due dates', fields:[
    select('category','Type',['MOT','Road tax','Insurance','Service','Other']), date('date','Due date',true), done, notes
  ]},
  service: {label:'Service record', plural:'Service history', fields:[
    title, date('date','Service date',true), number('mileage','Odometer (mi)'), text('provider','Garage or provider'),
    money('amount','Cost (£)'), receipt, notes
  ]},
  modification: {label:'Modification', plural:'Modifications', fields:[title, money('budget','Budget (£)'), done, notes]},
  part: {label:'Part', plural:'Parts wishlist', fields:[
    title, money('amount','Price (£)'), {name:'link',label:'Product URL',kind:'url'}, done, notes
  ]},
  saving: {label:'Savings goal', plural:'Savings goals', fields:[
    title, money('target','Target (£)',true), money('saved','Saved so far (£)',true), notes
  ]},
  expense: {label:'Expense', plural:'Expenses', fields:[
    title, select('category','Category',['Fuel / charging','Insurance','Road tax','MOT','Repairs','Parts','Lease payment','Parking','Purchase','Other']),
    date('date','Payment date',true), money('amount','Amount (£)',true), receipt, notes
  ]},
  lease: {label:'Lease', plural:'Leases', fields:[
    title, date('date','Start date',true), number('term','Term (months)','1',true),
    money('payment','Monthly payment (£)',true), money('deposit','Initial payment (£)'),
    number('startMileage','Odometer at start (mi)','1',true),
    number('allowance','Annual mileage allowance (mi)','1',true),
    money('rate','Excess rate (£ per mile)',true), receipt, notes
  ]},
  gallery: {label:'Photo entry', plural:'Photo gallery', fields:[
    title, date('date','Photo date'), photo('before','Before photo'), photo('after','After photo'),
    {name:'photos',label:'Gallery photos',kind:'files',accept:'image/*',multiple:true}, notes
  ]},
  checklist: {label:'Checklist item', plural:'Seasonal checklists', fields:[
    title, select('category','Checklist',['Winter storage','Spring recommissioning']), done, notes
  ]}
};

export const sections = {
  garage: ['vehicle','gallery'],
  maintenance: ['due','service','checklist'],
  projects: ['modification','part','saving'],
  costs: ['expense','lease']
};

const currency = new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
const integer = new Intl.NumberFormat('en-GB');
export const pounds = value => currency.format(Number(value) || 0);
export const miles = value => value === '' || value == null ? 'Mileage unset' : `${integer.format(value)} mi`;
export const ukDate = value => value ? value.split('-').reverse().join('/') : '';
export const today = () => {
  const local = new Date();
  return `${local.getFullYear()}-${String(local.getMonth()+1).padStart(2,'0')}-${String(local.getDate()).padStart(2,'0')}`;
};
export const daysTo = date => Math.round((Date.parse(date) - Date.parse(today())) / 86400000);
export const titleOf = record => record.type === 'vehicle' ? `${record.make} ${record.model}` : record.title || record.category;
export const isCost = record => ['service','expense'].includes(record.type);
export const totalCost = records => records.reduce((sum, record) => sum + (isCost(record) ? Math.round(Number(record.amount || 0) * 100) : 0), 0) / 100;

export function leaseMileage(lease, vehicle, now = today()) {
  const start = Date.parse(lease.date);
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + Number(lease.term));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  const duration = end.getTime() - start;
  const elapsed = Math.max(0, Math.min(Date.parse(now) - start, duration));
  const allowance = Math.floor(Number(lease.allowance) * Number(lease.term) / 12);
  const allowanceToDate = duration > 0 ? Math.floor(allowance * elapsed / duration) : 0;
  const hasOdometer = vehicle?.mileage !== '' && vehicle?.mileage != null;
  const used = hasOdometer ? Math.max(0, Number(vehicle.mileage) - Number(lease.startMileage)) : null;
  const excess = used == null ? null : Math.max(0, used - allowance);
  return {end:end.toISOString().slice(0,10), allowance, allowanceToDate, used, excess,
    charge:excess == null ? null : excess * Number(lease.rate)};
}
