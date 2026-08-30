import * as taskService from "./task.service.js";
import { createTaskSchema, updateTaskSchema, filterSchema } from "./task.schema.js";
 
function handleError(reply: any, error: Error) {
  switch (error.message) {
    case "FORBIDDEN":
      return reply.status(403).send({ error: "Not a project member" });
    case "NOT_ALLOWED":
      return reply.status(403).send({ error: "Not authorized" });
    case "NOT_FOUND":
      return reply.status(404).send({ error: "Task not found" });
    case "NO_FIELDS":
      return reply.status(400).send({ error: "No fields to update" });
    case "ASSIGNEE_NOT_MEMBER":
      return reply.status(400).send({ error: "Assignee is not a member of this project" });
    default:
      return reply.status(500).send({ error: "Internal Server Error" });
  }
}
 
export async function getTasks(request: any, reply: any) {
  const filters = filterSchema.safeParse(request.query);
  if (!filters.success) {
    return reply.status(400).send({ error: "Invalid filters" });
  }
 
  try {
    const tasks = await taskService.getTasks(
      request.params.project_id,
      request.user.sub,
      filters.data
    );
    return reply.send({ tasks });
  } catch (error: any) {
    return handleError(reply, error);
  }
}
 
export async function getTaskById(request: any, reply: any) {
  try {
    const task = await taskService.getTaskById(
      request.params.project_id,
      request.params.task_id,
      request.user.sub
    );
    return reply.send({ task });
  } catch (error: any) {
    return handleError(reply, error);
  }
}
 
export async function createTask(request: any, reply: any) {
  const result = createTaskSchema.safeParse(request.body);
  if (!result.success) {
    return reply.status(400).send({ error: "Invalid input", details: result.error.issues });
  }
 
  try {
    const task = await taskService.createTask(
      request.params.project_id,
      request.user.sub,
      result.data
    );
    return reply.status(201).send({ task });
  } catch (error: any) {
    return handleError(reply, error);
  }
}
 
export async function updateTask(request: any, reply: any) {
  const result = updateTaskSchema.safeParse(request.body);
  if (!result.success) {
    return reply.status(400).send({ error: "Invalid input", details: result.error.issues });
  }
 
  try {
    const task = await taskService.updateTask(
      request.params.project_id,
      request.params.task_id,
      request.user.sub,
      result.data
    );
    return reply.send({ task });
  } catch (error: any) {
    return handleError(reply, error);
  }
}
 
export async function deleteTask(request: any, reply: any) {
  try {
    await taskService.deleteTask(
      request.params.project_id,
      request.params.task_id,
      request.user.sub
    );
    return reply.status(204).send();
  } catch (error: any) {
    return handleError(reply, error);
  }
}
 
export async function getMyTasks(request: any, reply: any) {
  try {
    const tasks = await taskService.getMyTasks(request.user.sub);
    return reply.send({ tasks });
  } catch (error: any) {
    return handleError(reply, error);
  }
}