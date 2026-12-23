$('#manageTitle').textContent=`Presentation ${PRESENTATION} · Organizer`;
$('#presentLink').href=sessionLink('present.html');
for(const a of document.querySelectorAll('.session-switch'))if(a.href.endsWith('session='+PRESENTATION))a.classList.add('current-session');
let data=null,questions=[],last='';
function render(){
  if(!data) return;
  $('#status').textContent=data.open?'Open for submissions':'Closed';
  $('#toggle').textContent=data.open?'Close survey':'Open survey';
  $('#stats').textContent=`Presentation ${PRESENTATION} · Round ${data.round} · ${data.total} completed surveys`;
  const comments=data.comments;
  const textQuestions=questions.filter(q=>q.type==='text');
  const filter=$('#filterq').value;
  $('#pending').textContent=`${comments.length} written answers received`;
  const sig=JSON.stringify([comments,filter]); if(last===sig) return; last=sig;
  const list=$('#comments'); list.replaceChildren();
  const shown=comments.filter(c=>filter==='all'||c.q===filter);
  if(!shown.length){list.append(el('p','muted','No comments in this view.'));return}
  shown.forEach(c=>{
    const box=el('article','comment');
    box.append(el('div','eyebrow',`${textQuestions.find(q=>q.id===c.q)?.text||c.q}`),el('p','',c.text));
    list.append(box);
  });
}
async function refresh(){try{data=await api('/api/manage'); render(); $('#error').textContent=''}catch(e){$('#error').textContent=e.message}}
$('#toggle').onclick=async()=>{if(!data)return;try{await api('/api/control',{action:data.open?'close':'open'});await refresh()}catch(e){$('#error').textContent=e.message}};
$('#reset').onclick=async()=>{if(!confirm('Start a new round for this presentation only? The presentation count will reset to zero. Previous answers remain in the export.'))return;try{await api('/api/control',{action:'newround'});await refresh()}catch(e){$('#error').textContent=e.message}};
$('#export').onclick=async e=>{e.preventDefault();try{await exportCSV()}catch(e){$('#error').textContent=e.message}};
$('#filterq').onchange=render;
(async()=>{
  try{
    questions=(await api('/api/questions')).questions;
    const sel=$('#filterq');
    questions.filter(q=>q.type==='text').forEach(q=>{const o=el('option','',q.text);o.value=q.id;sel.append(o)});
    await refresh(); setInterval(refresh,4000);
  }catch(e){$('#error').textContent=e.message}
})();
