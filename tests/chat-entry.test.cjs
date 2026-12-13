const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../public-web/main.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../public-web/index.html'),'utf8');
function harness(){
const routes=[],els={};
for(const id of ['menu','navlinks','start','ageDialog','ageForm','ageError','ageExitNotice','birthDay','birthMonth','birthYear','ageClose','ageLeave']){
 els[id]={handlers:{},value:'',hidden:true,addEventListener(k,f){this.handlers[k]=f},querySelectorAll(){return[]},appendChild(){},reset(){for(const p of ['birthDay','birthMonth','birthYear'])els[p].value=''},showModal(){this.open=true},close(){this.open=false;this.handlers.close?.()}};
}
const document={querySelector:s=>els[s.slice(1)],querySelectorAll:()=>[],createElement:()=>({})};
const context={document,window:{location:{assign:url=>routes.push(url)}}};
vm.createContext(context);vm.runInContext(script,context);return{els,routes,context};
}
test('DOB validation at eighteenth birthday and invalid calendar dates',()=>{
 const {context}=harness(),check=context.ageDecision,now=new Date(2026,11,13);
 assert.equal(check('13','12','2008',now),'adult');
 assert.equal(check('14','12','2008',now),'underage');
 assert.equal(check('12','12','2008',now),'adult');
 assert.equal(check('29','2','2007',now),'invalid');
 assert.equal(check('29','2','2008',now),'adult');
 assert.equal(check('29','','2008',now),'missing');
 assert.equal(check('31','2','2000',now),'invalid');
 assert.equal(check('31','12','2026',now),'invalid');
});
test('age form denies empty/underage and opens only restricted beta for adult',()=>{
 const {els,routes}=harness(),submit=()=>els.ageForm.handlers.submit({preventDefault(){}});
 els.start.handlers.click();assert.equal(els.ageDialog.open,true);submit();assert.equal(routes.length,0);
 const now=new Date();els.birthDay.value='1';els.birthMonth.value='1';els.birthYear.value=String(now.getFullYear()-10);submit();assert.equal(routes.length,0);assert.equal(els.ageError.hidden,false);
 els.ageLeave.handlers.click();assert.equal(els.ageDialog.open,false);assert.equal(els.ageExitNotice.hidden,false);
 els.start.handlers.click();els.birthDay.value='1';els.birthMonth.value='1';els.birthYear.value='1990';submit();
 assert.deepEqual(routes,['https://strangers-se-vc.quietanchovy16.chatgpt.site']);assert.equal(els.birthYear.value,'');
 assert.ok(html.includes('id="ageDialog"'));assert.ok(!html.includes('Email beta request'));assert.ok(html.includes('No public stranger matching is enabled.'));
});
