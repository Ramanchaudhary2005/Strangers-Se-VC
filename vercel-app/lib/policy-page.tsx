import {Video,ArrowLeft} from "lucide-react";
import policies from "./policies.json";
export const policyKeys=Object.keys(policies) as (keyof typeof policies)[];
const labels={"privacy-policy":"Privacy Policy",terms:"Terms & Conditions","community-guidelines":"Community Guidelines",about:"About Us",disclaimer:"Disclaimer"};
export default function PolicyPage({kind}:{kind:keyof typeof policies}){
 const p=policies[kind];
 return <><header className="header"><div className="shell nav"><a href="/" className="brand"><span className="logo"><Video size={23}/></span><span>strangers<span className="brandAccent"> se VC</span></span></a><a href="/" className="ghost"><ArrowLeft size={17}/> Home</a></div></header><main className="shell policyShell"><div className="eyebrow">STRANGERS SE VC · INFORMATION</div><h1>{p.title}</h1><p className="policyIntro">{p.intro}</p><article className="policyCard">{p.sections.map(([heading,body])=><section key={heading}><h2>{heading}</h2><p>{body.includes("ramanch7890@gmail.com")?<>{body.split("ramanch7890@gmail.com")[0]}<a href="mailto:ramanch7890@gmail.com">ramanch7890@gmail.com</a>{body.split("ramanch7890@gmail.com")[1]}</>:body}</p></section>)}{kind==="privacy-policy"&&<p><a href="https://vercel.com/docs/analytics/privacy-policy" target="_blank" rel="noopener noreferrer">Vercel Analytics privacy information</a></p>}</article><nav className="policyNav">{policyKeys.map(k=><a href={"/"+k} key={k}>{labels[k]}</a>)}<a href="/#contact">Contact Us</a></nav></main></>
}
