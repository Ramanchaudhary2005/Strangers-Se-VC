"use client";
import {useCallback,useEffect,useState} from "react";
type Gate={status:string;ref?:string;expires?:number;owner?:boolean;error?:string};
function adultDate(d:string,m:string,y:string){
 if(!d||!m||!y)return false;
 const day=Number(d),month=Number(m),year=Number(y),now=new Date(),birth=new Date(year,month-1,day);
 if(birth.getFullYear()!==year||birth.getMonth()!==month-1||birth.getDate()!==day||birth>now)return false;
 let age=now.getFullYear()-year;if(now.getMonth()+1<month||(now.getMonth()+1===month&&now.getDate()<day))age--;
 return age>=18;
}
export default function GuestAccess({onGranted}:{onGranted:()=>void}){
 const [gate,setGate]=useState<Gate>({status:"loading"}),[busy,setBusy]=useState(false),[error,setError]=useState(""),[day,setDay]=useState(""),[month,setMonth]=useState(""),[year,setYear]=useState("");
 const refresh=useCallback(async()=>{
  try{const r=await fetch("/api/guest",{cache:"no-store"});const j=await r.json() as Gate;if(!r.ok)throw new Error(j.error||"Unable to check approval.");setGate(j);if(j.status==="approved")onGranted();}catch(e){setGate(x=>x.status==="loading"?{status:"error"}:x);setError(e instanceof Error?e.message:"Could not check approval.")}
 },[onGranted]);
 useEffect(()=>{void refresh();const timer=setInterval(()=>{if(document.visibilityState==="visible")void refresh()},10000);return()=>clearInterval(timer)},[refresh]);
 async function request(e:React.FormEvent){
  e.preventDefault();setError("");
  if(!adultDate(day,month,year)){setError("Enter a valid date of birth. You must be 18 or older.");return}
  setBusy(true);
  try{const r=await fetch("/api/guest",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"request",adult:true})});const j=await r.json() as Gate;if(!r.ok)throw new Error(j.error||"Request failed.");setDay("");setMonth("");setYear("");setGate(j);if(j.status==="approved")onGranted()}catch(e){setError(e instanceof Error?e.message:"Request failed.")}finally{setBusy(false)}
 }
 const now=new Date().getFullYear();
 return <div className="guestGate">
  {gate.status==="loading"&&<p role="status">Checking your access…</p>}
  {gate.status==="pending"&&<><div className="eyebrow">APPROVAL PENDING</div><h2>Wait for owner approval</h2><p>Share this reference privately with the owner so they can verify that you are 18 or older. Do not upload identity documents or share private information here.</p><div className="guestCode">{gate.ref}</div><p className="guestTiny">Keep this browser and tab. We will unlock the chat after the owner approves your request.</p><button className="primary" onClick={()=>void refresh()}>Check approval</button></>}
  {["rejected","revoked","banned"].includes(gate.status)&&<><h2>Chat access unavailable</h2><p>Your request has been declined or access restricted. Contact the owner privately if you think this is a mistake.</p></>}
  {["new","expired","error"].includes(gate.status)&&<><div className="eyebrow">18+ · APPROVED GUESTS ONLY</div><h2>Confirm your age</h2><p>No account or ChatGPT login is needed for guests. The owner must independently verify your age before opening chat.</p><form onSubmit={request} noValidate>
  <div className="guestDates">
   <label>Day<select aria-label="Day" value={day} onChange={e=>setDay(e.target.value)}><option value="">DD</option>{Array.from({length:31},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
   <label>Month<select aria-label="Month" value={month} onChange={e=>setMonth(e.target.value)}><option value="">MM</option>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
   <label>Year<select aria-label="Year" value={year} onChange={e=>setYear(e.target.value)}><option value="">YYYY</option>{Array.from({length:127},(_,i)=><option key={now-i} value={now-i}>{now-i}</option>)}</select></label>
  </div>
  <button className="primary start" disabled={busy} type="submit">{busy?"Submitting…":"I’m 18 or older — request approval"}</button>
  <a className="guestLeave" href="/about">I’m under 18 — leave</a></form><p className="guestTiny">Your DOB stays in this browser. Only an age declaration, anonymous reference and a secure temporary session credential are used. <a href="/privacy-policy">Privacy</a> · <a href="/community-guidelines">Safety rules</a></p></>}
  {error&&<p className="notice" role="alert">{error}</p>}
 </div>;
}
