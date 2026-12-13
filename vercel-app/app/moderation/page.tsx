"use client";
import {useCallback,useEffect,useState} from "react";
type Report={id:string;category:string;status:string;created:number;reviewed:number|null;subject:string|null;account_linked:number;banned:number};
type Event={report_id:string;action:string;created:number};
type Grant={id:string;ref:string;status:string;created:number;expires:number;reviewed:number|null};
type GuestEvent={grant_id:string;action:string;created:number};
type Evidence={report_id:string;sender_role:string;text:string;created:number};
const clock=(ms:number)=>new Date(ms).toLocaleString("en-IN");
export default function Moderation(){
 const [key,setKey]=useState("");
 const [reports,setReports]=useState<Report[]>([]),[events,setEvents]=useState<Event[]>([]),[evidence,setEvidence]=useState<Evidence[]>([]);
 const [grants,setGrants]=useState<Grant[]>([]),[guestEvents,setGuestEvents]=useState<GuestEvent[]>([]),[verified,setVerified]=useState<Record<string,boolean>>({});
 const [error,setError]=useState(""),[busy,setBusy]=useState(true),[actionBusy,setActionBusy]=useState(""),[filter,setFilter]=useState("pending"),[allowed,setAllowed]=useState(false);
 const load=useCallback(async()=>{
  setBusy(true);setError("");
  try{const r=await fetch("/api/moderation",{cache:"no-store"});const j=await r.json() as {error?:string;reports:Report[];events:Event[];evidence:Evidence[]};if(!r.ok){setAllowed(false);throw new Error(j.error||"Could not load reports.")}
   setAllowed(true);setReports(j.reports);setEvents(j.events);setEvidence(j.evidence);
   const g=await fetch("/api/guest-review",{cache:"no-store"});const v=await g.json() as {error?:string;grants:Grant[];events:GuestEvent[]};if(!g.ok)throw new Error(v.error||"Could not load guest approvals.");setGrants(v.grants);setGuestEvents(v.events);
  }catch(e){setError(e instanceof Error?e.message:"Could not load reports.")}finally{setBusy(false)}
 },[]);
 useEffect(()=>{void load()},[load]);
 async function review(id:string,action:string){
  if((action==="ban"||action==="unban")&&!window.confirm(action==="ban"?"Ban this account and end its active chats?":"Lift this account’s ban?"))return;
  setActionBusy(id);setError("");
  try{const r=await fetch("/api/moderation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,action})});const j=await r.json() as {error?:string;reports:Report[];events:Event[];evidence:Evidence[]};if(!r.ok)throw new Error(j.error||"Review failed.");await load()}catch(e){setError(e instanceof Error?e.message:"Review failed.")}finally{setActionBusy("")}
 }
 async function guestReview(id:string,action:string){
  if(action==="approve"&&!verified[id])return;
  setActionBusy(id);setError("");
  try{const r=await fetch("/api/guest-review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,action,verifiedAdult:action==="approve"&&verified[id]===true})});const j=await r.json() as {error?:string};if(!r.ok)throw new Error(j.error||"Review failed.");setVerified(x=>({...x,[id]:false}));await load()}catch(e){setError(e instanceof Error?e.message:"Could not review request.")}finally{setActionBusy("")}
 }
 async function ownerLogin(e:React.FormEvent){e.preventDefault();setError("");setBusy(true);try{const r=await fetch("/api/owner",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"login",key})});setKey("");if(!r.ok)throw Error("Owner credentials not accepted.");await load()}catch(e){setError(e instanceof Error?e.message:"Login failed.");setBusy(false)}}
 async function ownerLogout(){await fetch("/api/owner",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"logout"})});setAllowed(false);setReports([]);setEvidence([]);setGrants([]);setEvents([]);setGuestEvents([]);await load()}
 const rows=reports.filter(x=>filter==="all"||(filter==="banned"?!!x.banned:x.status===filter));
 return <main className="shell modPage">
  <div className="modTitle"><div><div className="eyebrow">OWNER ONLY · PRIVATE BETA</div><h1>Safety & moderation</h1><p>Approve adults you have independently verified, review reports, and enforce restrictions. No live camera monitoring.</p></div><a className="ghost" href="/">Back to chat</a></div>
  {error&&<p className="modError" role="alert">{error}</p>}
  {busy&&!allowed&&<p role="status">Loading moderation access…</p>}
  {!busy&&!allowed&&<form onSubmit={ownerLogin} className="modCard"><label>Owner access key <input type="password" value={key} onChange={e=>setKey(e.target.value)} autoComplete="current-password" required maxLength={64}/></label> <button className="primary" type="submit">Owner sign in</button></form>}
  {allowed&&<><button className="ghost" onClick={()=>void ownerLogout()}>Sign out</button>
  <section className="modCard" style={{marginBottom:20}}><div className="modReportHeader"><div><h2>Guest approvals</h2><p>Match the reference to someone you personally know and independently confirm they are 18+. Never approve a request just because the visitor entered a date of birth. Decline unknown individuals. No verification documents should be uploaded here.</p></div><button className="ghost" onClick={()=>void load()} disabled={busy}>Refresh approvals</button></div>
  {grants.length===0?<p>No active guest requests.</p>:grants.map(g=><div key={g.id} className="guestReview"><div><strong>{g.ref}</strong><span className="modTag">{g.status}</span></div><p>Requested {clock(g.created)} · Expires {clock(g.expires)}</p>{g.status==="pending"&&<><label className="approvalCheck"><input type="checkbox" checked={!!verified[g.id]} onChange={e=>setVerified(v=>({...v,[g.id]:e.target.checked}))}/> I independently confirmed this identified person is 18+ and may join the approved beta.</label><div className="modActions"><button className="ghost" disabled={!!actionBusy} onClick={()=>void guestReview(g.id,"reject")}>Reject</button><button className="primary" disabled={!!actionBusy||!verified[g.id]} onClick={()=>void guestReview(g.id,"approve")}>Approve adult</button></div></>}{g.status==="approved"&&<div className="modActions"><button className="modDanger" disabled={!!actionBusy} onClick={()=>void guestReview(g.id,"revoke")}>Revoke access</button></div>}</div>)}
  <details><summary>Guest approval audit log</summary>{guestEvents.length?guestEvents.map((e,i)=><div className="modEvent" key={i}><strong>{e.action}</strong><span>{clock(e.created)} · Request {e.grant_id.slice(0,8)}</span></div>):<p>No guest review actions yet.</p>}</details></section>
  <div className="modStats"><article><strong>{reports.filter(x=>x.status==="pending").length}</strong><span>Pending reports</span></article><article><strong>{new Set(reports.filter(x=>x.banned).map(x=>x.subject)).size}</strong><span>Banned accounts in recent reports</span></article><article><strong>{reports.length}</strong><span>Recent reports</span></article></div>
  <div className="modToolbar"><label>Report status <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="pending">Pending</option><option value="banned">Banned accounts</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="all">All recent</option></select></label><button className="ghost" onClick={()=>void load()} disabled={busy}>Refresh</button></div>
  <section className="modReports" aria-label="Reports">
    {rows.length===0?<article className="modCard"><h2>No {filter==="all"?"recent":filter} reports</h2><p>Reports from the private beta will appear here when submitted.</p></article>:rows.map(r=><article className="modCard" key={r.id}>
      <div className="modReportHeader"><div><h2>{r.category}</h2><p>{clock(r.created)} · Account {r.subject??"not linked (older report)"}</p></div><span className="modTag">{r.banned?"Account banned":r.status}</span></div>
      <details><summary>Recent text evidence ({evidence.filter(e=>e.report_id===r.id).length})</summary><p>Last ten text messages at time of reporting, if available. No media is saved.</p>{evidence.filter(e=>e.report_id===r.id).reverse().map((e,i)=><p key={i} className="modEvidence"><strong>{e.sender_role}: </strong>{e.text}</p>)}</details>
      <div className="modActions">{r.status==="pending"&&<><button className="ghost" disabled={!!actionBusy} onClick={()=>void review(r.id,"resolve")}>Resolve</button><button className="ghost" disabled={!!actionBusy} onClick={()=>void review(r.id,"dismiss")}>Dismiss</button></>}{r.account_linked===1&&(!r.banned?<button className="modDanger" disabled={!!actionBusy} onClick={()=>void review(r.id,"ban")}>Ban account</button>:<button className="ghost" disabled={!!actionBusy} onClick={()=>void review(r.id,"unban")}>Lift ban</button>)}</div>
    </article>)}
  </section>
  <section className="modCard"><h2>Moderation audit log</h2>{events.length?events.map((e,i)=><div className="modEvent" key={i}><strong>{e.action}</strong><span>{clock(e.created)} · Report {e.report_id.slice(0,8)}</span></div>):<p>No actions recorded yet.</p>}</section></>}
 </main>;
}
