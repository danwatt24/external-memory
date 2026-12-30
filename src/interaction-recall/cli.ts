import { parseArgs } from "node:util";
import type { InteractionRecall, InteractionSource, SearchResult } from "./index.js";

function formatMemory({ span, excerpts }: SearchResult, detail: string) {
  const metadata = {
    spanId: span.id,
    startDate: span.messages[0].createdAt,
    endDate: span.messages[span.messages.length - 1].createdAt,
    complete: span.complete,
  };
  if (detail === "preview" && excerpts.length) return { ...metadata, excerpts };

  const messages = span.messages
    .filter((message) => detail === "raw" || message.contentType !== "commentary")
    .map(({ role, content }) => ({
      role: role === "agent" ? "assistant" : role,
      content:
        detail === "preview" && content.length > 240 ? `${content.slice(0, 240)} ...` : content,
    }));
  if (detail === "preview") return { ...metadata, excerpts: messages };
  return { ...metadata, commentaryOmitted: messages.length < span.messages.length, messages };
}

export function runRecallCommand(
  ir: InteractionRecall,
  [command, ...argv]: string[],
  activeSource?: InteractionSource,
) {
  if (command === "sessions") {
    const { values } = parseArgs({ args: argv, options: { workspace: { type: "string" } } });
    return { result: { sessions: ir.getSessions(values.workspace) }, matches: [] };
  }
  if (command !== "recall") throw new Error("Choose recall or sessions");

  const { positionals, values: args } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      source: { type: "string" },
      "active-session": { type: "string" },
      "include-active": { type: "boolean" },
      session: { type: "string" },
      turn: { type: "string" },
      span: { type: "string" },
      detail: { type: "string" },
      sort: { type: "string" },
      limit: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
    },
  });
  const query = positionals.join(" ");
  if (args.turn !== undefined && (!args.turn || !args.session)) {
    throw new Error("Specify --session and --turn together");
  }
  const direct = args.session !== undefined || args.span !== undefined;
  const detail = args.detail ?? (direct ? "conversation" : "preview");
  if (!["preview", "conversation", "raw"].includes(detail)) {
    throw new Error("Detail must be preview, conversation, or raw");
  }
  if (direct && (query || args.sort !== undefined || args["active-session"] !== undefined)) {
    throw new Error("Session and span reads cannot be combined with search options");
  }
  if (
    args.session === undefined &&
    (args.limit !== undefined || args.from !== undefined || args.to !== undefined)
  ) {
    throw new Error("--limit, --from, and --to require --session");
  }

  let results: SearchResult[];
  let selection: { sessionId: string; limit: number; from?: string; to?: string } | undefined;
  if (args.span !== undefined) {
    if (args.session !== undefined || args.source !== undefined)
      throw new Error("Use --span alone");
    if (detail === "preview") throw new Error("Use conversation or raw detail for --span");
    const id = Number(args.span);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid span ID");
    results = [{ span: ir.getResponseSpanById(id), matchedIds: [], excerpts: [] }];
  } else if (args.session !== undefined) {
    const kind = args.source ?? activeSource?.kind;
    if (!kind || !args.session) throw new Error("Specify --source and --session");
    const source = { kind, sessionId: args.session };
    if (args.turn !== undefined) {
      if (args.limit !== undefined || args.from !== undefined || args.to !== undefined)
        throw new Error("Cannot combine --turn with --limit, --from or --to");
      if (detail === "preview") throw new Error("Use conversation or raw detail for --turn");
      const span = ir.getResponseSpanByTurn(source, args.turn);
      if (!span) throw new Error(`No completed span for turn: ${args.turn}`);
      results = [{ span, matchedIds: [], excerpts: [] }];
    } else {
      const limit = Number(args.limit ?? 5);
      const from = args.from === undefined ? undefined : new Date(args.from).toISOString();
      const to = args.to === undefined ? undefined : new Date(args.to).toISOString();
      selection = { sessionId: args.session, limit, from, to };
      results = ir
        .getSessionSpans(source, { limit, from, to })
        .map((span) => ({ span, matchedIds: [], excerpts: [] }));
    }
  } else {
    const sort = args.sort ?? "relevance";
    if (sort !== "relevance" && sort !== "recent")
      throw new Error("Sort must be relevance or recent");
    if (args.source !== undefined || args["active-session"] !== undefined) {
      const sessionId = args["active-session"];
      if (!args.source || !sessionId || args["include-active"]) {
        throw new Error("Use --source and --active-session together without --include-active");
      }
      activeSource = { kind: args.source, sessionId };
    }
    results = ir.search(query, {
      activeSource: args["include-active"] ? undefined : activeSource,
      sort,
    });
  }

  return {
    result: {
      query,
      detail,
      ...selection,
      memories: results.map((result) => formatMemory(result, detail)),
    },
    matches: results.map(({ span, matchedIds }) => ({ spanId: span.id, matchedIds })),
  };
}
