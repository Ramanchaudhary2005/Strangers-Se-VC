import {actor, db, isModerator} from "./moderation";
export const GUEST_COOKIE="__Host-ssvc_guest";
export const GUEST_TTL=24*60*60*1000;
const hex=(bytes:Uint8Array)=>Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
export const createSecret=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const hashGuest=async(token:string)=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("ssvc-guest-token-v1:"+token))));
export function guestToken(req:Request){
 const value=req.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(GUEST_COOKIE+"="))?.slice(GUEST_COOKIE.length+1);
 return value&&/^[a-f0-9]{64}$/.test(value)?value:null;
}
export async function getGrant(req:Request){
 const token=guestToken(req);if(!token)return null;
 return await db().prepare("SELECT id,actor,ref,status,created,expires,reviewed FROM guest_grants WHERE token_hash=?").bind(await hashGuest(token)).first();
}
export async function authorizedActor(req:Request,now=Date.now()){
 // Only the verified site owner may use the host identity directly.
 if(isModerator(req))return actor(req);
 const grant=await getGrant(req);
 if(!grant||grant.status!=="approved"||grant.expires<=now)return null;
 return grant.actor as string;
}
export async function accessStatus(req:Request){
 if(isModerator(req)){const a=await actor(req);return {status:a&&await db().prepare("SELECT actor FROM account_bans WHERE actor=?").bind(a).first()?"banned":"approved",owner:true}}
 const grant=await getGrant(req);if(!grant)return {status:"new"};
 const banned=await db().prepare("SELECT actor FROM account_bans WHERE actor=?").bind(grant.actor).first();
 return {status:banned?"banned":grant.expires<=Date.now()?"expired":grant.status,ref:grant.ref,expires:grant.expires};
}
