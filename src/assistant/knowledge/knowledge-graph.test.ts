import { describe, expect, it } from 'vitest';
import { KnowledgeGraph } from './knowledge-graph';
describe('knowledge graph', () => {
 it('stores sourced nodes and traverses relationships', () => { const graph = new KnowledgeGraph(); graph.upsertNode({ id: 'p', kind: 'project', label: 'OSIRIS', source: 'owner', confidence: 1, observedAt: '2026-01-01T00:00:00Z' }); graph.upsertNode({ id: 'd', kind: 'document', label: 'Roadmap', source: 'repo', confidence: 0.9, observedAt: '2026-01-01T00:00:00Z' }); graph.addEdge({ id: 'e', from: 'p', to: 'd', relation: 'documented_by', source: 'repo', confidence: 0.9 }); expect(graph.related('p', 'documented_by').map(node => node.id)).toEqual(['d']); });
 it('rejects invalid confidence and dangling edges', () => { const graph = new KnowledgeGraph(); expect(() => graph.upsertNode({ id: 'x', kind: 'concept', label: 'X', source: 'test', confidence: 2, observedAt: '2026-01-01' })).toThrow(); expect(() => graph.addEdge({ id: 'e', from: 'x', to: 'y', relation: 'relates', source: 'test', confidence: 1 })).toThrow(); });
});
