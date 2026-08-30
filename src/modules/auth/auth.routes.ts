import type { FastifyInstance } from "fastify";
import * as authController from "../auth/auth.controller.js"
import { authenticate } from "../../middleware/authenticate.js";


export async function authRoutes(app:FastifyInstance) {
    app.post("/auth/register",authController.register);
    app.post("/auth/login",authController.login);
    app.get("/auth/me",{preHandler:[authenticate]},authController.getMe);
    
}