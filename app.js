'use strict';
const el=id=>document.getElementById(id);
const show=(id,v)=>{el(id).textContent=v;};
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:6});
const money=n=>(data.currency?data.currency+' ':'')+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
let data, view, limit, page=0, request=0;
const pageSize=25;
const samples=[Review.analyze(Review.demo),Review.analyze(Review.scheduleDemo)];
function sameAsDemo(report){
  return samples.some(sample=>report.kind===sample.kind && report.currency===sample.currency &&
    !report.skipped && report.count===sample.count && report.other===sample.other &&
    JSON.stringify(report.terms)===JSON.stringify(sample.terms));
}
function display(text,name,fromDemo=false){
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
  el('receipt').hidden=fromDemo;
  if(!fromDemo){
    const match=sameAsDemo(data)?' These values match the fictional demo. The totals are unchanged.':'';
    const result=data.skipped?'Imported with omissions':'Import successful';
    show('receipt',result+' · '+name+' · '+data.count+' data rows, '+data.terms.length+' '+unit+'.'+match);
  }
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
  if(!fromDemo) el('receipt').focus();
}
function update(){
  limit=el('limit').valueAsNumber;
  if(!Number.isFinite(limit)||limit<0){
    show('priority','Invalid');show('flagged','Enter 0 or more');view=[];page=0;render();return;
  }
  const flagged=data.terms.filter(r=>Review.status(r,limit)==='Review');
  show('priority',money(flagged.reduce((s,r)=>s+r.cost,0)));
  show('flagged',flagged.length+' '+(data.kind==='schedule'?'time slot':'group')+(flagged.length===1?'':'s')+' with zero conversions');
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
const maxBytes=10*1024*1024;
const box=el('pasted');
function pasteStatus(message){
  const text=box.value.trim();
  el('loadPaste').disabled=!text;
  const lines=text?text.split(/\r\n|\r|\n/).length:0;
  show('pasteHint',message || (lines
    ? lines+' lines received. Choose Import table to see your results.'
    : 'Waiting for a table. Copy the cells including the column names.'));
}
function pastePanel(open){
  el('pastePanel').hidden=!open;
  el('results').hidden=open;
  el('pasteToggle').setAttribute('aria-expanded',String(open));
  if(!open) box.value='';
  el('readClipboard').disabled=false;
  pasteStatus();
}
function importProblem(name,error){
  show('error','Could not import '+name+'. '+error.message);
  el('error').hidden=false;
  pastePanel(true);
  box.focus();
}
el('pasteToggle').onclick=()=>{
  request++;
  el('error').hidden=true;
  pastePanel(true);
  box.focus();
};
el('cancelPaste').onclick=()=>{
  request++;
  el('error').hidden=true;
  pastePanel(false);
  el('pasteToggle').focus();
};
box.oninput=()=>{
  request++;
  el('error').hidden=true;
  el('readClipboard').disabled=false;
  pasteStatus();
};
function fillBox(text){
  if(!text.trim()) throw Error('No text received. Copy the spreadsheet cells or use Open report for a file.');
  if(new Blob([text]).size>maxBytes) throw Error('Choose a table under 10 MB.');
  box.value=text;
  box.oninput();
  box.focus();
}
el('readClipboard').onclick=async()=>{
  const id=++request;
  el('readClipboard').disabled=true;
  el('error').hidden=true;
  pasteStatus('Waiting for clipboard access…');
  try{
    let text;
    try{ text=await navigator.clipboard.readText(); }
    catch{ throw Error('Clipboard access unavailable. Click inside the box and press Ctrl+V, or right-click and choose Paste.'); }
    if(id===request) fillBox(text);
  }catch(error){
    if(id===request){pasteStatus(error.message);box.focus();}
  }finally{
    if(id===request) el('readClipboard').disabled=false;
  }
};
el('loadPaste').onclick=()=>{
  request++;
  try{
    if(new Blob([box.value]).size>maxBytes) throw Error('Paste a table under 10 MB.');
    display(box.value,'Pasted table');
  }catch(error){importProblem('pasted table',error);}
};
async function readReport(file,preview){
  const id=++request;
  try{
    if(file.size>maxBytes) throw Error('Choose a report under 10 MB.');
    const text=Review.decode(await file.arrayBuffer());
    if(id!==request)return;
    if(preview) fillBox(text);
    else display(text,file.name);
  }catch(e){
    if(request===id) importProblem(file.name+' ('+file.size+' bytes)',e);
  }
}
function pasteFile(files){
  if(files.length!==1 || !/\.(csv|tsv|txt)$/i.test(files[0].name)){
    request++;
    pasteStatus('Choose one CSV, TSV or TXT file, or copy the cells as text.');
    return;
  }
  readReport(files[0],true);
}
// Keep the browser's native paste behavior for spreadsheet text.
box.onpaste=event=>{
  const clip=event.clipboardData;
  if(!clip || clip.getData('text/plain')) return;
  event.preventDefault();
  if(clip.files.length) pasteFile(clip.files);
  else pasteStatus('No readable cells found. Select the table in Excel and copy again.');
};
box.ondragover=event=>{event.preventDefault();box.classList.add('drop');};
box.ondragleave=()=>box.classList.remove('drop');
box.ondrop=event=>{
  box.classList.remove('drop');
  if(!event.dataTransfer.files.length) return;
  event.preventDefault();
  pasteFile(event.dataTransfer.files);
};
el('open').onclick=()=>el('file').click();
el('file').onchange=async()=>{
  const file=el('file').files[0]; if(!file)return;
  el('file').value='';
  await readReport(file,false);
};
el('reset').onclick=()=>{request++;display(Review.demo,'DEMO  /  Fictional data',true);};
el('scheduleDemo').onclick=()=>{request++;display(Review.scheduleDemo,'DEMO  /  Fictional data',true);};
el('reset').click();
