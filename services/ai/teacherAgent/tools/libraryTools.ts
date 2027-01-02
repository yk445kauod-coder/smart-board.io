/**
 * Read tool over the ready-made 3D model library. Search only: the agent can find a
 * library model by name or keyword (English or Arabic) and see its licence and size.
 * Editing tools are not part of this change.
 */
import { searchLibrary } from '../model3d/library/search';
import type { McpTool } from './registry';
import { sceneTools } from './sceneTools';

const searchTools: McpTool[] = [
  {
    name: 'models.search',
    kind: 'read',
    description:
      'Search the ready-made 3D model library by keyword, in Arabic or English. Returns id, names, category, licence and triangle count for each match. Spelling variants and one-letter typos in Arabic still match.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', maxLength: 80, description: 'Keyword or short phrase, e.g. "fox", "كرسي".' },
        limit: { type: 'integer', min: 1, max: 10, description: 'How many matches to return (1 to 10).' },
      },
      required: ['query'],
    },
    handler: (args) => {
      const query = String(args.query ?? '');
      const limit = typeof args.limit === 'number' ? args.limit : 5;
      const hits = searchLibrary(query, limit);
      return {
        data: {
          count: hits.length,
          results: hits.map((h) => ({
            id: h.model.id,
            name_en: h.model.name.en,
            name_ar: h.model.name.ar,
            category: h.model.category,
            licence: h.model.licence.spdx,
            attribution: h.model.licence.attribution,
            triangles: h.model.triangles,
            score: Math.round(h.score * 10) / 10,
          })),
        },
      };
    },
  },
];

export const libraryTools: McpTool[] = [...searchTools, ...sceneTools];
