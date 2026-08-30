import { z } from "zod";
 
export const createTaskSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  status: z.enum(["pending", "in_progress", "in_review", "completed"]).default("pending"),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  assigneeId: z.uuid().optional(),
  dueDate: z.iso.datetime().optional(), 
});
 
export const updateTaskSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).nullable().optional(),
  status: z.enum(["pending", "in_progress", "in_review", "completed"]).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  assigneeId: z.uuid().nullable().optional(),
  dueDate: z.iso.datetime().nullable().optional(),
});
 
export const filterSchema = z.object({
  status: z.enum(["pending", "in_progress", "in_review", "completed"]).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  assigneeId: z.uuid().optional(),
  limit: z.coerce.number().min(5).max(50).default(10),
  offset: z.coerce.number().min(0).default(0),
});
 
export type CreateTaskBody = z.infer<typeof createTaskSchema>;
export type UpdateTaskBody = z.infer<typeof updateTaskSchema>;
export type FilterQuery = z.infer<typeof filterSchema>;