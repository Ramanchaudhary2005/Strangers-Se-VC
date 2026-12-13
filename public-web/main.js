const menu=document.querySelector('#menu'),nav=document.querySelector('#navlinks');
menu.addEventListener('click',()=>{const b=nav.classList.toggle('show');menu.setAttribute('aria-expanded',String(b))});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('show');menu.setAttribute('aria-expanded','false')}));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-mode]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));x.querySelector('.modeCheck').hidden=x!==b})}));
document.querySelector('#start').addEventListener('click',()=>window.location.assign('https://strangers-se-vc.quietanchovy16.chatgpt.site'));
