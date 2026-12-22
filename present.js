let questions=[],data=null,slide=0,demo=false,revealed=true,lastSignature='',joinURL='',connected=false;
const canvas=$('#canvas');
const palette=['#d9d9ff','#b7b7ff','#8f8fff','#4f4fff','#00008c'];
const noteState={};
let previousCount=null;

function setQR(url){
  try{
    const u=new URL(url);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password) throw Error();
    joinURL=u.href;
    $('#urlinput').value=joinURL;
    $('#joinurl').textContent=joinURL;
    $('#qr').src=arcQR(joinURL);
    try{localStorage.setItem('arc_join_url',joinURL)}catch{}
  }catch{alert('Enter a valid HTTP or HTTPS participant URL.')}
}
$('#applyurl').onclick=()=>setQR($('#urlinput').value);

function sample(){
  const out={};
  const sampleTexts={
    q7:['A shared client referral directory','Clear points of contact for each business','A simple referral process','More internal networking and knowledge sharing','A central CRM for client opportunities','A service directory with contact details'],
    q8:['Better communication across teams','The new structure and clearer responsibilities','More collaboration between departments','A stronger focus on teamwork','Better understanding of our services','More transparency and communication'],
    q9:['Improve communication between departments','More training and career development','A simpler digital approval process','Better collaboration and knowledge sharing','Clearer career growth opportunities','Improve internal systems and communication']
  };
  questions.forEach((q,i)=>{
    if(q.type==='scale'){
      const counts=[2+i%2,3,7,17-i%3,31-i%2+i%3];
      const count=counts.reduce((a,b)=>a+b,0);
      out[q.id]={count,counts,average:counts.reduce((a,b,j)=>a+b*(j+1),0)/count};
    }else if(q.type==='yesno'){
      out[q.id]={count:60,yes:41,no:19};
    }else{
      out[q.id]={count:sampleTexts[q.id].length,notes:sampleTexts[q.id]};
    }
  });
  return {open:true,total:60,round:0,results:out};
}

function current(){return demo?sample():data}
function add(tag,cls,text){const e=el(tag,cls,text);canvas.append(e);return e}
function title(q){add('div','eyebrow',`Part ${q.part} · ${PARTS[q.part]} · Question ${slide} of ${questions.length}`);add('h1','',q.text)}
function empty(text,sub){const b=add('div','empty');b.append(el('h2','',text),el('p','fine',sub))}

function nav(){
  const dots=$('#dots'); dots.replaceChildren();
  for(let i=0;i<=questions.length+1;i++){
    const b=el('button',i===slide?'active':'',i===0?'QR':i===questions.length+1?'Σ':i);
    b.title=i===0?'Join screen':i===questions.length+1?'Summary':`Question ${i}`;
    b.onclick=()=>go(i); dots.append(b);
  }
  $('#prev').disabled=slide===0;
  $('#next').disabled=slide===questions.length+1;
  $('#position').textContent=slide===0?'Join screen':slide===questions.length+1?'Summary':`Question ${slide} / ${questions.length}`;
}
function go(n){slide=Math.max(0,Math.min(questions.length+1,n)); lastSignature=''; nav(); render(true)}
function updateStatus(){
  const d=current(); if(!d) return;
  $('#count').textContent=d.total;
  if(previousCount!==null&&d.total!==previousCount){$('#count').classList.remove('count-pop'); void $('#count').offsetWidth; $('#count').classList.add('count-pop')}
  previousCount=d.total;
  $('#countlabel').textContent=demo?'Sample responses':'Responses received';
  $('#countinfo').textContent=demo?'Illustration only · not stored':d.open?'Updates automatically':'Collection closed';
  const status=$('#live');
  status.replaceChildren(el('span','dot'+(!connected||!d.open?' off':'')),document.createTextNode(demo?' DEMO · Sample data':!connected?' Reconnecting…':d.open?' LIVE · Open':' CLOSED'));
}

function clearTimers(exceptQ){
  Object.entries(noteState).forEach(([k,v])=>{if(k!==exceptQ&&v.timer){clearTimeout(v.timer);v.timer=null}})
}
function ensureNoteState(qid,notes){
  if(!noteState[qid]) noteState[qid]={visible:0,positions:{},timer:null};
  const s=noteState[qid];
  const target=notes.length;
  if(s.visible===0&&target) s.visible=1;
  if(s.visible>target) s.visible=target;
  if(s.visible<target && !s.timer){
    s.timer=setTimeout(()=>{
      s.visible=Math.min(target,s.visible+1);
      s.timer=null;
      if(slide>0&&slide<=questions.length&&questions[slide-1].id===qid) render(true);
    },2000);
  }
  return s;
}

function notePosition(state,index,total){
  if(state.positions[index]) return state.positions[index];
  const cols=total>6?4:(total>3?3:2);
  const col=index%cols, row=Math.floor(index/cols);
  const pos={x:6+col*(84/cols)+Math.random()*4, y:8+row*20+Math.random()*5, r:(Math.random()*8-4)};
  state.positions[index]=pos;
  return pos;
}

function attachDrag(note,state,index,board){
  note.onpointerdown=e=>{
    e.preventDefault();
    const boardRect=board.getBoundingClientRect();
    const noteRect=note.getBoundingClientRect();
    const startX=e.clientX, startY=e.clientY;
    const p={...state.positions[index]};
    note.classList.add('dragging');
    note.setPointerCapture(e.pointerId);
    const move=ev=>{
      const dx=ev.clientX-startX, dy=ev.clientY-startY;
      let x=((noteRect.left-boardRect.left)+dx)/(boardRect.width-noteRect.width)*100;
      let y=((noteRect.top-boardRect.top)+dy)/(boardRect.height-noteRect.height)*100;
      x=Math.max(1,Math.min(99,x)); y=Math.max(1,Math.min(99,y));
      state.positions[index]={x,y,r:p.r};
      note.style.left=x+'%'; note.style.top=y+'%';
    };
    const up=()=>{note.classList.remove('dragging'); note.onpointermove=null; note.onpointerup=null; note.onpointercancel=null;};
    note.onpointermove=move; note.onpointerup=up; note.onpointercancel=up;
  };
}

function renderTextBoard(q,r){
  const notes=r.notes||[];
  add('p','muted',`${r.count} written responses · sticky notes appear one by one every 2 seconds. Drag to rearrange.`);
  if(!notes.length){empty('Ideas are coming in','Written feedback will appear automatically as employees submit.');return}
  const board=add('div','stickyboard');
  const state=ensureNoteState(q.id,notes);
  clearTimers(q.id);
  notes.slice(0,state.visible).forEach((text,index)=>{
    const note=el('article','sticky note-float',text);
    const pos=notePosition(state,index,notes.length);
    note.style.left=pos.x+'%'; note.style.top=pos.y+'%'; note.style.rotate=pos.r+'deg';
    note.style.animationDelay=(index*0.1)+'s';
    attachDrag(note,state,index,board);
    board.append(note);
  });
  const remaining=Math.max(0,notes.length-state.visible);
  const ticker=el('div','notehud',remaining?`${state.visible} shown · ${remaining} more coming`:`${state.visible} shown · all visible`);
  board.append(ticker);
}

function render(force=false){
  const d=current(); if(!d||!questions.length) return;
  updateStatus();
  const q=questions[slide-1];
  const signature=JSON.stringify([slide,revealed,demo,slide===0?null:slide>questions.length?d.results:d.results[q.id]]);
  if(!force&&signature===lastSignature) return;
  lastSignature=signature;
  canvas.replaceChildren();
  canvas.dataset.rating='';
  canvas.classList.toggle('welcome',slide===0);
  canvas.classList.add('animate-stage');
  setTimeout(()=>canvas.classList.remove('animate-stage'),450);

  if(slide===0){
    clearTimers();
    add('div','eyebrow','ARC · Employee event · 2026');
    const h=add('h1',''); h.append(document.createTextNode('Your voice.'),el('br'),el('span','accent','Our future.'));
    add('p','subtitle','Reflect on 2026. Share your ideas. Help shape ARC in 2027.');
    add('p','', 'Scan the QR code to join the conversation.');
    add('p','fine','9 questions · No names requested · About 3 minutes');
    return;
  }
  if(slide>questions.length){
    clearTimers();
    add('div','eyebrow','Together toward 2027');
    add('h1','','Thank you for sharing your voice.');
    if(!revealed){empty('Results are hidden','The presenter can reveal the results.');return}
    const grid=add('div','summarygrid');
    for(const q of questions){
      const r=d.results[q.id]; const b=el('div','summarycard');
      const metric=q.type==='scale'?(r.average===null?'—':r.average.toFixed(2)+' / 5'):q.type==='yesno'?(r.count?pct(r.yes,r.count)+'% Yes':'—'):r.count+' ideas';
      b.append(el('strong','',metric),el('span','',q.text)); grid.append(b);
    }
    return;
  }

  title(q);
  if(!revealed){clearTimers(); empty('Results are hidden','The presenter can reveal the results when ready.'); return}
  const r=d.results[q.id];
  if(!r||!r.count){clearTimers(); empty('Waiting for responses…','Results will appear automatically as employees submit.'); return}

  if(q.type==='scale'){
    clearTimers();
    canvas.dataset.rating=q.id;
    const line=add('div','summaryline');
    const metric=el('div','metric',r.average.toFixed(2)+' '); metric.id='ratingMetric'; metric.append(el('small','','/ 5'));
    const note=el('p','muted',`${r.count} responses · ${pct(r.counts[3]+r.counts[4],r.count)}% agree or strongly agree`); note.id='ratingCount';
    line.append(metric,note);
    const bars=add('div','bars');
    r.counts.forEach((n,i)=>{
      const row=el('div','barrow');
      const track=el('div','track');
      const fill=el('div','fill'); fill.id='bar'+i; fill.style.width='0%'; track.append(fill);
      const num=el('span','num',`${n} · ${pct(n,r.count)}%`); num.id='num'+i;
      row.append(el('span','',`${i+1} · ${LABELS[i]}`),track,num); bars.append(row);
      requestAnimationFrame(()=>{fill.style.width=(n/r.count*100)+'%'});
    });
    return;
  }
  if(q.type==='yesno'){
    clearTimers();
    const wrap=add('div','donutwrap');
    const donut=el('div','donut'); donut.style.background=`conic-gradient(var(--accent) 0 ${r.yes/r.count*100}%, #d9d9ff ${r.yes/r.count*100}% 100%)`;
    const inner=el('div','donutinner',pct(r.yes,r.count)+'%'); inner.append(el('small','','answered Yes')); donut.append(inner);
    const legend=el('div','legend');
    const yes=el('div','',''+r.yes); yes.style.color='var(--accent)'; yes.append(el('small','','Yes · '+pct(r.yes,r.count)+'%'));
    const no=el('div','',''+r.no); no.style.color='var(--ink)'; no.append(el('small','','No · '+pct(r.no,r.count)+'%'));
    legend.append(yes,no,el('p','fine',`${r.count} responses`)); wrap.append(donut,legend); return;
  }
  renderTextBoard(q,r);
}

async function poll(){
  try{data=await api('/api/results'); connected=true; render();}
  catch{connected=false; updateStatus();}
  finally{setTimeout(poll,2500)}
}
$('#prev').onclick=()=>go(slide-1);
$('#next').onclick=()=>go(slide+1);
$('#demo').onclick=()=>{demo=!demo; $('#demo').textContent=demo?'Exit demo':'Demo preview'; render(true)};
function toggleReveal(){revealed=!revealed; $('#reveal').textContent=revealed?'Hide results':'Reveal results'; render(true)}
$('#reveal').onclick=toggleReveal;
async function fullscreen(){
  if(document.fullscreenElement){await document.exitFullscreen();return}
  if(document.body.classList.contains('showmode')){document.body.classList.remove('showmode'); $('#full').textContent='Full screen'; return}
  document.body.classList.add('showmode'); $('#full').textContent='Exit full screen'; try{await document.documentElement.requestFullscreen()}catch{}
}
$('#full').onclick=fullscreen;
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement){document.body.classList.remove('showmode'); $('#full').textContent='Full screen'}});
document.addEventListener('keydown',e=>{
  if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
  const k=e.key.toLowerCase();
  if(k===' '&&['BUTTON','A'].includes(e.target.tagName)) return;
  if(['arrowright','arrowleft',' ','h','f','q'].includes(k)) e.preventDefault();
  if(k==='arrowright'||k===' ') go(slide+1);
  if(k==='arrowleft') go(slide-1);
  if(k==='h') toggleReveal();
  if(k==='f') fullscreen();
  if(k==='q') go(0);
});
(async()=>{
  try{
    const q=await api('/api/questions'); questions=q.questions; await hostRpc('arc_host_check');
    let u=new URL('./',location.href).href; setQR(u); nav(); poll();
  }catch(e){canvas.textContent=e.message}
})();
