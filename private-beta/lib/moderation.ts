import {env} from "cloudflare:workers";
export interface DB {prepare(sql:string):any;batch(stmts:any[]):Promise<any[]>}
const runtime=()=>env as unknown as {DB:DB;MODERATOR_EMAIL?:string};
export const db=()=>runtime().DB;
export const reply=(data:Record<string,unknown>,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export const validOrigin=(req:Request)=>req.headers.get("origin")===new URL(req.url).origin;
export async function actor(req:Request){
 const id=req.headers.get("oai-authenticated-user-id");
 if(!id||id.length>256)return null;
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("ssvc-account-v1:"+id));
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
}
export function isModerator(req:Request){
 const email=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
 const configured=runtime().MODERATOR_EMAIL?.trim().toLowerCase();
 return !!(req.headers.get("oai-authenticated-user-id")&&configured&&email===configured);
}
export const EVIDENCE_TTL=30*86400000;
export function purgeEvidence(D:DB,now:number){
 return D.prepare("DELETE FROM report_evidence WHERE created < ?").bind(now-EVIDENCE_TTL);
}
