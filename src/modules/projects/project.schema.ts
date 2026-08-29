import z from "zod";

export const createProjectSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
});
 
export const updateProjectSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).optional(),
});

export type createProjectBody  = z.infer<typeof createProjectSchema>
export type updateProjectBody = z.infer<typeof updateProjectSchema>