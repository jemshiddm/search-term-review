const {test}=require('node:test');
const assert=require('node:assert/strict');
const {demo,analyze,decode,status,csv}=require('./review.js');
const header='Search term,Clicks,Cost,Conversions\n';
test('exclude subtotal rows while retaining the other bucket',()=>{
  const d=analyze(demo);
  assert.deepEqual([d.count,d.terms.length,d.spend,d.clicks,d.conv,d.other,d.summary],[8,7,207,30,3,28,3]);
  assert.equal(d.terms.filter(t=>status(t,20)==='Review').reduce((a,t)=>a+t.cost,0),79);
});
test('group by term within campaign and ad group',()=>{
  const d=analyze('Search term,Clicks,Cost,Conversions,Ad group,Campaign\nA,1,0.1,0,x,a\na,1,0.2,0,x,a\na,1,4,0,x,b\na,1,7,1,y,b');
  assert.deepEqual(d.terms.map(t=>t.cost),[7,4,0.3]);
  assert.equal(status(d.terms[2],0.3),'Review');
});
test('missing conversions and broken numbers are never replaced with zeros',()=>{
  const d=analyze(header+'fix,1,3,\ninstall,0,0,0\nbad,2,4,--\nother,5,4.3.1,0');
  assert.equal(d.skipped,3);assert.equal(status(d.terms[0],0),'No activity');
  assert.throws(()=>analyze('Search term,Clicks,Cost\ntest,3,4'),/conversions/);
});
test('UTF-16 tab export, quoted headers and fractional conversions',()=>{
  const buf=Buffer.from('\uFEFF"Search term"\t"Clicks"\t"Cost"\t"Conversions"\r\nكاميرا\t2\t10\t0.25','utf16le');
  const d=analyze(decode(buf));assert.equal(d.terms[0].term,'كاميرا');
  assert.equal(status(d.terms[0],5),'Converted');
});
test('semicolon file with a quoted search and escaped quote',()=>{
  const d=analyze('Search term;Clicks;Cost;Conversions\n"fix; ""camera""";1;12;0');
  assert.equal(d.terms[0].term,'fix; "camera"');assert.equal(status(d.terms[0],15),'Monitor');
});
test('reject mixed currencies and incomplete quotes',()=>{
  assert.throws(()=>analyze(demo.replace('AED','USD')),/currencies/);
  assert.throws(()=>analyze(header+'"broken,2,30,1'),/quotation/);
});
test('spreadsheet formula prefix is escaped in export',()=>{
  const d=analyze(header+'=1+2,2,"1,234.50",0');
  const out=csv(d.terms,20,'AED');
  assert.ok(out.includes("'=1+2"));assert.equal(analyze(out).spend,1234.5);
});
test('a missing conversion count cannot leave a duplicate group marked Review',()=>{
  const d=analyze(header+'repair,2,36,0\nRepair,1,10,--\ninstall,2,24,0');
  assert.equal(d.skipped,1);
  assert.equal(status(d.terms[0],20),'Incomplete');
  assert.equal(status(d.terms[1],20),'Review');
  assert.equal(d.problems[0].record,3);
  assert.match(d.problems[0].reason,/Conversions/);
});
test('repeated summary sections cannot silently overwrite hidden spend',()=>{
  assert.throws(()=>analyze(demo+'\nTotal: Other search terms,,,2,7,0,AED'),/repeated/i);
});
test('a missing currency cannot be silently assigned the other rows currency',()=>{
  assert.throws(()=>analyze(demo.replace('65,2,AED','65,2,')),/missing currency/i);
});
test('a partial export retains its warning when reimported',()=>{
  const d=analyze(header+'repair,2,36,0\nrepair,1,10,--');
  assert.equal(status(analyze(csv(d.terms,20,'AED')).terms[0],20),'Incomplete');
});
const schedule = [
  'Ad schedule report','"Example period, fictional data"',
  'Day & time,Bid adj.,Clicks,Impr.,Currency code,Cost,Conversions',
  '"Mondays, 2:00 PM - 4:00 PM", --,5,32,AED,13.25,0',
  '"Fridays, 4:00 PM - 6:00 PM", --,7,62,AED,21.75,1',
  'Total: Ad schedules,,12,94,AED,35,1',
  'Total: Campaign,,12,94,AED,35,1'
].join('\r\n');
test('schedule import excludes both totals and preserves quoted slots',()=>{
  const d=analyze(schedule);
  assert.deepEqual([d.kind,d.count,d.spend,d.clicks,d.conv,d.total,d.other,d.summary],
    ['schedule',2,35,12,1,35,null,2]);
  assert.equal(d.terms[1].term,'Mondays, 2:00 PM - 4:00 PM');
  assert.equal(status(d.terms[1],0),'Review');
  assert.equal(status(d.terms[0],0),'Converted');
});
test('filtered export round trips as a schedule',()=>{
  const d=analyze(schedule);
  const out=csv(d.terms.slice(1),0,d.currency,d.kind);
  assert.ok(out.includes('"Day & time"'));
  assert.equal(analyze(out).kind,'schedule');
  assert.equal(analyze(out).spend,13.25);
});
test('time slots stay distinct across campaigns',()=>{
  const data=analyze('Day and time;Campaign;Clicks;Cost;Conversions\nMon;A;1;7;0\nMon;B;2;8;1');
  assert.equal(data.terms.length,2);
  assert.equal(data.kind,'schedule');
});
test('allow header variations and ignore report titles',()=>{
  const d=analyze('Search terms\nSearch  terms\tClicks\tCost\tConversions\nshoes\t3\t9\t0');
  assert.deepEqual([d.kind,d.spend],['search',9]);
});
test('reject unrelated reports, missing metrics and repeated schedule totals',()=>{
  assert.throws(()=>analyze('Campaign,Clicks,Cost,Conversions\nA,5,12,0'),/Day & time/);
  assert.throws(()=>analyze('Day & time,Clicks,Cost\nMon,5,12'),/conversions/i);
  assert.throws(()=>analyze(schedule+'\nTotal: Ad schedules,,12,94,AED,35,1'),/repeated/i);
});

test('recognize schedule exports saved as UTF-16 without a BOM',()=>{
  const raw=Buffer.from(schedule,'utf16le');
  for(const bytes of [raw,Buffer.from(raw).swap16()]){
    const d=analyze(decode(bytes));
    assert.deepEqual([d.kind,d.count,d.spend],['schedule',2,35]);
  }
});
test('ignore invisible heading marks and recognize common schedule headings',()=>{
  for(const title of ['Day &amp; time','Day \u200f& time','Ad schedule','Day / time','Day & time (account time zone)']){
    assert.equal(analyze(schedule.replace('Day & time',title)).spend,35);
  }
});
test('unwrap a single-column CSV re-export with embedded quoted commas',()=>{
  const text=schedule.split('\r\n').map(line=>'"'+line.replaceAll('"','""')+'"').join('\r\n');
  const d=analyze(text);
  assert.equal(d.spend,35);
  assert.equal(d.terms[1].term,'Mondays, 2:00 PM - 4:00 PM');
});
test('read a pasted tabular report and skip an Excel separator hint',()=>{
  const d=analyze('sep=;\r\nDay & time;Clicks;Cost;Conversions\r\nSun;2;4;1');
  assert.equal(d.spend,4);
  assert.equal(analyze('Day & time\tClicks\tCost\tConversions\nSun\t3\t9\t0').clicks,3);
});
test('diagnose empty files, archives and campaign reports explicitly',()=>{
  assert.throws(()=>analyze('  '), /empty/i);
  assert.throws(()=>decode(Uint8Array.from([80,75,3,4])), /ZIP|spreadsheet/);
  assert.throws(()=>analyze('Campaign,Clicks,Cost,Conversions\nA,1,4,0'),/Campaign.*Day & time/i);
});
