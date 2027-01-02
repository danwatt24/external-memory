import { expect, it } from "vitest";
import { KnowledgeGraph } from "../../src/index.js";

function createGraph() {
  const db = new KnowledgeGraph(":memory:");
  db.migrate();
  const entity = db.createEntity("Project");
  const edge = db.createEdge(entity.id, db.createEntity("Architecture").id);
  return { db, entityId: entity.id, edgeId: edge.id };
}

it("keeps sources separate even when the three owners have the same numeric ID", () => {
  const { db, entityId, edgeId } = createGraph();
  const repo = db.addSource({ entityId, kind: "repository", locator: { path: "project" } });
  const file = db.addSource({ edgeId, kind: "file", locator: { path: "src/index.ts" } });
  const doc = db.addSource({ edgeId, kind: "file", locator: { path: "README.md" } });
  const evidence = { kind: "conversation", locator: { spanId: 123 } };
  const revision = db.addRevision({
    edgeId,
    content: "Observation",
    conclusion: "Understanding",
    sources: [evidence],
  });
  const revisionId = revision.id;
  const lines = { kind: "file", locator: { path: "src/index.ts", lines: [10, 15] } };
  const extra = db.addSource({ revisionId, ...lines });

  expect(db.getSources({ entityId })).toEqual([repo]);
  expect(db.getSources({ edgeId })).toEqual([file, doc]);
  expect(db.getSources({ revisionId })).toEqual([
    { id: expect.any(Number), entityId: null, edgeId: null, revisionId, ...evidence },
    extra,
  ]);
  expect(db.getRevisions({ edgeId: edgeId })).toEqual([
    { ...revision, sources: [evidence, lines] },
  ]);
});

it("rejects missing, multiple and nonexistent source owners", () => {
  const { db, entityId, edgeId } = createGraph();
  const source = { kind: "file", locator: "README.md" };
  // @ts-expect-error A source needs an owner.
  expect(() => db.addSource(source)).toThrow();
  // @ts-expect-error A source cannot belong to both an entity and an edge.
  expect(() => db.addSource({ entityId, edgeId, ...source })).toThrow();
  expect(() => db.addSource({ entityId: 999, ...source })).toThrow();
  expect(() => db.addSource({ edgeId: 999, ...source })).toThrow();
  expect(() => db.addSource({ revisionId: 999, ...source })).toThrow();
  expect(db.getSources({ entityId })).toEqual([]);
  expect(db.getSources({ edgeId })).toEqual([]);
});

it("rolls back a revision when its source cannot be stored", () => {
  const { db, edgeId } = createGraph();
  const original = db.getEdge(edgeId);
  expect(() =>
    db.addRevision({
      edgeId,
      content: "Observation",
      conclusion: "Understanding",
      sources: [{ kind: "file", locator: { line: 1n } }],
    }),
  ).toThrow();
  expect(db.getEdge(edgeId)).toEqual(original);
  expect(db.getRevisions({ edgeId: edgeId })).toEqual([]);
});
