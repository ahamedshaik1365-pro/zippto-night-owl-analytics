const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { DatabaseSync } = require('node:sqlite');

const root = path.join(__dirname, '..');
const db = new DatabaseSync(':memory:');
const parseLine = (line) => {
  const values = [];
  let value = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (c === ',' && !quoted) { values.push(value); value = ''; }
    else value += c;
  }
  values.push(value);
  return values;
};

async function readCsv(file, consume) {
  const input = readline.createInterface({ input: fs.createReadStream(path.join(root, file)), crlfDelay: Infinity });
  let keys;
  for await (const line of input) {
    if (!keys) { keys = parseLine(line); continue; }
    const values = parseLine(line), row = {};
    keys.forEach((key, i) => { row[key] = values[i] ?? ''; });
    consume(row);
  }
}

const numberOrNull = (value) => value === '' ? null : Number(value);
async function loadCsv(file, table, fields, converters = {}) {
  db.exec(`CREATE TABLE ${table} (${fields.map(([name, type]) => `${name} ${type}`).join(',')})`);
  const statement = db.prepare(`INSERT INTO ${table} VALUES (${fields.map(() => '?').join(',')})`);
  let rows = 0;
  db.exec('BEGIN');
  try {
    await readCsv(file, (row) => {
      statement.run(...fields.map(([name]) => converters[name] ? converters[name](row[name]) : row[name]));
      rows++;
    });
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  return rows;
}

function sqliteSql(source, question) {
  let sql = source
    .replace(/TIMESTAMP '2026-09-28 00:00:00'/g, "'2026-09-28T00:00:00+05:30'")
    .replace(/EXTRACT\(HOUR FROM ([a-z_.]+)\)/gi, "CAST(substr($1,12,2) AS INTEGER)");
  if ([6, 7].includes(question)) {
    sql = sql.replace(/read_json_auto\('(?:data\/raw\/)?cost_sheet\.json'\)/, 'cost_assumptions');
    sql = sql.replace(/DATE_DIFF\('day', DATE '2026-09-28', \(SELECT MAX\(CAST\(order_ist AS DATE\)\) FROM clean_orders WHERE order_ist >= '2026-09-28T00:00:00\+05:30'\)\)/g,
      "CAST(julianday((SELECT MAX(substr(order_ist,1,10)) FROM clean_orders WHERE order_ist >= '2026-09-28T00:00:00+05:30')) - julianday('2026-09-28') AS INTEGER)");
    sql = sql.replace(/DATE_DIFF\('day', DATE '2026-09-28', MAX\(CAST\(order_ist AS DATE\)\)\)/g,
      "CAST(julianday(MAX(substr(order_ist,1,10))) - julianday('2026-09-28') AS INTEGER)");
    sql = sql.replaceAll("DATE '2026-09-28'", "'2026-09-28'");
  }
  if (question === 11) sql = sql.replace("REGEXP_MATCHES(created_at, '(Z|[+-]00:00)$')", "(created_at LIKE '%Z' OR created_at LIKE '%+00:00' OR created_at LIKE '%-00:00')");
  return sql;
}

async function main() {
  const cleanRows = await loadCsv('data/processed/clean_orders.csv', 'clean_orders', [
    ['order_id','TEXT'],['customer_id','TEXT'],['city','TEXT'],['order_ist','TEXT'],['status','TEXT'],
    ['gmv','REAL'],['discount','REAL'],['delivery_fee','REAL'],['refund_gmv','REAL'],
    ['promised_minutes','REAL'],['delivered_minutes','REAL'],['is_night','INTEGER'],['since_launch','INTEGER'],
  ], { gmv:numberOrNull, discount:numberOrNull, delivery_fee:numberOrNull, refund_gmv:numberOrNull,
    promised_minutes:numberOrNull, delivered_minutes:numberOrNull, is_night:(v)=>v==='true'?1:0, since_launch:(v)=>v==='true'?1:0 });
  let rawSequence = 0;
  const rawRows = await loadCsv('data/raw/orders.csv', 'raw_orders', [['order_id','TEXT'],['created_at','TEXT'],['source_row_number','INTEGER']], {
    source_row_number:()=>++rawSequence,
  });
  await loadCsv('data/raw/experiment_assignment.csv', 'experiment_assignment', [['customer_id','TEXT'],['experiment_group','TEXT']]);
  await loadCsv('data/raw/stores.csv', 'stores', [['store_id','TEXT'],['city','TEXT'],['night_enabled','INTEGER']], {
    night_enabled:(v)=>String(v).toLowerCase()==='true'?1:0,
  });
  await loadCsv('data/raw/cost_rider_by_hour.csv', 'cost_rider_by_hour', [['hour','INTEGER'],['rider_cost_per_order','REAL']], { hour:Number, rider_cost_per_order:Number });
  const cost = JSON.parse(fs.readFileSync(path.join(root,'data','raw','cost_sheet.json'),'utf8'));
  db.exec('CREATE TABLE cost_assumptions (gross_margin_on_goods REAL, packaging_cost_per_order REAL, night_store_cost_per_store_per_night_inr REAL)');
  db.prepare('INSERT INTO cost_assumptions VALUES (?,?,?)').run(cost.gross_margin_on_goods,cost.packaging_cost_per_order,cost.night_store_cost_per_store_per_night_inr);
  db.exec('CREATE INDEX clean_time ON clean_orders(order_ist); CREATE INDEX clean_customer ON clean_orders(customer_id); CREATE INDEX raw_id ON raw_orders(order_id);');

  const report = [];
  for (let question = 1; question <= 12; question++) {
    const source = fs.readFileSync(path.join(root,'sql',`q${String(question).padStart(2,'0')}.sql`),'utf8');
    const sql = sqliteSql(source,question);
    try { report.push({ question, rows: db.prepare(sql).all() }); }
    catch (error) { throw new Error(`Q${String(question).padStart(2,'0')} failed in the SQLite compatibility run: ${error.message}\n${sql}`); }
  }

  const analysis = JSON.parse(fs.readFileSync(path.join(root,'data/processed/analysis.json'),'utf8'));
  const byQuestion = new Map(report.map((row)=>[row.question,row.rows]));
  const checks = [];
  const check = (name, pass, details) => { checks.push({name,pass,details}); if(!pass) throw new Error(`${name} mismatch: ${details}`); };
  check('Q1 cleaned delivered total',byQuestion.get(1)[0].delivered_orders===analysis.overview.orders,`${byQuestion.get(1)[0].delivered_orders} vs ${analysis.overview.orders}`);
  const citySql = byQuestion.get(2), cityExpected = new Map(analysis.cities.map(x=>[x.city,x.netGmv]));
  check('Q2 city net GMV',citySql.length===cityExpected.size && citySql.every(x=>Math.abs(x.net_gmv-cityExpected.get(x.city))<0.02),JSON.stringify(citySql));
  check('Q3 night share',Math.abs(byQuestion.get(3)[0].night_share_pct-analysis.overview.nightShare)<0.02,`${byQuestion.get(3)[0].night_share_pct} vs ${analysis.overview.nightShare}`);
  for (const [q,period,expected] of [[4,'night',analysis.economics.night.aov],[4,'day',analysis.economics.day.aov],[5,'night',analysis.economics.night.onTimePct],[5,'day',analysis.economics.day.onTimePct],[6,'night',analysis.economics.night.cmPer],[6,'day',analysis.economics.day.cmPer]]) {
    const actual=byQuestion.get(q).find(x=>x.period===period), key=q===4?'gmv_aov':q===5?'on_time_pct':'cm_per_order';
    check(`Q${q} ${period}`,!!actual && Math.abs(actual[key]-expected)<0.02,`${actual?.[key]} vs ${expected}`);
  }
  check('Q7 lowest night margin city',byQuestion.get(7)[0].city==='Hyderabad',JSON.stringify(byQuestion.get(7)));
  check('Q8 night repeat rate',Math.abs(byQuestion.get(8)[0].night_repeat_rate_pct-85.72)<0.02,`${byQuestion.get(8)[0].night_repeat_rate_pct} vs 85.72`);
  for (const [period, economics] of [['night',analysis.economics.night],['day',analysis.economics.day]]) {
    const actual=byQuestion.get(9).find(x=>x.period===period), expected=100*economics.refund/economics.gmv;
    check(`Q9 ${period} linked refund rate`,!!actual && Math.abs(actual.refund_rate_pct-expected)<0.000001,`${actual?.refund_rate_pct} vs ${expected}`);
  }
  const q10=byQuestion.get(10)[0];
  check('Q10 duplicate order rows',q10.duplicate_order_rows_removed===analysis.quality.duplicateOrderRows,`${q10.duplicate_order_rows_removed} vs ${analysis.quality.duplicateOrderRows}`);
  check('Q10 duplicate refund rows',q10.duplicate_refund_rows_removed===analysis.quality.duplicateRefundRows,`${q10.duplicate_refund_rows_removed} vs ${analysis.quality.duplicateRefundRows}`);
  check('Q10 total duplicate source rows',q10.all_duplicate_rows_removed===analysis.quality.duplicatesRemoved,`${q10.all_duplicate_rows_removed} vs ${analysis.quality.duplicatesRemoved}`);
  check('Q11 explicit UTC stamps',byQuestion.get(11)[0].utc_timestamp_rows===analysis.quality.utcRows,`${byQuestion.get(11)[0].utc_timestamp_rows} vs ${analysis.quality.utcRows}`);
  const q12=byQuestion.get(12);
  const free=q12.find(x=>x.experiment_group==='free_delivery'), control=q12.find(x=>x.experiment_group==='control');
  check('Q12 assigned-user ITT rates and lift',q12.length===2 && free.assigned_users===21098 && control.assigned_users===20902
    && Math.abs(free.orders_per_assigned_user-analysis.experiment.groups.free_delivery.perUser)<1e-12
    && Math.abs(control.orders_per_assigned_user-analysis.experiment.groups.control.perUser)<1e-12
    && Math.abs(free.lift_pct-analysis.experiment.lift)<1e-9,JSON.stringify(q12));
  console.log(JSON.stringify({engine:`SQLite ${db.prepare('select sqlite_version() as version').get().version} via Node ${process.version}`,loadedRows:{clean_orders:cleanRows,raw_orders:rawRows},checks,results:report},null,2));
}

main().catch((error)=>{console.error(error.stack||error);process.exitCode=1;}).finally(()=>db.close());
