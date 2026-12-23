$('#surveySession').textContent=`Presentation ${PRESENTATION} · ARC 2026`;
$('#surveyLength').textContent=`${ACTIVE_QUESTIONS.length} questions, about two minutes.`;
$('#surveyInstructions').textContent=PRESENTATION===1?'Rate the three statements and share your ideas for ARC.':'Rate the two statements, answer Yes or No and share your ideas.';
let questions=[],round=0,index=0,answers={},device,storage=true;
try{
  device=localStorage.getItem('arc_device_'+location.pathname.replace(/[^/]*$/,''));
  if(!device){
    device=crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(20)),n=>n.toString(16).padStart(2,'0')).join('');
    localStorage.setItem('arc_device_'+location.pathname.replace(/[^/]*$/,''),device);
  }
}catch{
  storage=false;
  device=Array.from(crypto.getRandomValues(new Uint8Array(20)),n=>n.toString(16).padStart(2,'0')).join('');
}

function animateCard(){
  const card=$('#formCard');
  if(!card) return;
  card.classList.remove('slide-panel');
  void card.offsetWidth;
  card.classList.add('slide-panel');
}
function showDone(){$('#intro').hidden=true;$('#form').hidden=true;$('#done').hidden=false}

function render(){
  const q=questions[index];
  $('#part').textContent=`Presentation ${PRESENTATION} · ${PARTS[q.part]}`;
  $('#step').textContent=`${index+1} / ${questions.length}`;
  $('#progress').style.width=`${(index+1)/questions.length*100}%`;
  $('#qtext').textContent=q.text;
  $('#error').textContent='';
  const target=$('#answer');
  target.replaceChildren();

  if(q.type==='scale'||q.type==='yesno'){
    const scale=q.type==='scale', group=el('div',scale?'scale':'yesno');
    const values=scale?[1,2,3,4,5]:['Yes','No'];
    values.forEach((v,i)=>{
      const b=el('button',answers[q.id]===v?'selected':'',v);
      b.type='button';
      b.setAttribute('aria-pressed',String(answers[q.id]===v));
      if(scale) b.setAttribute('aria-label',`${v} – ${LABELS[i]}`);
      b.onclick=()=>{answers[q.id]=v; render();};
      group.append(b);
    });
    target.append(group);
    if(scale){
      const labels=el('div','endlabels');
      labels.append(el('span','','1 · Strongly disagree'),el('span','','5 · Strongly agree'));
      target.append(labels);
    }
  }else{
    const t=el('textarea');
    t.maxLength=500;
    t.placeholder='Share your thoughts… (optional)';
    t.value=answers[q.id]||'';
    t.setAttribute('aria-label',q.text);
    const count=el('p','fine',`${t.value.length}/500 characters`);
    t.oninput=()=>{answers[q.id]=t.value; count.textContent=`${t.value.length}/500 characters`;};
    target.append(t,count);
  }

  $('#back').textContent=index===0?'Home':'Back';
  $('#next').textContent=index===questions.length-1?'Submit my answers':'Next';
  $('#next').disabled=false;
  animateCard();
}

$('#start').onclick=()=>{$('#intro').hidden=true;$('#form').hidden=false;render()};
$('#back').onclick=()=>{if(index===0){$('#form').hidden=true;$('#intro').hidden=false}else{index--;render()}};
$('#next').onclick=async()=>{
  const q=questions[index];
  if(q.type!=='text'&&answers[q.id]===undefined){$('#error').textContent='Please choose an answer before continuing.';return}
  if(index<questions.length-1){index++;render();return}
  $('#next').disabled=true; $('#next').textContent='Submitting…';
  try{
    await api('/api/submit',{device,round,answers});
    try{localStorage.setItem('arc_submitted_'+location.pathname.replace(/[^/]*$/,'')+'_presentation_'+PRESENTATION+'_'+round,'1')}catch{}
    showDone();
  }catch(e){
    $('#error').textContent=e.message; $('#next').disabled=false; $('#next').textContent='Submit my answers';
  }
};

(async()=>{
  try{
    const data=await api('/api/questions');
    questions=data.questions; round=data.round;
    if(storage&&localStorage.getItem('arc_submitted_'+location.pathname.replace(/[^/]*$/,'')+'_presentation_'+PRESENTATION+'_'+round)){showDone();return}
    $('#start').textContent=data.open?'Start survey':'Survey is closed';
    $('#start').disabled=!data.open;
    if(!data.open) {$('#introError').textContent='This presentation is not accepting answers yet. Refresh this page when the presenter opens the survey.';$('#start').disabled=false;$('#start').textContent='Refresh survey';$('#start').onclick=()=>location.reload();}
  }catch(e){
    $('#introError').textContent=e.message;
    $('#start').textContent='Reload to retry';$('#start').disabled=false;$('#start').onclick=()=>location.reload();
  }
})();
