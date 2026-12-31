/** Integration tests against the isolated development database only. */
import {pool,auth} from "../src/accounts/server";
import {databaseUrlFor} from "../src/accounts/database-config";
import {projects} from "../src/projects/route";
import {blankSnapshot} from "../src/projects/contracts";
if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="development"||databaseUrlFor(process.env)!==process.env.UMLDEV_DATABASE_URL)throw Error("Use only the isolated development database.");
const origin="https://dev.umlpro.app",ids:string[]=[];
const check=(ok:boolean,label:string)=>{if(!ok)throw Error(label);console.log("PASS "+label);};
async function signup(){
 const username="projectqa_"+crypto.randomUUID().slice(0,8);
 const r=await auth.handler(new Request(origin+"/api/auth/sign-up/email",{method:"POST",headers:{origin,host:"dev.umlpro.app","content-type":"application/json"},body:JSON.stringify({name:"Project smoke test",username,age:30,password:crypto.randomUUID(),email:""})}));
 if(!r.ok)throw Error("Creating isolated test user failed ("+r.status+")");
 const data=await r.json();ids.push(data.user.id);
 return {username,cookie:r.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ")};
}
async function request(cookie:string,query="",body?:unknown){
 return projects(new Request(origin+"/api/projects"+query,{method:body===undefined?"GET":"POST",headers:{origin,host:"dev.umlpro.app",cookie,"content-type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)}));
}
try{
 const a=await signup(),b=await signup();
 check((await request("")).status===401,"anonymous list denied");
 const initial={action:"create",clientId:"first",name:"Initial diagram",description:"QA",snapshot:blankSnapshot};
 let r=await request(a.cookie,"",initial);check(r.status===201,"create account-scoped cloud project");
 const draft=await r.json(),id=draft.id;
 check((await request(b.cookie,"?id="+id)).status===404,"different account cannot read an unshared project");
 const duplicate=await (await request(a.cookie,"",initial)).json();
 check(duplicate.id===id,"repeated legacy import is idempotent");
 const separate=await (await request(b.cookie,"",initial)).json();
 check(separate.id!==id,"same legacy ID never crosses accounts");
 r=await request(a.cookie,"",{action:"invite",id,username:b.username,role:"viewer"});check(r.ok,"owner can share privately");
 check((await request(b.cookie,"?id="+id)).ok,"invited viewer can read");
 const edit={action:"save",id,revision:1,snapshot:{...blankSnapshot,diagram:{...blankSnapshot.diagram,nodes:[{id:"Example",kind:"class",level:0}]}}};
 check((await request(b.cookie,"",edit)).status===403,"viewer cannot edit");
 check((await request(b.cookie,"?id="+id+"&history")).status===403,"private history owner-only");
 check((await request(a.cookie,"",{action:"invite",id,username:b.username,role:"editor"})).ok,"owner upgrades collaborator");
 r=await request(b.cookie,"",edit);check(r.ok,"editor can write");
 const updated=await r.json();check(updated.revision===2,"revision increments on save");
 check((await request(a.cookie,"",edit)).status===409,"stale revision cannot overwrite");
 check((await request(b.cookie,"",{action:"publish",id})).status===403,"editor cannot publish");
 const pub=await (await request(a.cookie,"",{action:"publish",id})).json();
 check((await request("","",{action:"publicRead",token:pub.token})).ok,"public link reads only current diagram");
 check((await request(a.cookie,"",{action:"unpublish",id})).ok,"owner can revoke public link");
 check((await request("","",{action:"publicRead",token:pub.token})).status===404,"revoked public link fails");
 check((await request(a.cookie,"",{action:"revoke",id,username:b.username})).ok,"owner revokes editor");
 check((await request(b.cookie,"?id="+id)).status===404,"revoked collaborator cannot read");
 r=await request(a.cookie,"",{action:"restore",id,revision:2,version:1});
 check(r.ok&&(await r.json()).snapshot.diagram.nodes.length===0,"restore creates new version");
 check((await request(a.cookie,"",{action:"delete",id,revision:3})).ok,"owner soft deletes");
 check((await request(a.cookie,"?id="+id)).status===404,"removed project unavailable");
 check((await request(a.cookie,"",{action:"undelete",id})).ok,"undo removes deletion marker");
 check((await request(a.cookie,"?id="+id)).ok,"restored project available");
 const list=await (await request(a.cookie)).json();
 check(list.projects.length===1&&!list.projects[0].snapshot,"workspace list excludes diagram payloads");
}finally{
 for(const id of ids)await pool.query('DELETE FROM "user" WHERE id=$1 AND name=$2',[id,"Project smoke test"]);
 await pool.end();
}
