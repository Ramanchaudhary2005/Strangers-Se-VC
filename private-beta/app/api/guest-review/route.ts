import {db,isModerator,reply,validOrigin} from "../../../lib/moderation";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 if(!isModerator(req))return reply({error:"Owner access required."},403);
 try{
  const D=db(),now=Date.now();
  const grants=await D.prepare("SELECT id,ref,status,created,expires,reviewed FROM guest_grants WHERE expires>? ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END,created DESC LIMIT 100").bind(now).all();
  const events=await D.prepare("SELECT grant_id,action,created FROM guest_review_events ORDER BY created DESC LIMIT 100").all();
  return reply({grants:grants.results||[],events:events.results||[]});
 }catch{return reply({error:"Could not load guest requests."},503)}
}
export async function POST(req:Request){
 if(!isModerator(req)||!validOrigin(req))return reply({error:"Owner access required."},403);
 try{
  const raw=await req.text();if(raw.length>1000)return reply({error:"Request too large."},413);
  const {id,action,verifiedAdult}=JSON.parse(raw);
  if(typeof id!=="string"||id.length!==36||!["approve","reject","revoke"].includes(action))return reply({error:"Invalid action."},400);
  if(action==="approve"&&verifiedAdult!==true)return reply({error:"You must independently verify that this person is an adult first."},400);
  const D=db(),now=Date.now(),grant=await D.prepare("SELECT id,status,actor,expires FROM guest_grants WHERE id=?").bind(id).first();
  if(!grant||grant.expires<=now)return reply({error:"This request has expired."},409);
  const from=action==="revoke"?"approved":"pending",to=action==="approve"?"approved":action==="reject"?"rejected":"revoked";
  if(grant.status!==from)return reply({error:"This request is already reviewed."},409);
  if(action==="approve"&&await D.prepare("SELECT actor FROM account_bans WHERE actor=?").bind(grant.actor).first())return reply({error:"This guest is banned."},403);
  const stmts=[D.prepare("UPDATE guest_grants SET status=?,reviewed=? WHERE id=? AND status=? AND expires>?").bind(to,now,id,from,now)];
  if(action==="revoke"){
   stmts.push(D.prepare("UPDATE rooms SET ended=? WHERE ended IS NULL AND (a IN (SELECT id FROM sessions WHERE actor=?) OR b IN (SELECT id FROM sessions WHERE actor=?))").bind(now,grant.actor,grant.actor));
   stmts.push(D.prepare("DELETE FROM signals WHERE room IN (SELECT id FROM rooms WHERE ended=? AND (a IN (SELECT id FROM sessions WHERE actor=?) OR b IN (SELECT id FROM sessions WHERE actor=?)))").bind(now,grant.actor,grant.actor));
   stmts.push(D.prepare("UPDATE sessions SET state='ended',room=NULL WHERE actor=?").bind(grant.actor));
  }
  stmts.push(D.prepare("INSERT INTO guest_review_events(id,grant_id,action,created) VALUES(?,?,?,?)").bind(crypto.randomUUID(),id,action,now));
  await D.batch(stmts);return reply({ok:true});
 }catch{return reply({error:"Could not update request."},503)}
}
