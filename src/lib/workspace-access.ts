export function workspaceOwnerId(): string | null {
  return process.env.KAIROS_OWNER_ID?.trim() || null;
}

export function canAccessWorkspace(userId: string): boolean {
  const owner = workspaceOwnerId();
  return owner === null || userId === owner;
}
