let questions=[],data=null,slide=0,demo=false,revealed=true,lastSignature='',joinURL='',connected=false;
const canvas=$('#canvas');
const palette=['#d9d9ff','#b7b7ff','#8f8fff','#4f4fff','#00008c'];
const noteState={};
let boardKey='',board=null,boardScroll=null,boardHud=null,boardTimer=null,activeNotes=[],activeState=null,dragging=false;
$('#presentationTitle').textContent=`Presentation ${PRESENTATION} · Live results`;
$('#manageLink').href=sessionLink('manage.html');
for(const a of document.querySelectorAll('.session-switch')) if(a.href.endsWith('session='+PRESENTATION)) a.classList.add('current-session');

let previousCount=null;

function setQR(url){
  try{
    const u=new URL(url);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password) throw Error();
    u.searchParams.set('session',String(PRESENTATION)); joinURL=u.href;
    $('#urlinput').value=joinURL;
    $('#joinurl').textContent=joinURL;
    const qrImage=arcQR(joinURL);
    $('#qr').src=qrImage;
    $('#qrLarge').src=qrImage;
    $('#qrDialogUrl').textContent=joinURL;
    $('#qrSession').textContent=`Presentation ${PRESENTATION}`;
    $('#qrOpen').disabled=false;
    try{localStorage.setItem('arc_join_url',joinURL)}catch{}
  }catch{alert('Enter a valid HTTP or HTTPS participant URL.')}
}
$('#applyurl').onclick=()=>setQR($('#urlinput').value);
const qrDialog=$('#qrDialog');
$('#qrOpen').onclick=()=>{if(joinURL&&!qrDialog.open)qrDialog.showModal()};
$('#qrClose').onclick=()=>qrDialog.close();
qrDialog.addEventListener('click',e=>{if(e.target===qrDialog){const r=qrDialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)qrDialog.close()}});
qrDialog.addEventListener('close',()=>$('#qrOpen').focus({preventScroll:true}));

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
      out[q.id]={count:sampleTexts[q.id].length,notes:sampleTexts[q.id].map((text,id)=>({id,text}))};
    }
  });
  return {open:true,total:60,round:0,results:out};
}

function current(){return demo?sample():data}
function add(tag,cls,text){const e=el(tag,cls,text);canvas.append(e);return e}
function title(q){add('div','eyebrow',`Presentation ${PRESENTATION} · ${q.id.toUpperCase()} · ${slide} of ${questions.length}`);add('h1','',q.text)}
function empty(text,sub){const b=add('div','empty');b.append(el('h2','',text),el('p','fine',sub))}

function nav(){
  const dots=$('#dots'); dots.replaceChildren();
  for(let i=0;i<=questions.length+1;i++){
    const b=el('button',i===slide?'active':'',i===0?'QR':i===questions.length+1?'Σ':questions[i-1].id.toUpperCase());
    b.title=i===0?'Join screen':i===questions.length+1?'Summary':questions[i-1].id.toUpperCase();
    b.onclick=()=>go(i); dots.append(b);
  }
  $('#prev').disabled=slide===0;
  $('#next').disabled=slide===questions.length+1;
  $('#position').textContent=slide===0?'Join screen':slide===questions.length+1?'Summary':`${questions[slide-1].id.toUpperCase()} · ${slide} / ${questions.length}`;
  $('#next').textContent=slide===0?'Show results →':'Next →';
}
function go(n){slide=Math.max(0,Math.min(questions.length+1,n)); lastSignature=''; nav(); render(true)}
function updateStatus(){
  const d=current(); if(!d) return;
  $('#count').textContent=d.total;
  if(previousCount!==null&&d.total!==previousCount){$('#count').classList.remove('count-pop'); void $('#count').offsetWidth; $('#count').classList.add('count-pop')}
  previousCount=d.total;
  $('#countlabel').textContent=demo?'Sample responses':'Responses received';
  $('#countinfo').textContent=demo?'Illustration only · not stored':d.open?'Updates automatically':'Collection closed';
  $('#collection').textContent=d.open?'Close survey':'Open survey';
  $('#collection').disabled=demo;
  const status=$('#live');
  status.replaceChildren(el('span','dot'+(!connected||!d.open?' off':'')),document.createTextNode(demo?' DEMO · Sample data':!connected?' Reconnecting…':d.open?' LIVE · Open':' CLOSED'));
}

function clearTimers(){
  if(boardTimer){clearTimeout(boardTimer);boardTimer=null}
  boardKey=''; board=null; boardScroll=null; boardHud=null; activeState=null; activeNotes=[]; dragging=false;
}
function updateBoardHeight(){
  if(!board||!activeState)return;
  const minHeight=Math.max(430,boardScroll.clientHeight||430);
  const bottom=Math.max(0,...Object.values(activeState.positions).map(p=>p.y+244));
  board.style.height=Math.max(minHeight,bottom+20)+'px';
}
function attachDrag(note,handle,state,id){
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0&&e.pointerType==='mouse')return;
    e.preventDefault(); dragging=true;
    const startX=e.clientX,startY=e.clientY,p={...state.positions[id]},startScroll=boardScroll.scrollTop;
    note.classList.add('dragging'); note.style.zIndex=String(++state.z); handle.setPointerCapture(e.pointerId);
    const move=ev=>{
      const x=Math.max(0,Math.min(board.clientWidth-note.offsetWidth,p.x+ev.clientX-startX));
      const y=Math.max(0,Math.min(board.clientHeight-note.offsetHeight,p.y+ev.clientY-startY+boardScroll.scrollTop-startScroll));
      state.positions[id]={x,y}; note.style.left=x+'px'; note.style.top=y+'px';
    };
    const end=()=>{dragging=false;note.classList.remove('dragging');handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);};
    handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
  });
}
function addNote(item,index,animate){
  const state=activeState, id=String(item.id), note=el('article','sticky'+(animate?' note-float':''));
  const handle=el('div','notehandle',`IDEA ${index+1} · DRAG`);
  note.append(handle,el('div','notetext',item.text)); board.append(note);
  const width=note.offsetWidth||230, cols=Math.max(1,Math.floor((board.clientWidth-20)/(width+16)));
  if(!state.positions[id]){
    // Use the first free grid cell, respecting manually moved notes.
    let slot=0,x,y;const occupied=Object.values(state.positions);
    do{x=10+(slot%cols)*(width+16);y=12+Math.floor(slot/cols)*246;slot++;}while(occupied.some(p=>Math.abs(p.x-x)<width+8&&Math.abs(p.y-y)<236));
    state.positions[id]={x,y};
  }
  const pos=state.positions[id];note.style.left=Math.max(0,Math.min(board.clientWidth-width,pos.x))+'px';note.style.top=pos.y+'px';
  attachDrag(note,handle,state,id);updateBoardHeight();
  if(animate&&!dragging&&pos.y+note.offsetHeight>boardScroll.scrollTop+boardScroll.clientHeight)boardScroll.scrollTo({top:Math.max(0,pos.y-12),behavior:'smooth'});
}
function tickNotes(){
  if(!board||!activeState)return;
  const state=activeState;
  if(!dragging){const next=activeNotes.find(n=>!state.shown.has(String(n.id)));if(next){state.shown.add(String(next.id));addNote(next,state.shown.size-1,true)}}
  boardHud.textContent=`${state.shown.size} of ${activeNotes.length} ideas shown · Drag by the top of each note`;
  if(state.shown.size<activeNotes.length&&!boardTimer)boardTimer=setTimeout(()=>{boardTimer=null;tickNotes()},2000);
}
function renderTextBoard(q,r,key){
  activeNotes=r.notes||[];
  if(boardKey===key&&board){
    // Keep existing DOM and positions during polling, including active drags.
    boardHud.textContent=`${activeState.shown.size} of ${activeNotes.length} ideas shown · Drag by the top of each note`;
    if(activeState.shown.size<activeNotes.length&&!boardTimer)boardTimer=setTimeout(()=>{boardTimer=null;tickNotes()},2000);
    return;
  }
  clearTimers(); activeNotes=r.notes||[]; boardKey=key;
  add('p','muted','Written answers appear automatically, one by one every 2 seconds. Drag notes to organize ideas.');
  boardHud=add('p','board-hud','');
  boardScroll=add('div','sticky-scroll'); board=el('div','stickyboard');boardScroll.append(board);
  if(!noteState[key])noteState[key]={shown:new Set(),positions:{},z:1};
  activeState=noteState[key];
  for(const item of activeNotes.filter(n=>activeState.shown.has(String(n.id))))addNote(item,[...activeState.shown].indexOf(String(item.id)),false);
  if(activeState.shown.size===0)tickNotes();else{boardHud.textContent=`${activeState.shown.size} of ${activeNotes.length} ideas shown · Drag by the top of each note`;if(activeState.shown.size<activeNotes.length)boardTimer=setTimeout(()=>{boardTimer=null;tickNotes()},2000)}
}

function render(force=false){
  const d=current(); if(!d||!questions.length) return;
  updateStatus();
  const q=questions[slide-1];
  const signature=JSON.stringify([slide,revealed,demo,slide===0?null:slide>questions.length?d.results:d.results[q.id]]);
  if(!force&&signature===lastSignature) return;
  lastSignature=signature;
  const key=q&&q.type==='text'&&revealed?`${demo?'demo':'live'}:${PRESENTATION}:${d.round}:${q.id}`:'';
  if(key&&boardKey===key&&board&&d.results[q.id]?.count){renderTextBoard(q,d.results[q.id],key);return}
  clearTimers();
  canvas.replaceChildren();
  canvas.dataset.rating='';
  canvas.classList.toggle('welcome',slide===0);
  canvas.classList.add('animate-stage');
  setTimeout(()=>canvas.classList.remove('animate-stage'),450);

  if(slide===0){
    clearTimers();
    add('div','eyebrow',`ARC · Presentation ${PRESENTATION} · 2026`);
    const h=add('h1',''); h.append(document.createTextNode('Your voice.'),el('br'),el('span','accent','Our future.'));
    add('p','subtitle','Reflect on 2026. Share your ideas. Help shape ARC in 2027.');
    add('p','', 'Scan the QR code to join the conversation.');
    add('p','fine',`${questions.length} questions · No names requested · About 2 minutes`);
    const start=add('button','primary start-results','Show results →');start.onclick=()=>go(1);
    return;
  }
  if(slide>questions.length){
    clearTimers();
    add('div','eyebrow','Together toward 2027');
    add('h1','',`Presentation ${PRESENTATION} · Results summary`);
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
  renderTextBoard(q,r,key);
}

async function poll(){
  try{data=await api('/api/results'); connected=true; render();}
  catch{connected=false; updateStatus();}
  finally{setTimeout(poll,2500)}
}
$('#collection').onclick=async()=>{if(demo||!data)return;try{$('#collection').disabled=true;await api('/api/control',{action:data.open?'close':'open'});data=await api('/api/results');render(true)}catch(e){alert(e.message)}finally{$('#collection').disabled=demo}};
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
  if(qrDialog.open)return;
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
    let u=new URL('index.html?session='+PRESENTATION,location.href).href; setQR(u); nav(); poll();
  }catch(e){canvas.textContent=e.message}
})();
