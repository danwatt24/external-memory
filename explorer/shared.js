// JSON object key order is incidental. Array order, source kind, and every
// locator field (including the commit or section) are part of the reference.
function sourceKey({ kind, locator }) {
  return JSON.stringify([kind, locator], (_, value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, value[key]]),
    );
  });
}

function revisionKey(revisionId) {
  return sourceKey({ kind: "revision", locator: { revisionId } });
}

async function indexSources(entities) {
  const groups = new Map();
  const revisions = new Map();
  for (const entity of entities) {
    for (const topic of entity.topics) {
      const history = await window.xm.readRevisions(topic.id);
      for (const revision of history) {
        const owner = { entity, topic, revision };
        revisions.set(revisionKey(revision.id), owner);
        for (const source of revision.sources) {
          const key = sourceKey(source);
          if (!groups.has(key)) groups.set(key, { source, owners: new Map() });
          groups.get(key).owners.set(revision.id, owner);
        }
      }
    }
  }
  return { groups, revisions };
}

function sourceName(source) {
  return source.kind === "file" && typeof source.locator?.path === "string"
    ? source.locator.path.split("/").pop()
    : sourceLabel(source);
}

function drawShared(groups) {
  cy.elements().remove();
  for (const [index, { source, owners }] of groups.entries()) {
    const target = "source-" + index;
    const name = sourceName(source);
    cy.add({ classes: "shared source", data: { id: target, name, reference: source } });
    for (const owner of owners.values()) {
      const { revision, entity, topic } = owner;
      const id = "citation-" + revision.id;
      if (!cy.$id(id).length) {
        cy.add({
          classes: "shared citation",
          data: { id, name: `#${revision.id} · ${topic.name}\n${entity.name}`, ...owner },
        });
      }
      cy.add({ classes: "reference", data: { source: id, target } });
    }
  }

  // Each connected group has a column for revisions and one for sources.
  // Pack the groups into two lanes, keeping the largest ones at the top.
  const components = cy
    .elements()
    .components()
    .sort((a, b) => b.length - a.length);
  const heights = [0, 0];
  for (const component of components) {
    const revisions = component.nodes(".citation").toArray();
    const sources = component.nodes(".source").toArray();
    // Place nodes near the average position of their neighbors to reduce crossings.
    for (const column of [sources, revisions, sources]) {
      const opposite = column === sources ? revisions : sources;
      const rank = (node) =>
        node
          .neighborhood()
          .nodes()
          .reduce((sum, n) => sum + opposite.indexOf(n), 0) / node.degree();
      column.sort((a, b) => rank(a) - rank(b));
    }
    const lane = heights[0] <= heights[1] ? 0 : 1;
    const rows = Math.max(revisions.length, sources.length);
    const height = rows * 78;
    const x = lane * 600;
    for (const [column, nodes] of [revisions, sources].entries()) {
      nodes.forEach((node, i) =>
        node.position({
          x: x + column * 140,
          y: heights[lane] + (height * (i + 0.5)) / nodes.length,
        }),
      );
    }
    heights[lane] += height + 32;
  }
}

function showSharedSource(node) {
  const source = node.data("reference");
  const citations = node.incomers(".citation");
  $("section small").textContent = `Shared ${source.kind} · ${citations.length} revisions`;
  $("section time").textContent = "";
  $("section h2").textContent = sourceLabel(source);
  $("#history").hidden = $("#revision-note").hidden = true;
  $("#conclusion").textContent = "";
  $("#source-groups").replaceChildren(sourceGroup("Shared source", [source]));
  const topics = $("#topics");
  topics.replaceChildren();
  for (const citation of citations) {
    const { revision, entity, topic } = citation.data();
    const button = document.createElement("button");
    button.textContent = `#${revision.id} · ${entity.name} → ${topic.name}`;
    button.addEventListener("click", () => selectNode(citation));
    topics.append(button);
  }
  $("section").scrollTop = 0;
}
