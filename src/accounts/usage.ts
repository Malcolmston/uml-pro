import {pool,verifiedSession} from "./server";
export async function usageRoute(req:Request){
    const headers={"Cache-Control":"private, no-store"};
    if(req.method!=="GET")return new Response("Method not allowed",{status:405,headers});
    try {
        const session=await verifiedSession(req.headers);
        if(!session)return new Response("Sign in required",{status:401,headers});
        const rows=(await pool.query("SELECT model,created_at,hold,cost,settled_at FROM uml_ai_usage WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30",[session.user.id])).rows;
        return Response.json({items:rows.map(r=>({model:r.model,createdAt:r.created_at,cost:r.cost===null?null:Number(r.cost),reserved:r.settled_at?0:Number(r.hold),status:r.settled_at?"settled":"reserved"}))},{headers});
    }catch{return new Response("Usage temporarily unavailable",{status:503,headers});}
}
export default {fetch:usageRoute};
