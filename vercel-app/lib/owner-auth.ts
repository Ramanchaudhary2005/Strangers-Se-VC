import {createHash,createHmac,randomBytes,timingSafeEqual} from "node:crypto";
export const OWNER_COOKIE="__Host-ssvc_owner";
const secureKey=()=>/^[a-fA-F0-9]{64}$/.test(process.env.OWNER_ACCESS_KEY||"")?process.env.OWNER_ACCESS_KEY:null;
export function checkOwnerKey(value:unknown){
 const key=secureKey();if(!key||typeof value!=="string"||!(/^[a-fA-F0-9]{64}$/.test(value)))return false;
 return timingSafeEqual(createHash("sha256").update(value).digest(),createHash("sha256").update(key).digest());
}
function signature(value:string,key:string){return createHmac("sha256",key).update("ssvc-owner-v1:"+value).digest("hex")}
export function createOwnerSession(now=Date.now()){
 const key=secureKey();if(!key)throw Error("Owner authentication unavailable");
 const value=String(now+8*3600000)+"."+randomBytes(32).toString("hex");
 return value+"."+signature(value,key)
}
export function ownerAuthorized(req:Request,now=Date.now()){
 const key=secureKey();
 const token=req.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(OWNER_COOKIE+"="))?.slice(OWNER_COOKIE.length+1);
 if(!key||!token||!/^\d{13}\.[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token))return false;
 const [exp,nonce,sig]=token.split(".");
 return Number(exp)>now&&Number(exp)<=now+8*3600000&&timingSafeEqual(Buffer.from(sig,"hex"),Buffer.from(signature(exp+"."+nonce,key),"hex"))
}
export const ownerCookie=(token:string,maxAge=28800)=>OWNER_COOKIE+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+maxAge;
