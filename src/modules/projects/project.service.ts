
import { dbPool } from "../../config/databases.js";
import * as projectRepository from "../projects/project.repository.js"

export async function getProjects(userId:string) {

    return projectRepository.getProjects(userId);
}

export async function getProjectById(projectId:string,userId:string) {
    const project = await projectRepository.getProjectById(projectId,userId);
    if(!project){
        throw new Error("NOT_FOUND");
    }

    return project;
}

export async function createProject(userId: string,data:any) {
    const client = await dbPool.connect();


try{
   await  client.query("BEGIN");
   const project = await projectRepository.createProject(client,data.name, data.description??null ,userId);

   const projectMember = await projectRepository.addProjectMember(client,project.id,userId);


    await client.query("COMMIT");
    return project;

}
catch(err){
await client.query("ROLLBACK");

throw new Error("CREATE_FAILED")
}
finally{
    client.release();
}
}
 
 
// Update project
export async function updateProject(userId:string,projectId:string,data:any) {
 const fields = [];
 const values = [];
 let idx = 1;
 if(data.name !==undefined){
    fields.push(`name = $${idx++}`);
    values.push(data.name);
 }
 if(data.description !==undefined){
    fields.push(`description = $${idx++}`);
    values.push(data.description);
 }

 if(fields.length===0)throw new Error("NO_FIELDS");

 values.push(projectId,userId);

 const project = await projectRepository.updateProject(fields.join(", "),values);

 if(!project)throw new Error("NOT_FOUND");

 return project;
}
 
// Delete project
export async function deleteProject(projectId: string, userId: string) {
  const project = await  projectRepository.deleteProject(projectId, userId);
  if(!project)throw new Error("NOT_FOUND");

 return project;
}