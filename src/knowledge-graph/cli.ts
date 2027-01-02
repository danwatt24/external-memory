import { parseArgs } from "node:util";
import type { KnowledgeGraph, SourceOwner } from "./index.js";

export function runCommand(db: KnowledgeGraph, argv: string[]) {
  const {
    positionals: [command],
    values: args,
  } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      entity: { type: "string" },
      edge: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      active: { type: "string" },
      label: { type: "string" },
      revision: { type: "string" },
      name: { type: "string" },
      content: { type: "string" },
      conclusion: { type: "string" },
      span: { type: "string", multiple: true },
      source: { type: "string", multiple: true },
    },
  });

  function required(name: "name" | "content" | "conclusion") {
    const value = args[name];
    if (!value) throw new Error(`Missing --${name}`);
    return value;
  }

  function idFor(key: "entity" | "edge" | "revision" | "from" | "to") {
    if (args[key] === undefined) throw new Error("Missing --" + key);
    const id = Number(args[key]);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid --" + key + " ID");
    return id;
  }

  function revisionOwner() {
    const owner = sourceOwner();
    if (owner.revisionId !== undefined) throw new Error("Use --entity or --edge for revisions");
    return owner;
  }

  function sourceOwner(): SourceOwner {
    const owners = (["entity", "edge", "revision"] as const).filter(
      (key) => args[key] !== undefined,
    );
    if (owners.length !== 1)
      throw new Error("Specify exactly one of --entity, --edge or --revision");
    const [owner] = owners;
    const id = idFor(owner);
    if (owner === "entity") return { entityId: id };
    if (owner === "edge") return { edgeId: id };
    return { revisionId: id };
  }

  function readSources() {
    const conversations = (args.span ?? []).map((value) => {
      const spanId = Number(value);
      if (!Number.isSafeInteger(spanId) || spanId < 1) throw new Error("Invalid --span ID");
      return { kind: "conversation", locator: { spanId } };
    });
    const sources = (args.source ?? []).map((value) => {
      const source = JSON.parse(value);
      if (typeof source?.kind !== "string" || !source.kind.trim() || !("locator" in source)) {
        throw new Error("Expected --source JSON with a nonempty kind and a locator");
      }
      return { kind: source.kind, locator: source.locator };
    });
    return [...conversations, ...sources];
  }

  if ((args.source || args.span) && command !== "revise" && command !== "add-source") {
    throw new Error("Use --source or --span with revise or add-source");
  }

  if ((args.active !== undefined || args.label !== undefined) && command !== "revise")
    throw new Error("Use --active or --label with revise");
  if (args.active !== undefined && args.active !== "true" && args.active !== "false")
    throw new Error("Expected --active true or false");

  let result;
  let changed = false;

  switch (command) {
    case "entities":
      result = db.getEntities();
      break;
    case "create-entity":
      result = db.createEntity(required("name"));
      changed = true;
      break;
    case "entity":
      result = db.getEntity(idFor("entity"));
      if (!result) throw new Error("Unknown entity ID: " + args.entity);
      break;
    case "edges":
      result = db.getEdges(args.entity === undefined ? undefined : idFor("entity"));
      break;
    case "create-edge":
      result = db.createEdge(idFor("from"), idFor("to"));
      changed = true;
      break;
    case "edge":
      result = db.getEdge(idFor("edge"));
      if (!result) throw new Error(`Unknown edge ID: ${args.edge}`);
      break;
    case "revisions":
      result = db.getRevisions(revisionOwner());
      break;
    case "sources":
      result = db.getSources(sourceOwner());
      break;
    case "add-source": {
      const owner = sourceOwner();
      const sources = readSources();
      if (sources.length !== 1) throw new Error("Provide exactly one --source or --span");
      result = db.addSource({ ...owner, ...sources[0] });
      changed = true;
      break;
    }
    case "revise":
      result = db.addRevision({
        ...revisionOwner(),
        active: args.active === undefined ? undefined : args.active === "true",
        label: args.label === "" ? null : args.label,
        content: required("content"),
        conclusion: required("conclusion"),
        sources: readSources(),
      });
      changed = true;
      break;
    default:
      throw new Error(
        "Choose entities, entity, create-entity, edges, create-edge, edge, revisions, revise, sources, or add-source",
      );
  }

  return { result, changed };
}
