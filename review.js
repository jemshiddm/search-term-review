'use strict';
// Pure functions shared by the offline page and the Node test suite.
const Review = (() => {
  const demo = `Search terms report
Fictional sample
Search term,Campaign,Ad group,Clicks,Cost,Conversions,Currency code
villa camera installer,Installation,Villas,9,65,2,AED
cctv training course,Installation,General,6,42,0,AED
camera installation jobs,Installation,General,4,34,0,AED
intercom fitting,Installation,Villas,3,14,0,AED
"gate camera, wired",Installation,Villas,2,12,0,AED
fix outdoor camera,Repairs,Service,4,32,1,AED
cctv training course,Installation,General,1,3,0,AED
camera service nearby,Repairs,Service,1,5,0,AED
Total: Search terms,,,30,207,3,AED
Total: Other search terms,,,5,28,0,AED
Total: Account,,,35,235,3,AED`;
  const scheduleDemo = `Ad schedule report
Fictional sample
Day & time,Campaign,Clicks,Currency code,Cost,Conversions
"Mondays, 9:00 AM - 12:00 PM",Repairs,8,AED,32,2
"Mondays, 3:00 PM - 6:00 PM",Repairs,3,AED,11,0
"Wednesdays, 9:00 AM - 12:00 PM",Repairs,6,AED,24,0
"Fridays, 3:00 PM - 6:00 PM",Repairs,5,AED,17,1
Total: Ad schedules,,22,AED,84,3
Total: Campaign,,22,AED,84,3`;
  function decode(buffer) {
    const u = new Uint8Array(buffer);
    if(u[0]===80 && u[1]===75 && u[2]===3 && u[3]===4)
      throw Error('This looks like a ZIP or spreadsheet. Extract the CSV or save the sheet as CSV UTF-8.');
    let enc = u[0]===255 && u[1]===254 ? 'utf-16le' :
      u[0]===254 && u[1]===255 ? 'utf-16be' : 'utf-8';
    // Some spreadsheet editors save UTF-16 text without a byte order mark.
    if(enc==='utf-8'){
      let even=0,odd=0;
      const pairs=Math.min(256,Math.floor(u.length/2));
      for(let i=0;i<pairs;i++){
        if(!u[i*2]) even++;
        if(!u[i*2+1]) odd++;
      }
      if(odd>=8 && odd>pairs/3 && odd>even*4) enc='utf-16le';
      if(even>=8 && even>pairs/3 && even>odd*4) enc='utf-16be';
    }
    try { return new TextDecoder(enc,{fatal:true}).decode(u); }
    catch { throw Error('Unreadable text encoding. Save as CSV UTF-8 or paste the table below.'); }
  }
  function parse(text, delimiter) {
    const rows = [];
    let row = [], field = '', quoted = false, closed = false;
    for (let i=0; i<=text.length; i++) {
      const c = text[i] ?? '\n';
      if (quoted) {
        if (c !== '"') field+=c;
        else if (text[i+1]==='"') {field+='"'; i++;}
        else {quoted=false;closed=true;}
      } else if (c===delimiter || c==='\n' || c==='\r') {
        row.push(field.trim()); field=''; closed=false;
        if (c!==delimiter) {
          if (row.some(Boolean)) rows.push(row);
          row=[];
          if(c==='\r' && text[i+1]==='\n') i++;
        }
      } else if(c==='"' && !field && !closed) quoted=true;
      else if(closed && !/\s/.test(c)) throw Error('Invalid text after a closing quote.');
      else if(!closed) field+=c;
    }
    if(quoted) throw Error('Unclosed quotation mark. Check the export.');
    return rows;
  }
  function number(value) {
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) return NaN;
    const n=Number(value.replaceAll(',',''));
    return Number.isFinite(n) ? n : NaN;
  }
  // Identify the report by its dimension column, not by the filename or title.
  function heading(value) {
    const key=value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g,'')
      .trim().toLowerCase().replace(/\s+/g,' ').replace(/&amp;/g,'&');
    if(key==='search terms') return 'search term';
    if(key==='ad schedule' || /^day\s*(?:&|and|\/)\s*time(?: \(account time zone\))?$/.test(key)) return 'day & time';
    return key;
  }
  function readTable(text,allowUnwrap=true) {
    if(!text.trim()) throw Error('This report is empty. Download it again or paste a table with headings.');
    const dimensions=['search term','day & time'];
    const lines=text.split(/\r\n|\n|\r/,100);
    let detected='',wrapped=false;
    for (const line of lines) {
      if(!/click|cost|conv|day|search|schedule/i.test(line)) continue;
      for (const delimiter of [',','\t',';']) {
        if(!line.includes(delimiter)) continue;
        let fields;
        try { fields=parse(line,delimiter)[0]?.map(heading); }
        catch { continue; }
        if(!fields) continue;
        if(fields.length===1 && line.trim().startsWith('"') && fields[0].includes('clicks')) wrapped=true;
        if(!fields.some(k=>['clicks','cost','conversions'].includes(k))) continue;
        if(!fields.some(k=>dimensions.includes(k))){
          if(fields.includes('keyword') || fields.includes('search keyword')) detected='Keyword';
          else if(fields.includes('campaign')) detected='Campaign';
          continue;
        }
        const rows=parse(text,delimiter);
        const header=rows.findIndex(row=>row.length===fields.length &&
          row.every((value,index)=>heading(value)===fields[index]));
        if(header<0) continue;
        const found=fields.filter(k=>dimensions.includes(k));
        if(found.length!==1) throw Error('Use one dimension column, either Search term or Day & time.');
        for(const key of ['clicks','cost','conversions']){
          if(fields.filter(k=>k===key).length!==1) throw Error('Expected one column named '+key+'.');
        }
        return {rows,header,keys:fields,dimension:found[0]};
      }
    }
    // A one-column spreadsheet export can wrap every original CSV record in quotes.
    if(allowUnwrap && wrapped){
      for(const delimiter of [',','\t',';']){
        let rows;
        try { rows=parse(text,delimiter); } catch { continue; }
        if(rows.length && rows.every(r=>r.length===1))
          return readTable(rows.map(r=>r[0]).join('\n'),false);
      }
    }
    if(detected) throw Error('Found '+detected+' data without Search term or Day & time. Download the Search terms or Ad schedule report.');
    throw Error('No matching header found. Paste the table starting with Search term or Day & time and include Clicks, Cost and Conversions.');
  }
  function analyze(text) {
    const {rows,header,keys,dimension}=readTable(text.replace(/^\uFEFF/,''));
    const kind=dimension==='day & time'?'schedule':'search';
    const label=kind==='schedule'?'Day & time':'Search term';
    const groups=new Map(), codes=new Set();
    let total=null, other=null, skipped=0, summary=0, count=0;
    const incomplete=new Set(), subtotals=new Set(), problems=[];
    let missingCurrency=false;
    for (let i=header+1;i<rows.length;i++) {
      const row=rows[i], record=i+1;
      const get=k=>row[keys.indexOf(k)] || '';
      const term=get(dimension), campaign=get('campaign'), ad=get('ad group');
      const cost=number(get('cost')), clicks=number(get('clicks')), conv=number(get('conversions'));
      const currency=get('currency code').toUpperCase();
      if(currency && /^[A-Z]{3}$/.test(currency)) codes.add(currency);
      if(/^total\s*:/i.test(term)){
        summary++;
        const key=term.toLowerCase().replace(/\s*:\s*/,': ').replace(/^total: ad schedules?$/, 'total: ad schedules');
        if(['total: search terms','total: other search terms','total: ad schedules'].includes(key)){
          if(subtotals.has(key)) throw Error('Repeated subtotals. Import a single unsegmented report.');
          subtotals.add(key);
        }
        if(Number.isFinite(cost)){
          if(kind==='search' && key==='total: other search terms') other=cost;
          if(key===(kind==='schedule'?'total: ad schedules':'total: search terms')) total=cost;
        }
        continue;
      }
      const id=JSON.stringify([term.toLowerCase(),campaign,ad]);
      const bad=[];
      if(!term || term==='--') bad.push(label);
      if(row.length!==keys.length) bad.push('Column count');
      if(!Number.isSafeInteger(clicks)) bad.push('Clicks');
      if(!Number.isFinite(cost)) bad.push('Cost');
      if(!Number.isFinite(conv)) bad.push('Conversions');
      if(currency && !/^[A-Z]{3}$/.test(currency)) bad.push('Currency code');
      if(bad.length){
        problems.push({record,reason:bad.join(', ')});
        incomplete.add(id);
        skipped++;
        continue;
      }
      if(!currency) missingCurrency=true;
      if(get('status')==='Incomplete') incomplete.add(id);
      count++;
      const g=groups.get(id) || {term,campaign,ad,cost:0,clicks:0,conv:0};
      g.cost=+(g.cost+cost).toFixed(8); g.clicks+=clicks; g.conv+=conv;
      groups.set(id,g);
    }
    if(codes.size>1) throw Error('Several currencies detected. Export one currency at a time.');
    if(codes.size && missingCurrency) throw Error('Missing currency on one or more terms. Fill the currency codes or use one consistent export.');
    for(const id of incomplete){
      if(groups.has(id)) groups.get(id).incomplete=true;
    }
    if(!count) throw Error('No valid data rows. Check the numbers, columns and decimal separator.');
    const terms=[...groups.values()].sort((a,b)=>b.cost-a.cost);
    const sum=k=>terms.reduce((a,r)=>a+r[k],0);
    return {kind,terms,problems,skipped,count,summary,other,total,currency:[...codes][0]||'',
      spend:sum('cost'),clicks:sum('clicks'),conv:sum('conv')};
  }
  function status(row,limit) {
    if(row.incomplete) return 'Incomplete';
    if(row.conv>0) return 'Converted';
    if(row.cost>0 && row.cost>=limit) return 'Review';
    return row.cost>0 || row.clicks>0 ? 'Monitor' : 'No activity';
  }
  function csv(rows,limit,currency,kind='search') {
    function protect(x) {
      let v=String(x);
      if (/^[\s\u0000-\u001f]*[=+@-]/.test(v)) v="'"+v;
      return '"'+v.replaceAll('"','""')+'"';
    }
    const lines=[[kind==='schedule'?'Day & time':'Search term','Campaign','Ad group','Clicks','Cost','Currency code','Conversions','Status','Review threshold'],
      ...rows.map(r=>[r.term,r.campaign,r.ad,r.clicks,+r.cost.toFixed(6),currency,+r.conv.toFixed(6),status(r,limit),limit])];
    return '\uFEFF'+lines.map(row=>row.map(protect).join(',')).join('\r\n');
  }
  return {demo,scheduleDemo,decode,analyze,status,csv};
})();
if(typeof module!=='undefined') module.exports=Review;
