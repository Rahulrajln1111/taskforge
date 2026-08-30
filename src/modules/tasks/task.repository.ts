import { dbPool } from "../../config/databases.js";
 
export async function getTasks(conditions: string, values: unknown[]) {
  const { rows } = await dbPool.query(
    `SELECT t.id,
            t.title,
            t.description,
            t.status,
            t.priority,
            t.due_date,
            t.created_at,
            t.updated_at,
            u.name AS assignee_name,
            u.email AS assignee_email
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     WHERE ${conditions}
     ORDER BY t.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return rows;
}
 
export async function getTaskById(task_id: string, project_id: string) {
  const { rows } = await dbPool.query(
    `SELECT t.*,
            u.name AS assignee_name,
            u.email AS assignee_email
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     WHERE t.id = $1 AND t.project_id = $2`,
    [task_id, project_id]
  );
  return rows[0];
}
 
export async function createTask(values: unknown[]) {
  const { rows } = await dbPool.query(
    `INSERT INTO tasks
     (project_id, creator_id, assignee_id, title, description, status, priority, due_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    values
  );
  return rows[0];
}
 
export async function updateTask(
  fields: string,
  values: unknown[],
  task_id: string,
  project_id: string
) {
  const { rows } = await dbPool.query(
    `UPDATE tasks
     SET ${fields}, updated_at = NOW()
     WHERE id = $${values.length + 1}
     AND project_id = $${values.length + 2}
     RETURNING *`,
    [...values, task_id, project_id]
  );
  return rows[0];
}
 
export async function deleteTask(task_id: string, project_id: string) {
  const { rowCount } = await dbPool.query(
    `DELETE FROM tasks WHERE id = $1 AND project_id = $2`,
    [task_id, project_id]
  );
  return rowCount;
}
 
export async function getMyTasks(userId: string) {
  const { rows } = await dbPool.query(
    `SELECT t.id,
            t.title,
            t.status,
            t.priority,
            t.due_date,
            p.name AS project_name
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     WHERE t.assignee_id = $1
     ORDER BY t.due_date ASC`,
    [userId]
  );
  return rows;
}
 
export async function getTaskForPermission(task_id: string, project_id: string) {
  const { rows } = await dbPool.query(
    `SELECT t.creator_id,
            t.assignee_id,
            t.title,
            t.status
     FROM tasks t
     WHERE t.id = $1 AND t.project_id = $2`,
    [task_id, project_id]
  );
  return rows[0];
}
 
export async function getUserById(userId: string) {
  const { rows } = await dbPool.query(
    `SELECT id, name, email FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0] as { id: string; name: string; email: string } | undefined;
}