const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('CTA requires 18+ confirmation and opens only the configured restricted beta directly',()=>{
 const handlers={};
 const start={addEventListener:(_,fn)=>handlers.start=fn};
 const adult={checked:false,focus(){this.focused=true},addEventListener:(_,fn)=>handlers.change=fn};
 const notice={hidden:true};
 const menu={addEventListener(){}}, nav={querySelectorAll:()=>[]};
 const routes=[];
 const document={querySelector:key=>({'#start':start,'#adult':adult,'#notice':notice,'#menu':menu,'#navlinks':nav}[key]),querySelectorAll:()=>[]};
 const window={location:{assign:url=>routes.push(url)}};
 const script=fs.readFileSync(path.join(__dirname,'../public-web/main.js'),'utf8');
 vm.runInNewContext(script,{document,window});
 handlers.start(); assert.equal(routes.length,0);assert.equal(notice.hidden,false);assert.equal(adult.focused,true);
 adult.checked=true;handlers.change();assert.equal(notice.hidden,true);handlers.start();
 assert.deepEqual(routes,['https://strangers-se-vc.quietanchovy16.chatgpt.site']);
 const html=fs.readFileSync(path.join(__dirname,'../public-web/index.html'),'utf8');
 assert.ok(!html.includes('id="betaDialog"'));assert.ok(!html.includes('Email beta request'));
 assert.ok(html.includes('Approved adults only'));
});
