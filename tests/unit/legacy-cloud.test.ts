import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyDoc } from '../../shared/board/model';
import { legacyBoardDoc, legacySnapshot, saveLegacyBoard } from '../../services/cloudBoards';
import type { ProjectData } from '../../types';

const snapshot: ProjectData = {
  version: 1,
  savedAt: 1,
  settings: {
    name: 'TAB',
    language: 'Arabic',
    subject: 'Mathematics',
    personality: 'Encouraging',
    voice: 'female',
    ttsMode: 'gemini',
    topic: 'الكسور',
  },
  nodes: [{ id: 'n1', type: 'note', position: { x: 1, y: 2 }, data: { content: 'نصف' } }],
  edges: [{ id: 'e1', source: 'n1', target: 'n1' }],
  chatMessages: [{ role: 'user', text: 'اشرح الكسور', timestamp: 1 }],
  boardMode: 'infinite',
  boardTheme: 'white',
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('legacy cloud board payload', () => {
  it('round-trips the original engine snapshot through BoardDoc.legacy', () => {
    const doc = legacyBoardDoc(snapshot, 'درس الكسور');
    expect(doc.title).toBe('درس الكسور');
    expect(doc.legacy).toEqual(snapshot);
    expect(legacySnapshot(doc)).toEqual(snapshot);
  });

  it('truncates long titles and rejects modern boards without a snapshot', () => {
    const doc = legacyBoardDoc(snapshot, 'x'.repeat(300));
    expect(doc.title.length).toBe(200);
    expect(legacySnapshot(emptyDoc())).toBeNull();
  });

  it('rejects malformed legacy snapshots', () => {
    const doc = emptyDoc();
    doc.legacy = { settings: snapshot.settings, nodes: 'not-an-array' };
    expect(legacySnapshot(doc)).toBeNull();
  });

  it('posts the legacy payload to the board API and updates by id', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ board: { id: 'board-1', title: 'درس الكسور' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }));

    await saveLegacyBoard('token', 'org-1', 'project-1', snapshot, 'درس الكسور');
    await saveLegacyBoard('token', 'org-1', 'project-1', snapshot, 'درس الكسور', 'board-1');

    expect(calls[0]?.url).toBe('/api/orgs/org-1/boards');
    expect(calls[0]?.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init?.body)).doc.legacy).toEqual(snapshot);
    expect(calls[1]?.url).toBe('/api/orgs/org-1/boards/board-1');
    expect(calls[1]?.init?.method).toBe('PATCH');
  });
});
