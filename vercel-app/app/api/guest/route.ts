import {db,reply,validOrigin,isModerator} from "../../../lib/moderation";
import {accessStatus,createSecret,GUEST_COOKIE,GUEST_TTL,getGrant,hashGuest} from "../../../lib/guest";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 try{return reply(await accessStatus(req))}catch{return reply({error:"Could not check approval. Try again."},503)}
}
export async function POST(req:Request){
 if(!validOrigin(req)||!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Same-origin JSON requests required."},403);
 try{
  const raw=await req.text();if(raw.length>1000)return reply({error:"Request too large."},413);
  const body=JSON.parse(raw);if(body.action!=="request"||body.adult!==true)return reply({error:"Adult confirmation is required."},400);
  if(isModerator(req))return reply({status:"approved",owner:true});
  const D=db(),now=Date.now(),existing=await getGrant(req);
  // Never create a replacement for a rejected, revoked or banned credential while it exists.
  if(existing&&existing.expires>now)return reply(await accessStatus(req));
  const token=createSecret(),hash=await hashGuest(token),id=crypto.randomUUID(),subject="guest:"+crypto.randomUUID(),ref=createSecret().slice(0,12).toUpperCase();
  // Global caps bound public pending request spam. No automatic approval.
  await D.prepare("INSERT INTO guest_grants(id,token_hash,actor,ref,status,created,expires) SELECT ?,?,?,?,'pending',?,? WHERE (SELECT COUNT(*) FROM guest_grants WHERE status='pending' AND expires>?)<50 AND (SELECT COUNT(*) FROM guest_grants WHERE created>?)<10").bind(id,hash,subject,ref,now,now+GUEST_TTL,now,now-60000).run();
  const created=await D.prepare("SELECT id FROM guest_grants WHERE id=?").bind(id).first();
  if(!created)return reply({error:"Too many requests. Please try later."},429);
  // No date of birth, email, identity document or selfie is transmitted or retained.
  const res=reply({status:"pending",ref,expires:now+GUEST_TTL});
  res.headers.append("Set-Cookie",GUEST_COOKIE+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+(GUEST_TTL/1000));
  return res;
 }catch{return reply({error:"Could not create request. Try again."},503)}
}
