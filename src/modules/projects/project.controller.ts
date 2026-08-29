import * as projectService from '../projects/project.service.js'
import { createProjectSchema, updateProjectSchema } from './project.schema.js';


function handleError(reply: any, error: Error) {
  switch (error.message) {
    case "NOT_FOUND":
      return reply.status(404).send({ error: "Project not found" });
    case "NO_FIELDS":
      return reply.status(400).send({ error: "No fields to update" });
    case "CREATE_FAILED":
      return reply.status(500).send({ error: "Failed to create project" });
    default:
      return reply.status(500).send({ error: "Internal Server Error" });
  }
}

export async function getProjects(request:any,reply:any) {
    
    try{
        const projects = await projectService.getProjects(request.user.sub);
        reply.send(projects);
    }
    catch(err:any){
       return handleError(reply,err);
    }
}

export async function getProjectById(request:any,reply:any) {
    
    try{
        const project = await projectService.getProjectById(request.params.id,request.user.sub);
        reply.send(project);
    }
    catch(err:any){
      return  handleError(reply,err);
    }
}

export async function createProject(request:any,reply:any) {
    const result = createProjectSchema.safeParse(request.body);
    if(!result.success)return reply.status(400).send({"error":"Invalid request data"});
    try{
        const project = await projectService.createProject(request.user.sub,result.data);
        return reply.status(201).send(project);
    }
    catch(err:any){
      return  handleError(reply,err);
    }
}

export async function updateProject(request:any,reply:any) {
    const result = updateProjectSchema.safeParse(request.body);
    if(!result.success)return reply.status(400).send({"error":"Invalid request data"});
    try{
        const project = await projectService.updateProject(request.params.id,request.user.sub,result.data);
        return reply.send(project);
    }
    catch(err:any){
       return handleError(reply,err);
    }
}

export async function deleteProject(request:any,reply:any) {

    try{
        await projectService.deleteProject(request.params.id,request.user.sub);
        return reply.status(204).send();
    }
    catch(err:any){
       return handleError(reply,err);
    }
}