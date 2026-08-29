import type { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import * as projectController from "./project.controller.js";
 
export async function projectRoutes(fastify: FastifyInstance) {
 
  fastify.addHook("preHandler", authenticate);
  
  fastify.get("/projects", projectController.getProjects);
  fastify.post("/projects", projectController.createProject);
  fastify.get("/projects/:id", projectController.getProjectById);
  fastify.patch("/projects/:id", projectController.updateProject);
  fastify.delete("/projects/:id", projectController.deleteProject);
}
