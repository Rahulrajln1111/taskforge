import type { FastifyRequest,FastifyReply } from "fastify";
import { error } from 'console';

export async function authenticate(request:FastifyRequest,reply:FastifyReply):Promise<void> {
    
    try{
        
    await request.jwtVerify();

    }
    catch(err){
    return reply.status(401).send({"error":"Unauthorize"});
    }
}