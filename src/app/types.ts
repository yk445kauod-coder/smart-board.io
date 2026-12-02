import type { Role } from '../../shared/auth/roles';
import type { BoardDoc } from '../../shared/board/model';

export interface OrgSummary {
  id: string;
  name: string;
  kind: string;
  role: Role;
}

export interface Project {
  id: string;
  orgId: string;
  title: string;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  id: string;
  userId: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actorUserId: string;
  action: string;
  target: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface BoardSummary {
  id: string;
  title: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

export interface BoardRecord extends BoardSummary {
  orgId: string;
  doc: BoardDoc;
  createdBy: string;
}

export interface LibraryItem {
  id: string;
  orgId: string;
  boardId: string | null;
  title: string;
  kind: 'board' | 'template';
  payload: BoardDoc;
  createdBy: string;
  createdAt: string;
}

export interface StoredFile {
  key: string;
  size: number;
  lastModified: string;
  etag: string | null;
}

export interface StorageUsage {
  usedBytes: number;
  reservedBytes: number;
  orgLimitBytes: number;
  platformUsedBytes: number;
  platformLimitBytes: number;
}

export interface AiUsageSnapshot {
  enabled: boolean;
  canManage: boolean;
  limits: { platform: number; org: number; user: number };
  used: { platform: number; org: number; user: number };
}
