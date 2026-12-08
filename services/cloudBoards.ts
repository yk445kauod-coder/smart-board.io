import { apiFetch, ApiError } from '../src/app/api';
import type { BoardRecord, BoardSummary, OrgSummary, Project } from '../src/app/types';
import { emptyDoc, type BoardDoc } from '../shared/board/model';
import type { ProjectData } from '../types';

export const LEGACY_PROJECT_TITLE = 'TAB — سبورات المحرك الأصلي';
const AUTH_BASE = (import.meta.env.VITE_NEON_AUTH_BASE_URL as string | undefined) ?? '';

export const cloudAuthConfigured = Boolean(AUTH_BASE);

export interface CloudBinding {
  orgId: string;
  projectId: string;
  boardId: string;
}

export interface CloudSession {
  token: string | null;
  user: { id: string; email: string; name: string } | null;
  orgs: OrgSummary[];
  consentRequired: boolean;
}

export async function readCloudToken(): Promise<string | null> {
  if (!AUTH_BASE) return null;
  try {
    const response = await fetch(`${AUTH_BASE}/token`, {
      credentials: 'include',
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { token?: unknown };
    return typeof data.token === 'string' ? data.token : null;
  } catch {
    return null;
  }
}

export async function loadCloudSession(): Promise<CloudSession> {
  let token = await readCloudToken();
  if (!token) return { token: null, user: null, orgs: [], consentRequired: false };
  try {
    return await me(token);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    token = await readCloudToken();
    if (!token) return { token: null, user: null, orgs: [], consentRequired: false };
    return me(token);
  }
}

async function me(token: string): Promise<CloudSession> {
  const result = await apiFetch<{
    user: { id: string; email: string; name: string };
    orgs: OrgSummary[];
    consentRequired?: boolean;
  }>('/api/me', { token });
  return {
    token,
    user: result.user,
    orgs: result.orgs ?? [],
    consentRequired: Boolean(result.consentRequired),
  };
}

export function legacyBoardDoc(snapshot: ProjectData, title: string): BoardDoc {
  return {
    ...emptyDoc(title.slice(0, 200) || 'سبورة TAB'),
    legacy: snapshot as unknown as Record<string, unknown>,
  };
}

export function legacySnapshot(doc: BoardDoc): ProjectData | null {
  const value = doc.legacy;
  if (!value || typeof value !== 'object') return null;
  const snapshot = value as Record<string, unknown>;
  if (!Array.isArray(snapshot.nodes) || !Array.isArray(snapshot.edges)) return null;
  if (!snapshot.settings || typeof snapshot.settings !== 'object') return null;
  return snapshot as unknown as ProjectData;
}

export async function listProjects(token: string, orgId: string): Promise<Project[]> {
  const result = await apiFetch<{ projects: Project[] }>(`/api/orgs/${orgId}/projects`, { token });
  return result.projects;
}

export async function createLegacyProject(token: string, orgId: string): Promise<Project> {
  const result = await apiFetch<{ project: Project }>(`/api/orgs/${orgId}/projects`, {
    method: 'POST',
    token,
    body: { title: LEGACY_PROJECT_TITLE, description: 'سبورات محرك TAB الأصلي' },
  });
  return result.project;
}

export async function ensureLegacyProject(token: string, orgId: string, projects: Project[]): Promise<Project> {
  const existing = projects.find((project) => project.title === LEGACY_PROJECT_TITLE);
  return existing ?? createLegacyProject(token, orgId);
}

export async function listBoards(token: string, orgId: string, projectId: string): Promise<BoardSummary[]> {
  const result = await apiFetch<{ boards: BoardSummary[] }>(`/api/orgs/${orgId}/projects/${projectId}/boards`, { token });
  return result.boards;
}

export async function saveLegacyBoard(
  token: string,
  orgId: string,
  projectId: string,
  snapshot: ProjectData,
  title: string,
  boardId?: string,
): Promise<BoardSummary> {
  const doc = legacyBoardDoc(snapshot, title);
  if (boardId) {
    const result = await apiFetch<{ board: BoardSummary }>(`/api/orgs/${orgId}/boards/${boardId}`, {
      method: 'PATCH',
      token,
      body: { title: doc.title, doc },
    });
    return result.board;
  }
  const result = await apiFetch<{ board: BoardSummary }>(`/api/orgs/${orgId}/boards`, {
    method: 'POST',
    token,
    body: { projectId, title: doc.title, doc },
  });
  return result.board;
}

export async function loadLegacyBoard(token: string, orgId: string, boardId: string): Promise<{ board: BoardRecord; snapshot: ProjectData } | null> {
  const result = await apiFetch<{ board: BoardRecord }>(`/api/orgs/${orgId}/boards/${boardId}`, { token });
  const snapshot = legacySnapshot(result.board.doc);
  return snapshot ? { board: result.board, snapshot } : null;
}
