function nodeIcon(id) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white" stroke-linejoin="round" stroke-width="1.7">${document.getElementById(id).innerHTML}</svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

const cy = cytoscape({
  container: document.querySelector("#map"),
  layout: { name: "preset" },
  minZoom: 0.05,
  maxZoom: 3,
  autounselectify: true,
  autoungrabify: true,
  boxSelectionEnabled: false,
  style: [
    {
      selector: "node",
      style: {
        label: "data(name)",
        "font-family": "system-ui, sans-serif",
        "font-size": 15,
        "font-weight": 500,
        "text-wrap": "wrap",
        "text-max-width": 156,
        "text-margin-y": 9,
        "text-events": "yes",
        "text-valign": "bottom",
        "text-outline-width": 3,
        "text-outline-color": "#f8f9fc",
        color: "#343953",
        width: 32,
        height: 32,
        "background-color": "#078677",
        "background-image": nodeIcon("tag"),
        "background-width": "56%",
        "background-height": "56%",
        "border-width": 4,
        "border-color": "#d2eee9",
        "overlay-opacity": 0,
      },
    },
    { selector: ".above", style: { "text-valign": "top", "text-margin-y": -9 } },
    {
      selector: ".entity",
      style: {
        width: 56,
        height: 56,
        "font-size": 18,
        "font-weight": 700,
        color: "#27233f",
        "background-image": nodeIcon("cube"),
        "background-color": "#5844c8",
        "border-width": 6,
        "border-color": "#e2dcfc",
      },
    },
    {
      selector: "edge",
      style: { width: 2, "line-color": "#aab2ce", "curve-style": "straight", events: "no" },
    },
    { selector: ".dim", style: { opacity: 0.2 } },
    { selector: "edge.active", style: { "line-color": "#449f97", width: 3 } },
    {
      selector: "node.active",
      style: {
        "outline-width": 2,
        "outline-offset": 3,
        "outline-color": "#078677",
      },
    },
    { selector: ".entity.active", style: { "outline-color": "#5844c8" } },
    {
      selector: "node.revision, node.citation",
      style: {
        "background-image": nodeIcon("clock"),
        "background-color": "#b9650c",
        "border-color": "#ffe5bd",
        "outline-color": "#b9650c",
        "font-size": 13,
        "font-weight": 600,
        color: "#854713",
        "z-index": 4,
      },
    },
    {
      selector: "edge.chain",
      style: {
        width: 2,
        "line-color": "#d59b51",
        "target-arrow-color": "#d59b51",
        "target-arrow-shape": "triangle",
        "curve-style": "bezier",
        "z-index": 2,
      },
    },
    { selector: "edge.gap", style: { "line-style": "dashed", "target-arrow-shape": "none" } },
    { selector: ".active", style: { "z-index": 5 } },
    { selector: ".muted", style: { opacity: 0.55 } },
    { selector: ".covered", style: { visibility: "hidden" } },
    {
      selector: "node.shared",
      style: {
        "text-valign": "center",
        "text-margin-y": 0,
        "text-max-width": 218,
        "font-size": 14,
        "line-height": 1.2,
      },
    },
    {
      selector: "node.citation",
      style: { "text-halign": "left", "text-margin-x": -12, color: "#42394d" },
    },
    {
      selector: "node.source",
      style: {
        "background-image": nodeIcon("clip"),
        "background-color": "#3469b3",
        "border-color": "#d6e6fc",
        "outline-color": "#3469b3",
        "text-halign": "right",
        "text-margin-x": 12,
        "text-max-width": 150,
        color: "#255490",
        "font-weight": 600,
      },
    },
    { selector: "edge.reference", style: { "line-style": "dashed", "line-color": "#92aecf" } },
    { selector: "edge.reference.active", style: { "line-color": "#3469b3" } },
    {
      selector: "edge.cites",
      style: {
        "line-color": "#7951b9",
        "target-arrow-color": "#7951b9",
        "target-arrow-shape": "triangle",
        "arrow-scale": 1.2,
        label: "cites",
        "font-family": "system-ui, sans-serif",
        "font-size": 12,
        "font-weight": 600,
        color: "#6740a5",
        "text-background-color": "#f8f9fc",
        "text-background-opacity": 1,
        "text-background-padding": 3,
      },
    },
    {
      selector: "edge.cites.arc",
      style: { "curve-style": "unbundled-bezier", "control-point-distances": "data(bend)" },
    },
    {
      selector: "node.inline",
      style: {
        width: 26,
        height: 26,
        "font-size": 12,
        "text-max-width": 192,
        "text-valign": "center",
        "text-margin-y": 0,
        "text-wrap": "ellipsis",
        "z-index": 4,
      },
    },
    { selector: "node.inline-citation", style: { "text-wrap": "wrap", "line-height": 1.2 } },
    { selector: "node.inline-source", style: { "text-max-width": 143 } },
    { selector: "node.outward-right", style: { "text-halign": "right", "text-margin-x": 10 } },
    { selector: "node.outward-left", style: { "text-halign": "left", "text-margin-x": -10 } },
  ],
});

// Arrange each entity's topics around it, then pack the groups into rows using
// their measured bounds (including labels). Selection never runs the layout.
function drawMap(entities) {
  cy.resize();
  cy.elements().remove();
  const groups = entities.map((entity) => {
    const id = "entity-" + entity.id;
    const hub = cy.add({ classes: "entity", data: { id, name: entity.name, entity } });
    const n = entity.topics.length;
    const radius = Math.max(130, n * 25);
    entity.topics.forEach((topic, index) => {
      const angle = (index * 2 * Math.PI) / n - (n <= 2 ? Math.PI / 4 : Math.PI / 2);
      const target = "topic-" + topic.id;
      cy.add({
        classes: Math.sin(angle) < -0.5 ? "topic above" : "topic",
        data: { id: target, name: topic.name, entity, topic },
        position: { x: radius * 1.22 * Math.cos(angle), y: radius * Math.sin(angle) },
      });
      cy.add({ data: { source: id, target } });
    });
    const nodes = hub.closedNeighborhood().nodes();
    return { nodes, ...nodes.boundingBox() };
  });

  const gap = 48;
  const area = groups.reduce((sum, g) => sum + (g.w + gap) * (g.h + gap), 0);
  const width = Math.sqrt(area * 1.65);
  let x = 0,
    y = 0,
    rowHeight = 0;
  for (const group of groups.sort((a, b) => b.h - a.h)) {
    if (x && x + group.w > width) {
      x = 0;
      y += rowHeight + gap;
      rowHeight = 0;
    }
    group.nodes.shift({ x: x - group.x1, y: y - group.y1 });
    x += group.w + gap;
    rowHeight = Math.max(rowHeight, group.h);
  }
}

function chainDirection(topicNode) {
  const hub = topicNode.incomers(".entity").first();
  return topicNode.position("x") < hub.position("x") ? -1 : 1;
}

// Reuse nodes as they slide. Only the three full positions and the fading
// ends are mounted, even when the topic has a long history.
function drawChain(topicNode, revisions, offset) {
  const { x, y } = topicNode.position();
  const direction = chainDirection(topicNode);
  const { entity, topic } = topicNode.data();
  const first = Math.max(0, Math.ceil(offset - 1.35));
  const last = Math.min(revisions.length - 1, Math.floor(offset + 3.35));
  cy.batch(() => {
    cy.nodes(".revision")
      .filter((node) => node.data("index") < first || node.data("index") > last)
      .remove();
    let source = topicNode.id();
    let previousOpacity = 1;
    for (let index = first; index <= last; index++) {
      const revision = revisions[index];
      const id = "revision-" + revision.id;
      let node = cy.$id(id);
      if (!node.length) {
        const date = new Date(revision.createdAt).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        });
        const name = `#${revision.id} · ${index ? date : "Current"}`;
        node = cy.add({
          classes: "chain revision",
          data: { id, name, entity, topic, revision, index },
        });
      }

      const slot = index - offset;
      const distance = Math.max(-slot, slot - 2, 0);
      const opacity = 1 - distance / 1.35;
      const dx = (revisions.length > 3 ? 190 : 145) + slot * 114;
      node.position({ x: x + direction * dx, y });
      node.toggleClass("preview", distance > 0.5);
      node.style({ opacity, "text-opacity": Math.max(0, 1 - distance) });

      // The dashed lead-in is a continuation, not a direct pointer to an older revision.
      const gap = index === first && index > 0;
      let edge = cy.$id("link-" + id);
      if (edge.length && edge.source().id() !== source) edge.remove();
      if (!edge.length || edge.removed()) {
        edge = cy.add({
          classes: gap ? "chain gap" : "chain",
          data: { id: "link-" + id, source, target: id },
        });
      }
      edge.style("opacity", Math.min(opacity, previousOpacity));
      source = id;
      previousOpacity = opacity;
    }
  });
}

function neighborhood(node) {
  if (node.is(".shared") || !node.data("topic")) return node.closedNeighborhood();
  const topic = cy.$id("topic-" + node.data("topic").id);
  return topic.closedNeighborhood().union(cy.$(".chain, .inline"));
}

function focusMap(node, animate = true) {
  cy.stop(true);
  cy.resize();
  const bounds = (node ? neighborhood(node) : cy.elements()).boundingBox();
  const padding = 56;
  const fit = cy.getFitViewport(bounds, padding);
  if (!fit) return;
  const zoom = Math.min(fit.zoom, node ? Math.max(1, cy.zoom()) : 1.35);

  // Center the click, shifting only enough to keep its connections in view.
  function offset(size, start, end, center) {
    const target = size / 2 - center * zoom;
    return Math.max(padding - start * zoom, Math.min(target, size - padding - end * zoom));
  }
  const center = node?.position() ?? {
    x: (bounds.x1 + bounds.x2) / 2,
    y: (bounds.y1 + bounds.y2) / 2,
  };
  const pan = {
    x: offset(cy.width(), bounds.x1, bounds.x2, center.x),
    y: offset(cy.height(), bounds.y1, bounds.y2, center.y),
  };
  if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const linked = node?.is(".revision, .source, .citation");
    cy.animate(
      { pan, zoom },
      { duration: linked ? 560 : 300, easing: linked ? "ease-in-out-cubic" : "ease-out-cubic" },
    );
  } else {
    cy.viewport({ pan, zoom });
  }
}

function highlight(node) {
  cy.elements().removeClass("dim active muted covered");
  if (!node) return;
  const visible = neighborhood(node);
  const others = cy.elements().difference(visible);
  // Clear just the background labels and nodes behind the temporary chain.
  const chain = cy.$(".chain, .inline");
  if (chain.length) {
    const area = chain.boundingBox();
    const covered = others.nodes().filter((other) => {
      const box = other.boundingBox();
      return box.x1 < area.x2 && box.x2 > area.x1 && box.y1 < area.y2 && box.y2 > area.y1;
    });
    covered.union(covered.connectedEdges()).addClass("covered");
  }
  cy.batch(() => {
    others.addClass("dim");
    if (node.is(".revision"))
      visible.difference(node.closedNeighborhood()).not(".inline").addClass("muted");
    node.union(node.connectedEdges()).addClass("active");
  });
}

function zoomBy(factor) {
  cy.stop(true).zoom({
    level: cy.zoom() * factor,
    renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
  });
}

cy.on("tapstart scrollzoom pinchzoom", () => cy.stop(true));
cy.on("mouseover", "node", () => (cy.container().style.cursor = "pointer"));
cy.on("mouseout", "node", () => (cy.container().style.cursor = ""));
document.querySelector("#zoom-in").onclick = () => zoomBy(1.25);
document.querySelector("#zoom-out").onclick = () => zoomBy(0.8);
document.querySelector("#fit").onclick = () => focusMap();
