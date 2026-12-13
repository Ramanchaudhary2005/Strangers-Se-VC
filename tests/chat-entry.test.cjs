const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('landing opens guest-verification frontend, not an email or login popup',()=>{
 const handlers={},routes=[];
 const document={querySelector:s=>({'#menu':{addEventListener(){}},'#navlinks':{querySelectorAll:()=>[]},'#start':{addEventListener:(_,fn)=>handlers.start=fn}}[s]),querySelectorAll:()=>[]};
 const window={location:{assign:url=>routes.push(url)}};
 const script=fs.readFileSync(path.join(__dirname,'../public-web/main.js'),'utf8');
 vm.runInNewContext(script,{document,window});handlers.start();
 assert.deepEqual(routes,['https://strangers-se-vc.quietanchovy16.chatgpt.site']);
 const html=fs.readFileSync(path.join(__dirname,'../public-web/index.html'),'utf8');
 assert.ok(html.includes('Owner approval required'));assert.ok(!html.includes('Email beta request'));
});
