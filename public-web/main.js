const menu=document.querySelector('#menu'),nav=document.querySelector('#navlinks');
menu.addEventListener('click',()=>{const b=nav.classList.toggle('show');menu.setAttribute('aria-expanded',String(b))});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('show');menu.setAttribute('aria-expanded','false')}));
const start=document.querySelector('#start'),notice=document.querySelector('#notice'),adult=document.querySelector('#adult');
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-mode]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));x.querySelector('.modeCheck').hidden=x!==b})}));
adult.addEventListener('change',()=>{if(adult.checked)notice.hidden=true});
start.addEventListener('click',()=>{
  if(!adult.checked){notice.hidden=false;notice.textContent='Please confirm that you are at least 18.';adult.focus();return}
  notice.hidden=true;
  window.location.assign('https://strangers-se-vc.quietanchovy16.chatgpt.site');
});
