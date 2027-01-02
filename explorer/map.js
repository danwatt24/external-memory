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
    {
      selector: "edge.relationship",
      style: {
        events: "yes",
        "text-events": "yes",
        "curve-style": "bezier",
        "line-color": "#70aaa1",
        "target-arrow-color": "#078677",
        "target-arrow-shape": "triangle",
        "arrow-scale": 1.4,
        width: 3,
        "overlay-opacity": 0,
        label: "data(caption)",
        "font-size": 14,
        "font-weight": 600,
        "font-family": "system-ui",
        "text-background-shape": "roundrectangle",
        color: "#00695c",
        "text-background-opacity": 1,
        "text-background-color": "#def3ee",
        "text-background-padding": 4,
      },
    },
    {
      selector: "edge.relationship.active",
      style: { width: 5, "line-color": "#078677", "text-background-color": "#d2eee9" },
    },
    {
      selector: "node.entity.leaf",
      style: { width: 40, height: 40, "font-size": 16, "font-weight": 600 },
    },
    {
      selector: "node.entity.inactive",
      style: { "background-color": "#9398a3", "border-color": "#e0e2e7", color: "#666c78" },
    },
    {
      selector: "edge.relationship.inactive",
      style: {
        "line-style": "dashed",
        "line-color": "#d52c3f",
        "target-arrow-color": "#d52c3f",
        color: "#af2032",
      },
    },
    {
      selector: "node.anchor",
      style: {
        width: 22,
        height: 22,
        opacity: 0,
        "background-image": "none",
        "border-width": 2,
        label: "",
        events: "no",
      },
    },
    { selector: ".future", style: { visibility: "hidden", events: "no" } },
    {
      selector: ".changed",
      style: { "underlay-color": "#df921d", "underlay-opacity": 0.25, "underlay-padding": 10 },
    },
    { selector: ".dim", style: { opacity: 0.2 } },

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

// Lay out each connected component once, including shared destinations only once.
function drawMap(subjects) {
  cy.resize();
  cy.elements().remove();
  for (const subject of subjects) {
    const data = { id: subject.key, name: subject.name, subject };
    const item =
      subject.fromEntityId == null
        ? cy.add({ classes: "entity", data })
        : cy.add({
            classes: "relationship",
            data: {
              ...data,
              source: "entity-" + subject.fromEntityId,
              target: "entity-" + subject.toEntityId,
              caption: subject.label || "#" + subject.id,
            },
          });
    item.toggleClass("inactive", subject.active === false);
  }
  const groups = cy
    .elements()
    .components()
    .map((component) => {
      const nodes = component.nodes();
      const core = nodes
        .filter((node) => node.degree() > 1)
        .sort((a, b) => a.data("subject").id - b.data("subject").id);
      nodes.filter((node) => node.degree() === 1).addClass("leaf");
      if (core.length > 1) {
        // Start hubs apart and their leaves on the outside to avoid folded branches.
        core.forEach((hub, i) => {
          const angle = (7 * Math.PI) / 6 + (2 * Math.PI * i) / core.length;
          const x = 180 * Math.cos(angle),
            y = 180 * Math.sin(angle);
          hub.position({ x, y });
          const leaves = hub.neighborhood().nodes(".leaf");
          leaves.forEach((leaf, j) => {
            const a = angle + Math.PI * ((j + 0.5) / leaves.length - 0.5);
            leaf.position({ x: x + 180 * Math.cos(a), y: y + 180 * Math.sin(a) });
          });
        });
        component
          .layout({
            name: "cose",
            fit: false,
            animate: false,
            randomize: false,
            gravity: 0,
            nodeRepulsion: 1100000,
            idealEdgeLength: 40,
            edgeElasticity: (edge) => (edge.connectedNodes(".leaf").length ? 25 : 180),
            initialTemp: 20,
            minTemp: 0.1,
          })
          .run();
        nodes.forEach((n) => n.position("x", n.position("x") * 1.35));
      } else {
        const hub = core.length ? core : nodes.first();
        hub.removeClass("leaf");
        const ring = nodes.not(hub);
        ring.forEach((node, i) => {
          const angle = (2 * Math.PI * i) / ring.length - (ring.length > 2 ? Math.PI / 2 : 0);
          node.position({ x: 200 * Math.cos(angle), y: 175 * Math.sin(angle) });
        });
      }
      for (const node of nodes.filter(".leaf")) {
        node.toggleClass(
          "above",
          node.position("y") + 40 < node.neighborhood().nodes().first().position("y"),
        );
      }
      return { nodes, ...nodes.boundingBox() };
    });

  const gap = 70;
  const area = groups.reduce((sum, g) => sum + (g.w + gap) * (g.h + gap), 0);
  const height = Math.max(...groups.map((g) => g.h), Math.sqrt(area / 1.6));
  let x = 0;
  const remaining = groups.sort((a, b) => b.h - a.h);
  while (remaining.length) {
    const column = [remaining.shift()];
    let used = column[0].h;
    while (remaining.length && used + gap + remaining[0].h <= height) {
      used += gap + remaining[0].h;
      column.push(remaining.shift());
    }
    const width = Math.max(...column.map((g) => g.w));
    let y = (height - used) / 2;
    for (const group of column) {
      group.nodes.shift({ x: x + (width - group.w) / 2 - group.x1, y: y - group.y1 });
      y += group.h + gap;
    }
    x += width + gap;
  }
}

function chainDirection(item) {
  if (item.isNode()) return 1;
  return item.target().position("x") < item.source().position("x") ? -1 : 1;
}

// A temporary anchor lets an edge own a rail without duplicating either endpoint.
function drawChain(item, revisions, offset) {
  const direction = chainDirection(item);
  const subject = item.data("subject");
  const origin = item.isEdge() ? item.midpoint() : item.position();
  const { x, y } = origin;
  let anchor = item;
  if (item.isEdge()) {
    anchor = cy.$id("anchor");
    if (!anchor.length)
      anchor = cy.add({
        classes: "chain anchor",
        data: { id: "anchor", name: "" },
        position: origin,
      });
  }
  const railY =
    item.isEdge() && Math.abs(item.source().position("y") - item.target().position("y")) < 120
      ? y - 95
      : y;
  const first = Math.max(0, Math.ceil(offset - 1.35));
  const last = Math.min(revisions.length - 1, Math.floor(offset + 3.35));
  cy.batch(() => {
    cy.nodes(".revision")
      .filter((node) => node.data("index") < first || node.data("index") > last)
      .remove();
    let source = anchor.id();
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
          data: { id, name, subject, revision, index },
        });
      }

      const slot = index - offset;
      const distance = Math.max(-slot, slot - 2, 0);
      const opacity = 1 - distance / 1.35;
      const dx = (revisions.length > 3 ? 190 : 145) + slot * 114;
      node.position({ x: x + direction * dx, y: railY });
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
  if (node.is(".shared")) return node.closedNeighborhood();
  const item = cy.$id(node.data("subject").key);
  const adjacent = item.isEdge() ? item.union(item.connectedNodes()) : item.closedNeighborhood();
  return adjacent.union(cy.$(".chain, .inline")).not(".future");
}

function focusMap(node, animate = true) {
  cy.stop(true);
  cy.resize();
  const bounds = (node ? neighborhood(node) : cy.elements().not(".future")).boundingBox();
  const padding = node ? 56 : 68;
  const fit = cy.getFitViewport(bounds, padding);
  if (!fit) return;
  const zoom = Math.min(fit.zoom, node ? Math.max(1, cy.zoom()) : 1.35);

  // Center the click, shifting only enough to keep its connections in view.
  function offset(size, start, end, center) {
    const target = size / 2 - center * zoom;
    return Math.max(padding - start * zoom, Math.min(target, size - padding - end * zoom));
  }
  const center = (node?.isEdge() ? node.midpoint() : node?.position()) ?? {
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
    if (node.isEdge()) node.addClass("active");
    else node.union(node.connectedEdges()).addClass("active");
  });
}

function zoomBy(factor) {
  cy.stop(true).zoom({
    level: cy.zoom() * factor,
    renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
  });
}

cy.on("tapstart scrollzoom pinchzoom", () => cy.stop(true));
cy.on("mouseover", "node, edge.relationship", () => (cy.container().style.cursor = "pointer"));
cy.on("mouseout", "node, edge.relationship", () => (cy.container().style.cursor = ""));
document.querySelector("#zoom-in").onclick = () => zoomBy(1.25);
document.querySelector("#zoom-out").onclick = () => zoomBy(0.8);
document.querySelector("#fit").onclick = () => focusMap();
