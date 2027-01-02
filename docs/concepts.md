# How the graph represents knowledge

An **entity** is a subject you want to understand. An **edge** describes a
relationship between two entities. Each has its own history, so you can
change what you know about a relationship without revising either endpoint.

Consider a project that starts using the Knowledge Graph.

```text
External Memory ── contains ──▶ Knowledge Graph
```

The project can explain why External Memory exists. The Knowledge Graph
can describe what it stores. The edge can explain how the project uses
that graph. A different project can connect to the same graph entity and
describe its own use independently.

## How a conclusion changes

Each **revision** records what prompted a change (`content`) and the
understanding that follows from it (`conclusion`). Here's how the project's
purpose might evolve.

| Revision | What we learned | Current understanding at that point |
| --- | --- | --- |
| 1 | Conversation summaries can omit decisions we need later. | External Memory preserves decisions across conversations. |
| 2 | A decision alone doesn't explain why we changed our minds. | External Memory preserves decisions and the reasoning behind them across conversations. |

If the second conclusion only said “Keep the reasoning,” a reader would
have to dig through history to learn the original purpose. Carry forward
what still holds so the latest conclusion stands on its own.

```text
External Memory → Revision 2 → Revision 1
```

**Current** means the revision the entity or edge points to. It may be
years old. The graph doesn't monitor sources or decide when to reconsider
a conclusion. You or your agent can revisit it and record a new revision.

## When a relationship ends

Suppose a project stops using the graph. Add a revision to its edge with
`active: false`, a label such as `formerly used`, and a conclusion explaining
the change. Both entities can stay active. If the project adopts the graph
again, another revision can reactivate the same edge. The endpoints stay
fixed throughout.

## Where sources belong

A **source** points to material you can consult again. It belongs to
exactly one entity, edge, or revision. Each can have many sources.

- Link the repository to the **External Memory** entity.
- Link the README describing the modules to the **contains** edge.
- Link the commit that moved conclusions into revisions to **revision 2**.

The consumer interprets the reference and checks what the evidence supports.
If a document disappears, its associated conclusion and reasoning remain
readable, though verification may be harder.

See [Usage](usage.md) to record and retrieve these examples.
