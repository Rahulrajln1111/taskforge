import { z } from "zod";
 
export const registerSchema = z.object({
  name: z.string().min(3).max(20),
  email: z.email(),
  password: z.string().min(6).max(100),
});
 
export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(6).max(100),
});
 
export type RegisterBody = z.infer<typeof registerSchema>;
export type LoginBody = z.infer<typeof loginSchema>;