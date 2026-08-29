import { dbPool } from "../../config/databases.js";

import type { PoolClient } from "pg";

export async function getProjects(userId:string) {
    
    const {rows} = await dbPool.query(`
        SELECT p.id, p.name, p.description, p.owner_id, p.created_at 
        FROM projects p 
        JOIN project_members pm  ON pm.project_id = p.id
        WHERE pm.user_id = $1
        ORDER BY p.created_at DESC
        `,[userId]);
        return rows;
}

export async function getProjectById(projectId: string, userId: string) {
     
       
    const {rows} = await dbPool.query(`
        SELECT p.id, p.name, p.description, p.owner_id, p.created_at 
        FROM projects p 
        JOIN project_members pm  ON pm.project_id = p.id
        WHERE pm.user_id = $1 AND p.id = $2
        ORDER BY p.created_at DESC
        `,[userId,projectId]);

        return rows[0];
}

export async function createProject(
  client: PoolClient,
  name: string,
  description: string | null,
  userId: string
) {
  const { rows } = await client.query(
    `INSERT INTO projects (name, description, owner_id)
     VALUES ($1, $2, $3)
     RETURNING id, name, description, owner_id, created_at`,
    [name, description, userId]
  );
  return rows[0];
}
 
export async function addProjectMember(
  client: PoolClient,
  projectId: string,
  userId: string
) {
  const { rows } = await client.query(
    `INSERT INTO project_members (project_id, user_id, role)
     VALUES ($1, $2, 'owner')
     RETURNING id, project_id, user_id, role`,
    [projectId, userId]
  );
  return rows[0];
}

 
// Update project
export async function updateProject(
  fields: string,
  values: unknown[]
) {
  const { rows } = await dbPool.query(
    `UPDATE projects SET ${fields}
     WHERE id = $${values.length - 1} AND owner_id = $${values.length}
     RETURNING id, name, description, owner_id, created_at`,
    values
  );
  return rows[0];
}
 
// Delete project
export async function deleteProject(projectId: string, userId: string) {
  const { rows } = await dbPool.query(
    `DELETE FROM projects
     WHERE id = $1 AND owner_id = $2
     RETURNING id`,
    [projectId, userId]
  );
  return rows[0];
}

