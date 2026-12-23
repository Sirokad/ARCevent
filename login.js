$('#surveyLink').href=sessionLink('index.html');
$('#login').onsubmit=async e=>{e.preventDefault();const b=$('#login button');b.disabled=true;try{await api('/api/login',{email:$('#email').value,key:$('#key').value});location.href=sessionLink(new URLSearchParams(location.search).get('next')==='manage.html'?'manage.html':'present.html')}catch(e){$('#error').textContent=e.message;b.disabled=false}};
