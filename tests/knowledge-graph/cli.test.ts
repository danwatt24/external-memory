import { expect, it } from "vitest";
import { runCommand } from "../../src/cli.js";
import { KnowledgeGraph } from "../../src/index.js";

it("reports writes separately from reads on the caller's graph", () => {
  const graph = new KnowledgeGraph(":memory:");
  graph.migrate();
  const run = (...args: string[]) => runCommand(graph, args);

  expect(run("create-entity", "--name", "Project").changed).toBe(true);
  run("create-entity", "--name", "Storage");
  expect(run("create-edge", "--from", "1", "--to", "2").changed).toBe(true);
  expect(run("entities")).toEqual({ result: graph.getEntities(), changed: false });
  expect(run("edges", "--entity", "1")).toEqual({ result: graph.getEdges(1), changed: false });

  const file = JSON.stringify({ kind: "file", locator: { path: "README.md" } });
  const revision = run(
    "revise",
    "--edge",
    "1",
    "--content",
    "Read the docs",
    "--conclusion",
    "SQLite",
    "--span",
    "123",
    "--source",
    file,
  );
  expect(revision.changed).toBe(true);
  expect(run("edge", "--edge", "1")).toMatchObject({
    changed: false,
    result: { conclusion: "SQLite" },
  });
  expect(run("revisions", "--edge", "1")).toMatchObject({
    changed: false,
    result: [{ sources: [{ kind: "conversation", locator: { spanId: 123 } }, JSON.parse(file)] }],
  });

  const attached = run("add-source", "--entity", "1", "--source", file);
  expect(attached.changed).toBe(true);
  expect(run("sources", "--entity", "1")).toEqual({ changed: false, result: [attached.result] });
  expect(() => run("add-source", "--entity", "1", "--edge", "1", "--source", file)).toThrow(
    "Specify exactly one",
  );
});

it("keeps entity and relationship lifecycles independent across both traversal directions", () => {
  const graph = new KnowledgeGraph(":memory:");
  graph.migrate();
  const run = (...args: string[]) => runCommand(graph, args).result;
  const from = graph.createEntity("Codex-LTM");
  const to = graph.createEntity("IR");
  const edge = graph.createEdge(from.id, to.id);
  const evidence = ["--content", "Migration", "--conclusion", "IR moved to XM"];
  run("revise", "--entity", "1", ...evidence, "--active", "false");
  expect(run("entity", "--entity", "1")).toMatchObject({ active: false });
  expect(run("revisions", "--entity", "1")).toMatchObject([
    { entityId: 1, active: false, sources: [] },
  ]);
  expect(graph.getEdge(edge.id)).toEqual(edge);
  const initial = graph.addRevision({
    edgeId: edge.id,
    content: "Setup",
    conclusion: "Contains IR",
    label: "contains",
  });
  expect(initial).toMatchObject({ active: true, previousRevisionId: null });
  run("revise", "--edge", "1", ...evidence, "--label", "formerly contained", "--active", "false");
  run("revise", "--edge", "1", ...evidence);
  const retired = graph.getEdge(edge.id);
  expect(retired).toMatchObject({
    fromEntityId: from.id,
    toEntityId: to.id,
    active: false,
    label: "formerly contained",
  });
  expect(run("edges", "--entity", "1")).toEqual([retired]);
  expect(run("edges", "--entity", "2")).toEqual([retired]);
  run(
    "revise",
    "--edge",
    "1",
    "--content",
    "Fork",
    "--conclusion",
    "Contains an IR fork",
    "--active",
    "true",
    "--label",
    "contains",
  );
  expect(graph.getRevisions({ edgeId: edge.id }).map((r) => r.active)).toEqual([
    true,
    false,
    false,
    true,
  ]);
  expect(graph.getEntity(from.id)?.active).toBe(false);
  expect(graph.getEntity(to.id)).toEqual(to);
  expect(() => run("revise", "--edge", "1", ...evidence, "--active", "no")).toThrow(
    "true or false",
  );
  expect(() => run("revise", "--edge", "1", "--entity", "1", ...evidence)).toThrow("exactly one");
});
