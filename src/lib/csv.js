const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const CITY_ALIASES = {
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  blr: 'Bengaluru',
  mumbai: 'Mumbai',
  bombay: 'Mumbai',
  hyderabad: 'Hyderabad',
  hyd: 'Hyderabad',
  gurugram: 'Gurugram',
  gurgaon: 'Gurugram',
};

const IST_OFFSET_MS = 330 * 60000;
const LAUNCH_THRESHOLD = new Date('2026-09-28T00:00:00+05:30');

function parseLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

async function readCsv(rootDir, fileName) {
  const rl = readline.createInterface({
    input: fs.createReadStream(path.join(rootDir, fileName)),
    crlfDelay: Infinity,
  });
  let keys;
  const rows = [];
  for await (const line of rl) {
    if (keys === undefined) {
      keys = parseLine(line);
      continue;
    }
    const vals = parseLine(line);
    const obj = {};
    keys.forEach((k, idx) => {
      obj[k] = vals[idx] ?? '';
    });
    rows.push(obj);
  }
  return { keys, rows };
}

function canon(city) {
  const trimmed = (city || '').trim();
  return CITY_ALIASES[trimmed.toLowerCase()] || trimmed;
}

function dateIST(rawStamp) {
  const hasOffset = /Z$|[+-]\d\d:\d\d$/.test(rawStamp);
  const ts = Date.parse(hasOffset ? rawStamp : `${rawStamp.replace(' ', 'T')}+05:30`);
  return { d: new Date(ts), utc: hasOffset };
}

function toNum(v) {
  return v === '' || v == null ? null : Number(v);
}

module.exports = {
  IST_OFFSET_MS,
  LAUNCH_THRESHOLD,
  parseLine,
  readCsv,
  canon,
  dateIST,
  toNum,
};
