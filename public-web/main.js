const menu=document.querySelector('#menu'),nav=document.querySelector('#navlinks');
menu.addEventListener('click',()=>{const b=nav.classList.toggle('show');menu.setAttribute('aria-expanded',String(b))});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('show');menu.setAttribute('aria-expanded','false')}));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-mode]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));x.querySelector('.modeCheck').hidden=x!==b})}));

// Pure calendar-based check; the DOB stays in this form only.
function ageDecision(day, month, year, now=new Date()){
  if(!day||!month||!year)return 'missing';
  const d=Number(day),m=Number(month),y=Number(year);
  if(!Number.isInteger(d)||!Number.isInteger(m)||!Number.isInteger(y)||y<1900||y>now.getFullYear()||m<1||m>12||d<1||d>31)return 'invalid';
  const date=new Date(y,m-1,d);
  if(date.getFullYear()!==y||date.getMonth()!==m-1||date.getDate()!==d||date>now)return 'invalid';
  let age=now.getFullYear()-y;
  if(now.getMonth()+1<m||(now.getMonth()+1===m&&now.getDate()<d))age--;
  return age>=18?'adult':'underage';
}
const dialog=document.querySelector('#ageDialog'),form=document.querySelector('#ageForm'),error=document.querySelector('#ageError'),exitNotice=document.querySelector('#ageExitNotice');
const day=document.querySelector('#birthDay'),month=document.querySelector('#birthMonth'),year=document.querySelector('#birthYear');
function append(select,value,label){const opt=document.createElement('option');opt.value=String(value);opt.textContent=label;select.appendChild(opt)}
for(let i=1;i<=31;i++)append(day,i,String(i).padStart(2,'0'));
for(let i=1;i<=12;i++)append(month,i,String(i).padStart(2,'0'));
for(let i=new Date().getFullYear();i>=1900;i--)append(year,i,String(i));
function clearForm(){form.reset();error.hidden=true;error.textContent=''}
document.querySelector('#start').addEventListener('click',()=>{clearForm();exitNotice.hidden=true;dialog.showModal()});
document.querySelector('#ageClose').addEventListener('click',()=>dialog.close());
document.querySelector('#ageLeave').addEventListener('click',()=>{clearForm();dialog.close();exitNotice.hidden=false});
dialog.addEventListener('close',clearForm);
form.addEventListener('submit',event=>{
  event.preventDefault();
  const result=ageDecision(day.value,month.value,year.value);
  if(result!=='adult'){error.hidden=false;error.textContent=result==='underage'?'You must be at least 18 to enter.':result==='missing'?'Please select your complete date of birth.':'Please enter a valid date of birth.';return}
  clearForm();dialog.close();
  window.location.assign('https://strangers-se-vc.quietanchovy16.chatgpt.site');
});
