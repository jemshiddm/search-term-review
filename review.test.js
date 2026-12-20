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
