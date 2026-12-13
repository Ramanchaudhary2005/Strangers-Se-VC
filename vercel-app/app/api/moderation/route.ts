import {db,isModerator,purgeEvidence,reply,validOrigin} from "../../../lib/moderation";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 if(!isModerator(req))return reply({error:"Moderator access required."},403);
 try{
  const D=db();
  await purgeEvidence(D,Date.now()).run();
  const reports=await D.prepare("SELECT r.id,r.category,r.status,r.created,r.reviewed,substr(r.reported_actor,1,12) AS subject,CASE WHEN r.reported_actor IS NULL THEN 0 ELSE 1 END AS account_linked,CASE WHEN b.actor IS NULL THEN 0 ELSE 1 END AS banned FROM reports r LEFT JOIN account_bans b ON r.reported_actor=b.actor ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.created DESC LIMIT 100").all();
  const events=await D.prepare("SELECT report_id,action,created FROM moderation_events ORDER BY created DESC LIMIT 100").all();
  const evidence=await D.prepare("SELECT report_id,sender_role,payload,created FROM report_evidence WHERE report_id IN (SELECT id FROM reports ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END,created DESC LIMIT 100) ORDER BY rowid DESC").all();
  return reply({reports:reports.results||[],events:events.results||[],evidence:(evidence.results||[]).map((x:any)=>({report_id:x.report_id,sender_role:x.sender_role,text:parseText(x.payload),created:x.created}))});
 }catch{return reply({error:"Could not load reports."},503)}
}
function parseText(payload:string){try{const v=JSON.parse(payload);return typeof v==="string"?v.slice(0,500):""}catch{return ""}}
export async function POST(req:Request){
 if(!isModerator(req)||!validOrigin(req))return reply({error:"Moderator access required."},403);
 try{
  const raw=await req.text();if(raw.length>1024)return reply({error:"Request too large."},413);
  const {id,action}=JSON.parse(raw);if(typeof id!=="string"||id.length!==36||!["resolve","dismiss","ban","unban"].includes(action))return reply({error:"Invalid review action."},400);
  const D=db(),now=Date.now(),r=await D.prepare("SELECT id,status,reported_actor FROM reports WHERE id=?").bind(id).first();
  if(!r)return reply({error:"Report not found."},404);
  if((action==="ban"||action==="unban")&&!r.reported_actor)return reply({error:"This older report is not linked to an account."},409);
  const stmts=[];
  if(action==="ban"){
   stmts.push(D.prepare("INSERT OR IGNORE INTO account_bans(actor,created,report_id) VALUES(?,?,?)").bind(r.reported_actor,now,id));
   stmts.push(D.prepare("UPDATE rooms SET ended=? WHERE ended IS NULL AND (a IN (SELECT id FROM sessions WHERE actor=?) OR b IN (SELECT id FROM sessions WHERE actor=?))").bind(now,r.reported_actor,r.reported_actor));
   stmts.push(D.prepare("DELETE FROM signals WHERE room IN (SELECT id FROM rooms WHERE ended=? AND (a IN (SELECT id FROM sessions WHERE actor=?) OR b IN (SELECT id FROM sessions WHERE actor=?)))").bind(now,r.reported_actor,r.reported_actor));
   stmts.push(D.prepare("UPDATE sessions SET state='ended',room=NULL WHERE actor=?").bind(r.reported_actor));
  }
  if(action==="unban")stmts.push(D.prepare("DELETE FROM account_bans WHERE actor=?").bind(r.reported_actor));
  if(action!=="unban")stmts.push(D.prepare("UPDATE reports SET status=?,reviewed=? WHERE id=?").bind(action==="ban"?"banned":action==="dismiss"?"dismissed":"resolved",now,id));
  stmts.push(D.prepare("INSERT INTO moderation_events(id,report_id,action,created) VALUES(?,?,?,?)").bind(crypto.randomUUID(),id,action,now));
  await D.batch(stmts);return reply({ok:true});
 }catch{return reply({error:"Could not update report."},503)}
}
