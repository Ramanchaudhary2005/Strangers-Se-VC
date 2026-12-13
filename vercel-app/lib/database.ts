import {createClient, type Client, type InValue, type InStatement} from "@libsql/client";
import schema from "./schema.json";
let client:Client|undefined;
let ready:Promise<void>|undefined;
function getClient(){
 if(client)return client;
 const url=process.env.TURSO_DATABASE_URL||process.env.TURSO_URL;
 const authToken=process.env.TURSO_AUTH_TOKEN||process.env.TURSO_DATABASE_AUTH_TOKEN;
 if(!url||(!url.startsWith("file:")&&!authToken))throw new Error("Database configuration unavailable");
 if(url.startsWith("file:")&&process.env.VERCEL)throw new Error("Shared database required");
 return client=createClient({url,authToken});
}
async function getReady(){
 const db=getClient();
 if(!ready)ready=db.batch(schema,"write").then(()=>undefined).catch(error=>{ready=undefined;throw error});
 await ready;return db;
}
class Statement{
 args:InValue[]=[];
 constructor(readonly sql:string){}
 bind(...args:InValue[]){this.args=args;return this}
 statement():InStatement{return {sql:this.sql,args:this.args}}
 async run(){return (await getReady()).execute(this.statement())}
 async first(){return (await this.run()).rows[0]||null}
 async all(){return {results:(await this.run()).rows}}
}
export const database={
 prepare(sql:string){return new Statement(sql)},
 async batch(stmts:Statement[]){return (await getReady()).batch(stmts.map(s=>s.statement()),"write")}
};
