export function canAccessProject(params: {
  userId: string | null;
  isManager: boolean;
  projectOwnerUserId: string | null;
}): boolean {
  const { userId, isManager, projectOwnerUserId } = params;
  return Boolean(userId && isManager && projectOwnerUserId && projectOwnerUserId === userId);
}
