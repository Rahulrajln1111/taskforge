import fastify from "fastify";
import jwtPlugin from "./plugins/jwt.js"
import { authRoutes } from "./modules/auth/auth.routes.js";
import { projectRoutes } from "./modules/projects/project.routes.js";
import { memberRoute } from "./modules/members/member.routes.js";
import { taskRoutes } from "./modules/tasks/task.routes.js";
export interface JwtPayload {
  sub: string;
  email: string;
}


export async function buildApp() {

    const app = fastify({logger:true});
   


   await app.register(jwtPlugin);

    app.get("/health", async () => {
    return { status: "OK" };
  });

   await app.register(authRoutes,{prefix:"/api"});
   await app.register(projectRoutes,{prefix:"/api/v1"});
   await app.register(memberRoute,{prefix:"/api/v1"});
   await app.register(taskRoutes, { prefix: "/api/v1" });

  return app;
    
}