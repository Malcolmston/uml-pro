import {languageOfFile} from "./languages";
import type {Source} from "./importers";
/** Accept only a public source file URL at GitHub; never send account credentials. */
export function githubRawUrl(input:string){
 const url=new URL(input.trim());
 if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash)throw Error("Use a public GitHub file URL without a query or fragment.");
 let segments=url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
 if(url.hostname==="github.com"&&segments[2]==="blob")segments=segments.filter((_,i)=>i!==2);
 else if(url.hostname!=="raw.githubusercontent.com")throw Error("Use a GitHub file or raw file URL.");
 if(segments.length<4||segments.some(s=>!s||s==="."||s===".."||/[\/\\\u0000-\u001f]/.test(s)))throw Error("Invalid GitHub file URL.");
 if(!languageOfFile(segments.at(-1)!))throw Error("That source-file language is not supported.");
 return {url:"https://raw.githubusercontent.com/"+segments.map(encodeURIComponent).join("/"),language:languageOfFile(segments.at(-1)!)!.id};
}
export async function fetchGithubFile(input:string):Promise<Source>{
 const file=githubRawUrl(input);
 const response=await fetch(file.url,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok||!response.body)throw Error("Public GitHub file unavailable.");
 const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,code="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>250000){await reader.cancel();throw Error("File is too large.");}code+=decoder.decode(value,{stream:true});}}finally{reader.releaseLock();}
 return {language:file.language,code:code+decoder.decode()};
}
