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
  function decode(buffer) {
    const u = new Uint8Array(buffer);
    const enc = u[0]===255 && u[1]===254 ? 'utf-16le' :
      u[0]===254 && u[1]===255 ? 'utf-16be' : 'utf-8';
    return new TextDecoder(enc,{fatal:true}).decode(buffer);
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
  function analyze(text) {
    text=text.replace(/^\uFEFF/,'');
    const line=text.split(/\r\n|\n|\r/).find(s=>/^(?:.*[,;\t])?\s*"?Search term"?\s*([,;\t]|$)/i.test(s));
    if(!line) throw Error('Choose a search terms export with English column names.');
    const sep=[',','\t',';'].find(s=>{try{return parse(line,s)[0]?.some(v=>v.toLowerCase()==='search term')}catch{return false}});
    if(!sep) throw Error('Use CSV or tab-separated text with a Search term column.');
    const rows=parse(text,sep);
    const header=rows.findIndex(row=>row.some(v=>v.toLowerCase()==='search term'));
    const keys=rows[header].map(s=>s.toLowerCase());
    for(const key of ['search term','clicks','cost','conversions']){
      if(keys.filter(x=>x===key).length!==1) throw Error('Expected one column named '+key+'.');
    }
    const groups=new Map(), codes=new Set();
    let total=null, other=null, skipped=0, summary=0, count=0;
    const incomplete=new Set(), subtotals=new Set(), problems=[];
    let missingCurrency=false;
    for (let i=header+1;i<rows.length;i++) {
      const row=rows[i], record=i+1;
      const get=k=>row[keys.indexOf(k)] || '';
      const term=get('search term'), campaign=get('campaign'), ad=get('ad group');
      const cost=number(get('cost')), clicks=number(get('clicks')), conv=number(get('conversions'));
      const currency=get('currency code').toUpperCase();
      if(currency && /^[A-Z]{3}$/.test(currency)) codes.add(currency);
      if(/^total\s*:/i.test(term)){
        summary++;
        const key=term.toLowerCase().replace(/\s*:\s*/,': ');
        if(['total: search terms','total: other search terms'].includes(key)){
          if(subtotals.has(key)) throw Error('Repeated subtotals. Import a single unsegmented report.');
          subtotals.add(key);
        }
        if(Number.isFinite(cost)){
          if(key==='total: other search terms') other=cost;
          if(key==='total: search terms') total=cost;
        }
        continue;
      }
      const id=JSON.stringify([term.toLowerCase(),campaign,ad]);
      const bad=[];
      if(!term || term==='--') bad.push('Search term');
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
    if(!count) throw Error('No valid search terms. Check the numbers, columns and decimal separator.');
    const terms=[...groups.values()].sort((a,b)=>b.cost-a.cost);
    const sum=k=>terms.reduce((a,r)=>a+r[k],0);
    return {terms,problems,skipped,count,summary,other,total,currency:[...codes][0]||'',
      spend:sum('cost'),clicks:sum('clicks'),conv:sum('conv')};
  }
  function status(row,limit) {
    if(row.incomplete) return 'Incomplete';
    if(row.conv>0) return 'Converted';
    if(row.cost>0 && row.cost>=limit) return 'Review';
    return row.cost>0 || row.clicks>0 ? 'Monitor' : 'No activity';
  }
  function csv(rows,limit,currency) {
    function protect(x) {
      let v=String(x);
      if (/^[\s\u0000-\u001f]*[=+@-]/.test(v)) v="'"+v;
      return '"'+v.replaceAll('"','""')+'"';
    }
    const lines=[['Search term','Campaign','Ad group','Clicks','Cost','Currency code','Conversions','Status','Review threshold'],
      ...rows.map(r=>[r.term,r.campaign,r.ad,r.clicks,+r.cost.toFixed(6),currency,+r.conv.toFixed(6),status(r,limit),limit])];
    return '\uFEFF'+lines.map(row=>row.map(protect).join(',')).join('\r\n');
  }
  return {demo,decode,analyze,status,csv};
})();
if(typeof module!=='undefined') module.exports=Review;
