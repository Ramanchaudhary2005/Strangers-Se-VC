import {database} from "./database";
import {ownerAuthorized} from "./owner-auth";
export interface DB {prepare(sql:string):any;batch(stmts:any[]):Promise<any[]>}
export const db=():DB=>database;
export const reply=(data:Record<string,unknown>,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export function validOrigin(req:Request){
 const origin=req.headers.get("origin");if(!origin)return false;
 if(req.headers.get("sec-fetch-site")&&req.headers.get("sec-fetch-site")!=="same-origin")return false;
 if(!process.env.VERCEL)return origin===new URL(req.url).origin;
 const allowed=new Set<string>();
 if(process.env.APP_ORIGIN)allowed.add(process.env.APP_ORIGIN);
 for(const host of [process.env.VERCEL_URL,process.env.VERCEL_BRANCH_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL]){
  if(host&&/^[a-z0-9.-]+\.vercel\.app$/i.test(host))allowed.add("https://"+host);
 }
 return allowed.has(origin);
}
export async function actor(req:Request){return ownerAuthorized(req)?"owner:"+process.env.OWNER_ACTOR_ID:null;}
export function isModerator(req:Request){return ownerAuthorized(req)&&/^[a-f0-9]{64}$/.test(process.env.OWNER_ACTOR_ID||"")}
export const EVIDENCE_TTL=30*86400000;
export function purgeEvidence(D:DB,now:number){return D.prepare("DELETE FROM report_evidence WHERE created < ?").bind(now-EVIDENCE_TTL)}
