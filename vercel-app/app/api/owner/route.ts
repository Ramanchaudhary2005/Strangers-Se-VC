import {checkOwnerKey,createOwnerSession,ownerCookie} from "../../../lib/owner-auth";
import {reply,validOrigin} from "../../../lib/moderation";
export const dynamic="force-dynamic";
export async function POST(req:Request){
 if(!validOrigin(req)||!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Same-origin JSON required."},403);
 try{
  const raw=await req.text();if(raw.length>256)return reply({error:"Invalid request."},400);
  const body=JSON.parse(raw);
  if(body.action==="logout"){const r=reply({ok:true});r.headers.append("Set-Cookie",ownerCookie("",0));return r}
  if(body.action!=="login"||!checkOwnerKey(body.key)||!(/^[a-f0-9]{64}$/.test(process.env.OWNER_ACTOR_ID||"")))return reply({error:"Owner credentials not accepted."},403);
  const r=reply({ok:true});r.headers.append("Set-Cookie",ownerCookie(createOwnerSession()));return r
 }catch{return reply({error:"Could not sign in."},503)}
}
