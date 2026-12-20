'use strict';
const el=id=>document.getElementById(id);
const show=(id,v)=>{el(id).textContent=v;};
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:6});
const money=n=>(data.currency?data.currency+' ':'')+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
let data, view, limit, page=0, request=0;
const pageSize=25;
function display(text,name){
  data=Review.analyze(text);
  pastePanel(false);
  el('error').hidden=true;
  el('filter').value=el('query').value='';
  const schedule=data.kind==='schedule';
  const dimension=schedule?'Day & time':'Search term';
  const title=schedule?'Ad schedule':'Search terms';
  const unit=schedule?'time slots':'term groups';
  el('limit').value=schedule?'0':'20';
  show('tableTitle',title);
  show('dimension',dimension);
  show('spendTitle',schedule?'Schedule spend':'Named term spend');
  show('clickTitle',schedule?'Schedule clicks':'Named term clicks');
  for(const id of ['clickText','convText']) show(id,schedule?'Across all time slots':'Across all named terms');
  show('source',name+'  ·  '+title+'  ·  '+data.count+' rows');
  show('cost',money(data.spend));
  show('named',data.terms.length+' '+unit);
  show('clicks',fmt(data.clicks));
  show('conv',fmt(data.conv));
  const warnings=[];
  if(data.skipped) warnings.push(data.skipped+' invalid rows omitted. Verify the numbers before relying on totals.');
  const incomplete=data.terms.filter(t=>t.incomplete).length;
  if(incomplete) warnings.push(incomplete+' incomplete groups show partial totals and are excluded from Review.');
  el('issues').hidden=!data.problems.length;
  const list=el('records');
  list.replaceChildren();
  for(const problem of data.problems.slice(0,100)){
    const item=document.createElement('li');
    item.textContent='Record '+problem.record+' · '+problem.reason;
    list.append(item);
  }
  if(!data.currency) warnings.push('Currency unspecified. Check that all costs use the same currency.');
  if(!data.conv && data.clicks) warnings.push('No conversions recorded in these rows. Check tracking, recent clicks and actual enquiries before excluding anything.');
  const mismatch=data.total!==null && Math.abs(data.total-data.spend)>0.01;
  if(mismatch) warnings.push('Calculated spend differs from the report subtotal. Check for missing or segmented rows.');
  show('notice',warnings.join(' ')); el('notice').hidden=!warnings.length;
  if(schedule){
    el('bar').hidden=true;
    el('bar').style.display='none';
    const cpa=data.conv>0?money(data.spend/data.conv):'Unavailable';
    show('caption','Cost per conversion · '+cpa+'  |  Check lead quality and conversion delays before adjusting your schedule.');
  }else{
    const combined=data.spend+data.other;
    el('bar').hidden=data.other===null || !combined || mismatch || !!data.skipped || !!incomplete;
    el('bar').style.display=el('bar').hidden?'none':'flex';
    const share=combined?100*data.spend/combined:0;
    el('share').style.width=share+'%';
    show('caption',data.other===null ? 'Other search term spend is unavailable in this file.' :
      money(data.other)+' in other search terms is outside this review.'+
      (el('bar').hidden?'':' Named terms cover '+share.toFixed(1)+'% of '+money(combined)+' combined spend.'));
  }
  update();
}
function update(){
  limit=el('limit').valueAsNumber;
  if(!Number.isFinite(limit)||limit<0){
    show('priority','Invalid');show('flagged','Enter 0 or more');view=[];page=0;render();return;
  }
  const flagged=data.terms.filter(r=>Review.status(r,limit)==='Review');
  show('priority',money(flagged.reduce((s,r)=>s+r.cost,0)));
  show('flagged',flagged.length+(data.kind==='schedule'?' time slots':' groups')+' with zero conversions');
  const q=el('query').value.trim().toLowerCase(),f=el('filter').value;
  view=data.terms.filter(r=>(!f || Review.status(r,limit)===f) &&
    [r.term,r.ad,r.campaign].some(v=>v.toLowerCase().includes(q)));
  page=0; render();
}
function render(){
  const start=page*pageSize, end=Math.min(start+pageSize,view.length);
  const body=el('body');body.replaceChildren();
  for(const r of view.slice(start,end)){
    const row=body.insertRow(), title=row.insertCell();
    title.textContent=r.term;
    const context=document.createElement('small');
    context.textContent=[r.campaign,r.ad].filter(Boolean).join(' / ');
    title.append(context);
    for(const v of [fmt(r.clicks),money(r.cost),fmt(r.conv)]) row.insertCell().textContent=v;
    const badge=document.createElement('span');
    badge.textContent=Review.status(r,limit);badge.className=badge.textContent;
    row.insertCell().append(badge);
  }
  show('count',view.length?(start+1)+'–'+end+' of '+view.length+' groups':'No matching terms');
  el('prev').disabled=page===0;el('next').disabled=end>=view.length;el('export').disabled=!view.length;
}
el('prev').onclick=()=>{page--;render();};
el('next').onclick=()=>{page++;render();};
for(const id of ['query','filter','limit']) el(id).oninput=update;
el('export').onclick=()=>{
  const blob=new Blob([Review.csv(view,limit,data.currency,data.kind)],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download=data.kind==='schedule'?'reviewed-schedule.csv':'reviewed-terms.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
function pastePanel(open){
  el('pastePanel').hidden=!open;
  el('pasteToggle').setAttribute('aria-expanded',String(open));
  if(!open) el('pasted').value='';
}
function importProblem(name,error){
  show('error','Could not import '+name+'. '+error.message+' The results below still show the previous report.');
  el('error').hidden=false;
  pastePanel(true);
}
el('pasteToggle').onclick=()=>{
  request++;
  pastePanel(true);
  el('pasted').focus();
};
el('cancelPaste').onclick=()=>pastePanel(false);
el('loadPaste').onclick=()=>{
  request++;
  try{
    const text=el('pasted').value;
    if(new Blob([text]).size>10*1024*1024) throw Error('Paste a table under 10 MB.');
    display(text,'Pasted table');
  }catch(error){importProblem('pasted table',error);}
};
el('open').onclick=()=>el('file').click();
el('file').onchange=async()=>{
  const file=el('file').files[0]; if(!file)return;
  el('file').value='';
  const id=++request;
  try{
    if(file.size>10*1024*1024)throw Error('Choose a report under 10 MB.');
    const text=Review.decode(await file.arrayBuffer());
    if(request===id)display(text,file.name);
  }catch(e){
    if(request!==id)return;
    importProblem(file.name+' ('+file.size+' bytes)',e);
  }
};
el('reset').onclick=()=>{request++;display(Review.demo,'DEMO  /  Fictional data');};
el('scheduleDemo').onclick=()=>{request++;display(Review.scheduleDemo,'DEMO  /  Fictional data');};
el('reset').click();
