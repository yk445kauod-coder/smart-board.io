import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeDoc } from '../../types';
import type { AgentBoard } from '../../services/ai/teacherAgent/executor';
import { runAgentTurn } from '../../services/ai/teacherAgent/agent';
import { buildTeacherMaterial } from '../../services/ai/teacherAgent/material';

const askApiChatStream = vi.fn();
const askApiChat = vi.fn();
vi.mock('../../services/ai/assistant', () => ({
  askApiChatStream: (...args: unknown[]) => askApiChatStream(...args),
  askApiChat: (...args: unknown[]) => askApiChat(...args),
}));

const doc = (name: string, text: string): KnowledgeDoc => ({
  id: name,
  name,
  kind: 'text',
  text,
  addedAt: 1,
});

const board = (count = 0): AgentBoard => ({
  active: 0,
  pages: [{
    id: 'p1',
    name: 'Page 1',
    nodes: Array.from({ length: count }, (_, i) => ({
      id: `n${i}`,
      type: 'text',
      position: { x: 100 + i * 10, y: 100 },
      data: { text: `T${i}`, type: 'text' },
    })),
    edges: [],
  }],
});

const reply = (explanation: string, actions: unknown[]) => JSON.stringify({ explanation, actions });
const context = { subject: 'Science', language: 'en', topic: 'Plants' };

beforeEach(() => {
  askApiChatStream.mockReset();
  askApiChat.mockReset();
  askApiChat.mockResolvedValue(null);
});

describe('teacher files in the request', () => {
  it('no files at all means no material block', () => {
    expect(buildTeacherMaterial('photosynthesis', undefined)).toBeNull();
    expect(buildTeacherMaterial('photosynthesis', [])).toBeNull();
  });

  it('files that do not match give an empty result, not an error', () => {
    const result = buildTeacherMaterial('photosynthesis', [doc('recipes.txt', 'Cooking rice with water and salt for dinner.')]);
    expect(result).not.toBeNull();
    expect(result?.block).toBe('');
    expect(result?.sources).toEqual([]);
  });

  it('matching files are added with their names as source labels', () => {
    const result = buildTeacherMaterial('explain photosynthesis', [
      doc('biology-notes.txt', 'Photosynthesis lets the leaf use sunlight to make food from water and carbon dioxide.'),
      doc('recipes.txt', 'Cooking rice with water and salt.'),
    ]);
    expect(result?.sources).toContain('biology-notes.txt');
    expect(result?.block).toContain('[Source: biology-notes.txt]');
    expect(result?.block).not.toContain('Cooking rice');
  });
});

describe('runAgentTurn', () => {
  it('applies a normal batch and reports how many actions landed', async () => {
    askApiChatStream.mockResolvedValue({ text: reply('Added a title.', [{ type: 'text', text: 'Plants', x: 200, y: 120 }]) });
    const result = await runAgentTurn({ message: 'add a title', context, board: board(0) });
    expect(result.ok).toBe(true);
    expect(result.applied).toBe(1);
    expect(result.board.pages[0].nodes).toHaveLength(1);
    expect(result.explanation).toBe('Added a title.');
  });

  it('holds back a destructive batch when the teacher did not ask to clear', async () => {
    const before = board(6);
    askApiChatStream.mockResolvedValue({
      text: reply('Clearing.', [0, 1, 2, 3, 4, 5].map((i) => ({ type: 'delete', id: `n${i}` }))),
    });
    const result = await runAgentTurn({ message: 'tidy up the page', context, board: before });
    expect(result.ok).toBe(true);
    expect(result.applied).toBe(0);
    expect(result.blocked).toBe('destructive');
    expect(result.board.pages[0].nodes).toHaveLength(6);
    expect(result.explanation).toMatch(/delete all/);
  });

  it('runs the same destructive batch when the teacher wrote clear all', async () => {
    askApiChatStream.mockResolvedValue({
      text: reply('Cleared the page.', [0, 1, 2, 3, 4, 5].map((i) => ({ type: 'delete', id: `n${i}` }))),
    });
    const result = await runAgentTurn({ message: 'delete all the elements on this page', context, board: board(6) });
    expect(result.blocked).toBeUndefined();
    expect(result.applied).toBe(6);
    expect(result.board.pages[0].nodes).toHaveLength(0);
  });

  it('puts the teacher file passages into the request and names the file in the result', async () => {
    askApiChatStream.mockResolvedValue({ text: reply('From your file, plants make food.', []) });
    const result = await runAgentTurn({
      message: 'explain photosynthesis',
      context,
      board: board(0),
      knowledgeDocs: [doc('biology-notes.txt', 'Photosynthesis lets the leaf use sunlight to make food.')],
    });
    const userPrompt = askApiChatStream.mock.calls[0][2] as string;
    expect(userPrompt).toContain('[Source: biology-notes.txt]');
    expect(result.sources).toEqual(['biology-notes.txt']);
  });

  it('a lesson with files that do not match tells the model not to claim file content', async () => {
    askApiChatStream.mockResolvedValue({ text: reply('Here is a general answer.', []) });
    await runAgentTurn({
      message: 'explain photosynthesis',
      context,
      board: board(0),
      knowledgeDocs: [doc('recipes.txt', 'Cooking rice with water and salt.')],
    });
    const systemPrompt = askApiChatStream.mock.calls[0][1] as string;
    expect(systemPrompt).toContain('none of them matched');
    expect(askApiChatStream.mock.calls[0][2] as string).not.toContain('[Source:');
  });

  it('a picture that resolves is placed as an image element', async () => {
    askApiChatStream.mockResolvedValue({ text: reply('Here is a leaf.', [{ type: 'image', description: 'a green leaf in sunlight' }]) });
    const resolveImage = vi.fn(async () => 'https://img.example.test/leaf.png');
    const result = await runAgentTurn({ message: 'show a leaf', context, board: board(0), resolveImage });
    expect(resolveImage.mock.calls[0][0]).toBe('a green leaf in sunlight');
    expect(result.board.pages[0].nodes.some((n) => n.type === 'image')).toBe(true);
  });

  it('a picture that fails still leaves a labelled placeholder and the rest of the batch', async () => {
    askApiChatStream.mockResolvedValue({
      text: reply('Here is a cell.', [{ type: 'image', description: 'a cell' }, { type: 'text', text: 'Cell', x: 300, y: 120 }]),
    });
    const result = await runAgentTurn({ message: 'show a cell', context, board: board(0), resolveImage: async () => null });
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result.board.pages[0].nodes)).toMatch(/Image unavailable/);
    expect(result.board.pages[0].nodes.some((n) => n.type === 'image')).toBe(false);
  });

  it('when nothing answers the board stays as it was', async () => {
    const before = board(2);
    askApiChatStream.mockResolvedValue(null);
    const result = await runAgentTurn({ message: 'add a title', context, board: before });
    expect(result.ok).toBe(false);
    expect(result.board).toBe(before);
    expect(result.applied).toBe(0);
  });

  it('a reply that cannot be read leaves the board unchanged', async () => {
    const before = board(2);
    askApiChatStream.mockResolvedValue({ text: 'this is not an action list' });
    const result = await runAgentTurn({ message: 'add a title', context, board: before });
    expect(result.ok).toBe(false);
    expect(result.board.pages[0].nodes).toHaveLength(2);
  });
});
