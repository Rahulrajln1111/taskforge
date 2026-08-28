import fp from "fastify-plugin"
import fjwt from "@fastify/jwt"
import { env } from "../config/env.js"

export default fp(async (app)=>{
    app.register(fjwt,{
        secret:env.JWT_SECRET
    });
});