const $=s=>document.querySelector(s);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const PARTS={1:'Working at ARC',2:'Growing ARC together',3:'Your voice'};
const LABELS=['Strongly disagree','Disagree','Neutral','Agree','Strongly agree'];
const pct=(n,t)=>t?Math.round(n/t*100):0;
const PRESENTATION=new URLSearchParams(location.search).get('session')==='2'?2:1;
const QUESTION_IDS={1:['q1','q2','q3','q8','q9'],2:['q4','q5','q6','q7']};
const ACTIVE_QUESTIONS=QUESTIONS.filter(q=>QUESTION_IDS[PRESENTATION].includes(q.id));
const sessionLink=(page)=>page+'?session='+PRESENTATION;
const SESSION='arc_voice_cloud_session_'+location.pathname.replace(/[^/]*$/,'');

function config(){
  const c=window.ARC_CONFIG;
  if(!c||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.url)||!c.key||c.key.startsWith('YOUR-')||c.url.includes('YOUR-')) throw Error('Site setup incomplete. Configure Supabase in config.js.');
  if(c.key.startsWith('sb_secret_')) throw Error('Do not use a secret key in the website.');
  return c;
}
function session(){try{return JSON.parse(localStorage.getItem(SESSION)||'null')}catch{return null}}
function signout(){localStorage.removeItem(SESSION);location.href=sessionLink('login.html')}
async function request(path,body,token){
  const c=config();
  const headers={apikey:c.key,'Content-Type':'application/json'};
  if(token) headers.Authorization='Bearer '+token;
  else if(c.key.startsWith('eyJ')) headers.Authorization='Bearer '+c.key;
  const res=await fetch(c.url.replace(/\/$/,'')+path,{method:'POST',headers,body:JSON.stringify(body||{}),cache:'no-store'});
  let j;
  try{j=await res.json()}catch{throw Error('Unexpected server response. Please retry.')}
  if(!res.ok){const e=Error(j.message||j.msg||j.error_description||j.error||'Request failed');e.status=res.status;throw e}
  return j;
}
async function token(){if(navigator.locks) return navigator.locks.request(SESSION,refreshToken); return refreshToken()}
async function refreshToken(){
  const s=session();
  if(!s?.access_token){location.href=sessionLink('login.html')+'&next='+encodeURIComponent(location.pathname.endsWith('manage.html')?'manage.html':'present.html');throw Error('Host sign-in required.')}
  if(s.expires_at<Date.now()/1000+30){
    try{const r=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh_token});saveSession(r);return r.access_token}
    catch{signout();throw Error('Session expired. Sign in again.')}
  }
  return s.access_token;
}
function saveSession(s){s.expires_at=s.expires_at||Math.floor(Date.now()/1000)+s.expires_in;localStorage.setItem(SESSION,JSON.stringify(s))}
const rpc=(name,body,auth)=>request('/rest/v1/rpc/'+name,body,auth);
async function hostRpc(name,body){try{return await rpc(name,body,await token())}catch(e){if(e.status===401) signout();throw e}}

function aggregate(d,admin){
  const results={},comments=[];
  for(const q of ACTIVE_QUESTIONS){
    const vals=d.rows.map(r=>({id:r.id,v:r.answers[q.id],status:r.moderation?.[q.id]||'pending'})).filter(r=>r.v!==''&&r.v!=null);
    if(q.type==='scale'){
      const counts=[1,2,3,4,5].map(n=>vals.filter(r=>r.v===n).length);
      results[q.id]={count:vals.length,counts,average:vals.length?vals.reduce((s,r)=>s+r.v,0)/vals.length:null};
    }else if(q.type==='yesno'){
      results[q.id]={count:vals.length,yes:vals.filter(r=>r.v==='Yes').length,no:vals.filter(r=>r.v==='No').length};
    }else{
      const notes=vals.filter(r=>r.v).map(r=>({id:r.id,text:r.v}));
      results[q.id]={count:notes.length,notes};
      if(admin) comments.push(...vals.map(r=>({id:r.id,q:q.id,text:r.v,status:r.status})));
    }
  }
  return {open:d.open,round:d.round,presentation:d.presentation,total:d.rows.length,results,comments};
}

async function api(path,body){
  switch(path){
    case '/api/questions': return {...await rpc('arc_session_status',{p_presentation:PRESENTATION}),questions:ACTIVE_QUESTIONS};
    case '/api/submit': return rpc('arc_session_submit',{p_presentation:PRESENTATION,p_device:body.device,p_round:body.round,p_answers:body.answers});
    case '/api/login': {
      const s=await request('/auth/v1/token?grant_type=password',{email:body.email,password:body.key});
      await rpc('arc_host_check',{},s.access_token); saveSession(s); return {ok:true};
    }
    case '/api/results': return aggregate(await hostRpc('arc_session_data',{p_presentation:PRESENTATION,p_all:false}),false);
    case '/api/manage': return aggregate(await hostRpc('arc_session_data',{p_presentation:PRESENTATION,p_all:false}),true);
    case '/api/control': return hostRpc('arc_session_control',{p_presentation:PRESENTATION,p_action:body.action});
    default: throw Error('Unknown request');
  }
}

async function exportCSV(){
  const d=await hostRpc('arc_session_data',{p_presentation:PRESENTATION,p_all:true});
  const cell=v=>{let s=String(v??''); if(typeof v==='string'&&/^[\s]*[=+\-@\t\r]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'};
  const rows=[['Response','Round','Submitted UTC',...ACTIVE_QUESTIONS.map(q=>q.text)],...d.rows.map(r=>[r.id,r.round,r.stamp,...ACTIVE_QUESTIONS.map(q=>r.answers[q.id])])];
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=el('a'); a.href=url; a.download='ARC-Voice-presentation-'+PRESENTATION+'-responses.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
if($('#logout')) $('#logout').onclick=signout;
