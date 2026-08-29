import * as memberRepository from "./member.repository.js";
 
export async function getMembers(userId:string,project_id:string) {

    const projects = await memberRepository.getProjectByOwner(project_id,userId);

    if(!projects) throw new Error("NOT_FOUND");

    const members = await memberRepository.getProjectMembers(project_id);

    return members;
}

export async function addMember(project_id: string, userId: string, email: string) {

  const project = await memberRepository.getProjectByOwner(project_id, userId);
  if (!project) throw new Error("NOT_FOUND");
 
  const user = await memberRepository.findUserByEmail(email);
  if (!user) throw new Error("USER_NOT_FOUND");
 
  const exists = await memberRepository.checkMembership(project_id, user.id);
  if (exists) throw new Error("ALREADY_MEMBER");
 
  const member = await memberRepository.addMember(project_id, user.id);
 
 
  return member;
}

export async function removeMember(project_id: string, userId: string, memberId: string) {
  
  const project = await memberRepository.getProjectOwner(project_id);
  if (!project) throw new Error("NOT_FOUND");
 
  if (project.owner_id !== userId) throw new Error("FORBIDDEN");
 
  if (memberId === userId) throw new Error("OWNER_REMOVE");
 
  const removed = await memberRepository.removeMember(project_id, memberId);
  if (!removed) throw new Error("MEMBER_NOT_FOUND");
 
 
  return;
}

