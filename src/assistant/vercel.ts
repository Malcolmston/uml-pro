import { chat } from "./chat";
import { verifiedSession } from "../accounts/server";
export async function accountChat(req:Request){
    if(req.method!=="POST")return new Response("Method not allowed",{status:405});
    let session;
    try{session=await verifiedSession(req.headers);}catch{return new Response("Session unavailable",{status:503});}
    if(!session)return new Response("Sign in to use the assistant.",{status:401});
    return chat(req,undefined,session.user.id);
}
export default {fetch:accountChat};
