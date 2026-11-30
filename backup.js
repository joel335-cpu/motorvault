import {types} from './model.js';

async function pack(file) {
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file.blob);
  });
  return {name:file.name, mime:file.blob.type, data};
}

export async function exportBackup(records) {
  const packed = await Promise.all(records.map(async record => {
    const copy = {...record, files:{}};
    for (const [key, files] of Object.entries(record.files || {})) {
      copy.files[key] = await Promise.all(files.map(pack));
    }
    return copy;
  }));
  return new Blob([JSON.stringify({app:'MotorVault',version:1,records:packed})], {type:'application/json'});
}

export function allowedFile(mime, accept) {
  return /^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp|tiff|x-png)$/i.test(mime)
    || (accept.includes('application/pdf') && mime === 'application/pdf');
}

function invalid() {
  throw new Error('Choose a valid MotorVault V1 backup file.');
}

function unpack(file, field) {
  if (typeof file?.name !== 'string' || typeof file.data !== 'string' || typeof file.mime !== 'string' || !allowedFile(file.mime,field.accept)) invalid();
  const data = atob(file.data);
  const bytes = Uint8Array.from(data, character => character.charCodeAt(0));
  return {name:file.name,blob:new Blob([bytes],{type:file.mime})};
}

export function validateField(field, value) {
  if (field.kind === 'checkbox') return typeof value === 'boolean';
  if (typeof value !== 'string') return false;
  if (value === '') return !field.required;
  if (field.kind === 'select') return field.options.includes(value);
  if (field.kind === 'date') {
    const time = Date.parse(value);
    return /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(time) && new Date(time).toISOString().slice(0,10) === value;
  }
  if (field.kind === 'number') {
    const number = Number(value);
    return /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value) && Number.isFinite(number)
      && number <= (field.name === 'term' ? 1200 : field.name === 'year' ? 9999 : 1e9)
      && (field.step !== '1' || Number.isInteger(number))
      && (!['target','term'].includes(field.name) || number > 0);
  }
  if (field.kind === 'url') {
    try { return ['http:', 'https:'].includes(new URL(value).protocol); }
    catch { return false; }
  }
  return true;
}

export async function importBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { invalid(); }
  if (data?.app !== 'MotorVault' || data.version !== 1 || !Array.isArray(data.records)) invalid();
  const ids = new Map();
  for (const item of data.records) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
      !Object.hasOwn(types,item.type)) invalid();
    ids.set(item.id,item.type);
  }
  try {
    return data.records.map(item => {
      const record = {id:item.id,type:item.type,files:{}};
      if (item.type !== 'vehicle') {
        if (ids.get(item.vehicleId) !== 'vehicle') invalid();
        record.vehicleId = item.vehicleId;
      }
      for (const field of types[item.type].fields) {
        if (field.kind === 'files') {
          const files = item.files?.[field.name] ?? [];
          if (!Array.isArray(files) || (!field.multiple && files.length > 1)) invalid();
          record.files[field.name] = files.map(file => unpack(file,field));
        } else {
          if (!validateField(field,item[field.name])) invalid();
          record[field.name] = item[field.name];
        }
      }
      return record;
    });
  } catch {
    invalid();
  }
}
