import fastify from "fastify";
import jwtPlugin from "./plugins/jwt.js"
import { authRoutes } from "./modules/auth/auth.routes.js";
export async function buildApp() {

    const app = fastify({logger:true});

   await app.register(jwtPlugin);
   await app.register(authRoutes,{prefix:"/api"});

    app.get("/health", async () => {
    return { status: "OK" };
  });

  return app;
    
}