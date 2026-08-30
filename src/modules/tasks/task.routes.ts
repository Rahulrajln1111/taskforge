import type { FastifyInstance } from "fastify";
import * as taskController from "./task.controller.js";
import { authenticate } from "../../middleware/authenticate.js";
 
export async function taskRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook("preHandler", authenticate);
 
  // GET /projects/:project_id/tasks?status=pending&priority=high&limit=10&offset=0
  fastify.get("/projects/:project_id/tasks", taskController.getTasks);
 
  // GET /projects/:project_id/tasks/:task_id
  fastify.get("/projects/:project_id/tasks/:task_id", taskController.getTaskById);
 
  // POST /projects/:project_id/tasks
  fastify.post("/projects/:project_id/tasks", taskController.createTask);
 
  // PATCH /projects/:project_id/tasks/:task_id
  fastify.patch("/projects/:project_id/tasks/:task_id", taskController.updateTask);
 
  // DELETE /projects/:project_id/tasks/:task_id
  fastify.delete("/projects/:project_id/tasks/:task_id", taskController.deleteTask);
 
  // GET /tasks/my — My assigned tasks across all projects
  fastify.get("/tasks/my", taskController.getMyTasks);
}