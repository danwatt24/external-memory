import { expect, it } from "vitest";
import { runRecallCommand } from "../../src/cli.js";
import { InteractionRecall, type InsertInteraction } from "../../src/index.js";

const source = { kind: "editor", sessionId: "one" };

function message(
  ordinal: number,
  contentType: InsertInteraction["contentType"],
  content: string,
): InsertInteraction {
  return {
    ordinal,
    contentType,
    content,
    createdAt: new Date(Date.UTC(2026, 0, 1, ordinal)).toISOString(),
    turnId: "same-turn",
  };
}

function fixture() {
  const ir = new InteractionRecall(":memory:");
  ir.migrate();
  ir.ingest({
    cursor: ir.getCursor(source),
    cwd: "/repos/Example",
    bytesRead: 400,
    interactions: [
      message(0, "user", "Search for apples"),
      message(2, "commentary", "Looking in the orchard"),
      message(3, "user", "And pears"),
      message(5, "final_answer", "Found apples and pears"),
      message(6, "final_answer", "Another answer"),
      message(9, "user", "Any apples left?"),
      message(10, "commentary", "Checking"),
    ],
  });
  return ir;
}

it("expands any anchor by source ordinal, including multiple prompts and unfinished tails", () => {
  const ir = fixture();
  const spans = ir.getSessionSpans(source);
  expect(
    spans.map(({ id, complete, messages }) => [id, complete, messages.map((m) => m.ordinal)]),
  ).toEqual([
    [4, true, [0, 2, 3, 5]],
    [5, true, [6]],
    [7, false, [9, 10]],
  ]);
  for (const span of spans) {
    for (const message of span.messages) expect(ir.getResponseSpanById(message.id)).toEqual(span);
  }
  expect(() => ir.getResponseSpanById(42)).toThrow(/Unknown span/);
  ir.ingest({
    cursor: ir.getCursor(source),
    bytesRead: 50,
    interactions: [message(13, "final_answer", "Yes")],
  });
  expect(ir.getResponseSpanById(7)).toMatchObject({ id: 8, complete: true });
});

it("resolves a turn citation only once its own source and session have a final answer", () => {
  const ir = new InteractionRecall(":memory:");
  ir.migrate();
  const read = () => ir.getResponseSpanByTurn(source, "same-turn");
  expect(read()).toBeUndefined();
  for (const other of [
    { ...source, kind: "other" },
    { ...source, sessionId: "two" },
  ]) {
    ir.ingest({
      cursor: ir.getCursor(other),
      bytesRead: 1,
      interactions: [message(0, "final_answer", "Unrelated")],
    });
  }
  const cursor = ir.ingest({
    cursor: ir.getCursor(source),
    bytesRead: 1,
    interactions: [message(0, "user", "Why?"), message(1, "commentary", "Checking")],
  });
  expect(read()).toBeUndefined();
  ir.ingest({ cursor, bytesRead: 1, interactions: [message(2, "final_answer", "Because")] });
  const span = ir.getSessionSpans(source)[0];
  expect(read()).toEqual(span);
  const args = ["recall", "--session", "one", "--turn", "same-turn"];
  expect(runRecallCommand(ir, [...args, "--source", "editor"])).toEqual(
    runRecallCommand(ir, ["recall", "--span", String(span.id)]),
  );
  expect(runRecallCommand(ir, [...args, "--detail", "raw"], source).result).toMatchObject({
    memories: [
      { messages: [{ content: "Why?" }, { content: "Checking" }, { content: "Because" }] },
    ],
  });
});

it("does not guess when turn citations are ambiguous, incomplete or incorrectly scoped", () => {
  const ir = fixture();
  const run = (...args: string[]) => runRecallCommand(ir, ["recall", ...args], source);
  expect(() => run("--session", "one", "--turn", "same-turn")).toThrow(/Multiple final/);
  expect(() => run("--session", "one", "--turn", "unknown")).toThrow(/No completed/);
  expect(() => run("--turn", "t")).toThrow(/session/);
  expect(() => run("--session", "one", "--turn", "t", "--span", "1")).toThrow(/span/);
  expect(() => run("--session", "one", "--turn", "t", "--limit", "2")).toThrow(/limit/);
});

it("keeps whole overlapping spans, limits newest first and returns them in source order", () => {
  const ir = fixture();
  const ids = (options: Parameters<typeof ir.getSessionSpans>[1]) =>
    ir.getSessionSpans(source, options).map((span) => span.id);
  expect(ids({ limit: 2 })).toEqual([5, 7]);
  expect(ids({ from: "2026-01-01T06:00:00+01:00", to: "2026-01-01T06:00:00Z" })).toEqual([4]);
  expect(ids({ from: "2026-01-01T05:00:00.001Z", to: "2026-01-01T09:00:00Z" })).toEqual([5]);
  expect(ids({ from: "2026-01-02" })).toEqual([]);
  expect(() => ids({ limit: 0 })).toThrow(/limit/i);
  expect(() => ids({ from: "2026-01-02", to: "2026-01-01" })).toThrow(/earlier/);
});

it("groups FTS hits after ranking and limiting, keeping only matching excerpts", () => {
  const ir = fixture();
  expect(ir.search("orchard")).toEqual([]);
  expect(ir.search("apples AND pears")).toMatchObject([
    {
      span: { id: 4 },
      matchedIds: [4],
      excerpts: [{ role: "assistant", content: "Found [apples] and [pears]" }],
    },
  ]);
  const results = ir.search("apples", { sort: "recent" });
  expect(results.map((r) => r.matchedIds)).toEqual([[6], [4, 1]]);
  expect(results[1].span.messages).toHaveLength(4);
  expect(ir.search("apples", { sort: "recent", limit: 2 }).map((r) => r.matchedIds)).toEqual([
    [6],
    [4],
  ]);
  expect(() => ir.search("apples", { limit: -1 })).toThrow(/limit/i);
});

it("limits eligibility to the active source and session without filtering explicit reads", () => {
  const ir = fixture();
  const other = { kind: "other", sessionId: source.sessionId };
  const second = { ...source, sessionId: "two" };
  for (const identity of [other, second]) {
    ir.ingest({
      cursor: ir.getCursor(identity),
      interactions: [message(0, "user", "apples")],
      bytesRead: 100,
    });
  }
  ir.setRecallable({
    source,
    beforeOrdinal: 6,
    exclude: [{ role: "user", content: "Search for apples" }],
  });
  const results = ir.search("apples", { activeSource: source, sort: "recent" });
  expect(results.map((r) => r.matchedIds)).toEqual([[4], [9], [8]]);
  expect(ir.getSessionSpans(other).map((span) => span.id)).toEqual([8]);
  expect(ir.getResponseSpanById(1).messages).toHaveLength(4);
  expect(ir.getSessionSpans(source)).toHaveLength(3);
  expect(ir.getSessions("exam")).toEqual([]);
  expect(ir.getSessions("/Example")).toEqual([
    {
      source: "editor",
      sessionId: "one",
      cwd: "/repos/Example",
      lastActivity: "2026-01-01T10:00:00.000Z",
    },
  ]);
  expect(ir.getSessions().map((s) => [s.source, s.sessionId])).toEqual([
    ["editor", "one"],
    ["other", "one"],
    ["editor", "two"],
  ]);
});

it("uses ordinals for boundaries even when IDs follow a different order", () => {
  const ir = new InteractionRecall(":memory:");
  ir.migrate();
  ir.ingest({
    cursor: ir.getCursor(source),
    bytesRead: 1,
    interactions: [
      message(11, "final_answer", "End"),
      message(7, "user", "Start"),
      message(3, "final_answer", "Before"),
    ],
  });
  expect(ir.getSessionSpans(source).map((span) => span.id)).toEqual([3, 1]);
  expect(ir.getResponseSpanById(2).messages.map((m) => m.id)).toEqual([2, 1]);
});

it("supports the host's active session, standalone selection and all three detail levels", () => {
  const ir = fixture();
  const run = (...args: string[]) => runRecallCommand(ir, ["recall", ...args], source);
  expect(run("apples").result).toMatchObject({ detail: "preview", memories: [] });
  expect(
    runRecallCommand(ir, ["recall", "apples", "--source", "editor", "--active-session", "one"])
      .result,
  ).toEqual(run("apples").result);
  const search = run("apples", "--include-active", "--sort", "recent");
  expect(search.matches).toEqual([
    { spanId: 7, matchedIds: [6] },
    { spanId: 4, matchedIds: [4, 1] },
  ]);
  expect(search.result).toMatchObject({
    memories: [{ excerpts: [{ role: "user", content: "Any [apples] left?" }] }, { spanId: 4 }],
  });
  expect(run("--span", "1").result).toMatchObject({
    detail: "conversation",
    memories: [
      {
        spanId: 4,
        commentaryOmitted: true,
        messages: [{ role: "user" }, { role: "user" }, { role: "assistant" }],
      },
    ],
  });
  expect(run("--session", "one", "--limit", "1", "--detail", "raw").result).toMatchObject({
    memories: [
      {
        spanId: 7,
        complete: false,
        commentaryOmitted: false,
        messages: [
          { role: "user", content: "Any apples left?" },
          { role: "assistant", content: "Checking" },
        ],
      },
    ],
  });
  expect(run("--session", "one", "--limit", "1", "--detail", "preview").result).toMatchObject({
    memories: [
      {
        excerpts: [{ role: "user", content: "Any apples left?" }],
      },
    ],
  });
  expect(runRecallCommand(ir, ["sessions", "--workspace", "repos"]).result).toEqual({
    sessions: ir.getSessions(),
  });
  expect(() => run("--span", "1", "--detail", "preview")).toThrow(/conversation/);
  expect(() => run("--session", "one", "apples")).toThrow(/search options/);
  expect(() => runRecallCommand(ir, ["recall", "--session", "one"])).toThrow(/source/);
});
