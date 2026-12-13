const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
const ts=require('typescript');
const db=new DatabaseSync(':memory:');
for(const p of ['drizzle/0000_sessions.sql','drizzle/0001_moderation.sql','drizzle/0002_guest_approval.sql'])db.exec(fs.readFileSync(p,'utf8').replace(/--> statement-breakpoint/g,''));
function prepare(sql){
 let values=[];
 const stmt=db.prepare(sql);
 return {bind(...args){values=args;return this},first(){return Promise.resolve(stmt.get(...values)||null)},all(){return Promise.resolve({results:stmt.all(...values)})},run(){return Promise.resolve(stmt.run(...values))},_run(){return stmt.run(...values)}};
}
const D={prepare,async batch(stmts){db.exec('BEGIN');try{const out=stmts.map(s=>s._run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
const env={DB:D,MODERATOR_EMAIL:'moderator@example.test'};
function loadTS(path,requires){const src=fs.readFileSync(path,'utf8');const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const mod={exports:{}};new Function('require','module','exports',out)(k=>{if(k in requires)return requires[k];throw Error(k)},mod,mod.exports);return mod.exports;}
const lib=loadTS('lib/moderation.ts',{'cloudflare:workers':{env}});
const guestLib=loadTS('lib/guest.ts',{'./moderation':lib});
const session=loadTS('app/api/session/route.ts',{'../../../lib/moderation':lib,'../../../lib/guest':guestLib});
const guest=loadTS('app/api/guest/route.ts',{'../../../lib/moderation':lib,'../../../lib/guest':guestLib});
const review=loadTS('app/api/guest-review/route.ts',{'../../../lib/moderation':lib});
const cookies=new Map();
const mod=loadTS('app/api/moderation/route.ts',{'../../../lib/moderation':lib});
const origin='https://test.example';
function req(path,user,email,body,overrideOrigin=origin){const headers={'Content-Type':'application/json',origin:overrideOrigin};if(cookies.has(user))headers.cookie=cookies.get(user);if(user)headers['oai-authenticated-user-id']=user;if(email)headers['oai-authenticated-user-email']=email;return new Request(origin+path,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})})}
async function post(user,body){const res=await session.POST(req('/api/session',user,user+'@example.test',body));return {code:res.status,data:await res.json()}}
async function getMod(user,email){const res=await mod.GET(req('/api/moderation',user,email));return {code:res.status,data:await res.json()}}
async function action(id,action,originOverride){const res=await mod.POST(req('/api/moderation','admin','moderator@example.test',{id,action},originOverride));return {code:res.status,data:await res.json()}}
async function makeGuest(user){
 const res=await guest.POST(req('/api/guest',user,user+'@example.test',{action:'request',adult:true}));
 assert.equal(res.status,200);const p=await res.json();assert.equal(p.status,'pending');
 const cookie=res.headers.get('set-cookie');assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);
 cookies.set(user,cookie.split(';')[0]);
 const row=await review.GET(req('/api/guest-review','admin','moderator@example.test'));const g=(await row.json()).grants.find(x=>x.ref===p.ref);assert.ok(g);
 assert.equal((await post(user,{action:'join',adult:true,mode:'text',lang:'Any'})).code,401);
 const unauth=await review.POST(req('/api/guest-review',user,user+'@example.test',{id:g.id,action:'approve',verifiedAdult:true}));assert.equal(unauth.status,403);
 const noAttest=await review.POST(req('/api/guest-review','admin','moderator@example.test',{id:g.id,action:'approve'}));assert.equal(noAttest.status,400);
 const ok=await review.POST(req('/api/guest-review','admin','moderator@example.test',{id:g.id,action:'approve',verifiedAdult:true}));assert.equal(ok.status,200);
 assert.equal((await (await guest.GET(req('/api/guest',user,user+'@example.test'))).json()).status,'approved');
 return g;
}
test('manual guest verification, reports, persistent blocks, moderator permissions, ban and audit',async()=>{
 assert.equal((await post(null,{action:'join',adult:true,mode:'text',lang:'Any'})).code,401);
 assert.equal((await post('not-approved',{action:'join',adult:true,mode:'text',lang:'Any'})).code,401);
 const ga=await makeGuest('alice'),gb=await makeGuest('bob');
 const a=(await post('alice',{action:'join',adult:true,mode:'text',lang:'Any'})).data;
 const b=(await post('bob',{action:'join',adult:true,mode:'text',lang:'Any'})).data;
 const p=(await post('alice',{...a,action:'poll',after:0})).data;assert.equal(p.state,'paired');
 const q=(await post('bob',{...b,action:'poll',after:0})).data;assert.equal(q.room,p.room);
 assert.equal((await post('bob',{...b,action:'signal',room:q.room,kind:'text',payload:'test message'})).code,200);
 assert.equal((await post('alice',{...a,action:'report',category:'Spam or scam'})).code,200);
 assert.equal((await post('bob',{...b,action:'poll',after:0})).data.state,'ended');
 assert.equal((await getMod('alice','alice@example.test')).code,403);
 assert.equal((await getMod(null,'moderator@example.test')).code,403);
 let r=await getMod('admin','moderator@example.test');assert.equal(r.code,200);assert.equal(r.data.reports.length,1);assert.equal(r.data.evidence[0].text,'test message');
 const id=r.data.reports[0].id;assert.equal((await action(id,'ban','https://evil.example')).code,403);
 const a2=(await post('alice',{action:'join',adult:true,mode:'text',lang:'Any'})).data;
 const b2=(await post('bob',{action:'join',adult:true,mode:'text',lang:'Any'})).data;
 assert.equal((await post('alice',{...a2,action:'poll',after:0})).data.state,'waiting');
 assert.equal((await post('bob',{...b2,action:'poll',after:0})).data.state,'waiting');
 assert.equal((await action(id,'ban')).code,200);
 assert.equal((await post('bob',{action:'join',adult:true,mode:'text',lang:'Any'})).code,403);
 assert.equal((await post('bob',{...b2,action:'poll',after:0})).code,403);
 r=await getMod('admin','moderator@example.test');assert.equal(r.data.reports[0].banned,1);assert.equal(r.data.events[0].action,'ban');
 assert.equal((await action(id,'unban')).code,200);
 assert.equal((await post('bob',{action:'join',adult:true,mode:'text',lang:'Any'})).code,200);
 r=await getMod('admin','moderator@example.test');assert.equal(r.data.reports[0].banned,0);assert.equal(r.data.events.length,2);
 const revoke=await review.POST(req('/api/guest-review','admin','moderator@example.test',{id:gb.id,action:'revoke'}));assert.equal(revoke.status,200);
 assert.equal((await post('bob',{action:'join',adult:true,mode:'text',lang:'Any'})).code,401);
 assert.equal((await (await guest.GET(req('/api/guest','bob','bob@example.test'))).json()).status,'revoked');
 const outsider=await review.GET(req('/api/guest-review','outside','outside@example.test'));assert.equal(outsider.status,403);
 const ev=(await (await review.GET(req('/api/guest-review','admin','moderator@example.test'))).json()).events;assert.equal(ev.length,3);
});
