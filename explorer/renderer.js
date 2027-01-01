const $ = (selector) => document.querySelector(selector);
const sourcesButton = $("#show-sources");
const slider = $("#revision-scroll");
let selection;
let sharedView = false;
let chain = [];
let chainPosition = 0;
let slideFrame;
let sourceIndex;

// Archived messages are untrusted. Keep HTML literal and never fetch embedded images.
const markdown = markdownit({ html: false, breaks: true });
markdown.validateLink = (url) => /^https?:\/\//i.test(url);
markdown.renderer.rules.image = (tokens, index) =>
  markdown.utils.escapeHtml(tokens[index].content || "[Image]");
// Use CSS classes for table alignment because the explorer blocks inline styles.
function tableCell(tokens, index, options, env, renderer) {
  const cell = tokens[index];
  const alignment = cell.attrGet("style")?.replace("text-align:", "");
  if (alignment) cell.attrs = [["class", "align-" + alignment]];
  return renderer.renderToken(tokens, index, options);
}
markdown.renderer.rules.th_open = markdown.renderer.rules.td_open = tableCell;

function markSelected(container, selected) {
  for (const button of container.children) {
    button.setAttribute("aria-pressed", button === selected);
  }
}

function sourceLabel({ kind, locator }) {
  if (
    kind === "revision" &&
    Number.isSafeInteger(locator?.revisionId) &&
    Object.keys(locator).length === 1
  )
    return `Revision #${locator.revisionId}`;
  if (locator?.spanId != null) return `Span #${locator.spanId}`;
  if (locator?.source && locator.sessionId && typeof locator.turnId === "string")
    return `Turn · ${locator.turnId.slice(-8)}`;
  for (const key of ["path", "title", "url", "promptPrefix", "quote", "repo"]) {
    if (typeof locator?.[key] === "string" && locator[key]) return locator[key];
  }
  return typeof locator === "string" ? locator : JSON.stringify(locator);
}

async function showConversation(row, locator) {
  const raw = row.querySelector("pre");
  const status = document.createElement("div");
  status.className = "span-status";
  status.textContent = "Loading conversation…";
  raw.before(status);
  try {
    const span = await window.xm.readSpan(locator);
    if (!span) {
      status.textContent = "No local interactions.db found.";
      return;
    }
    if (span.unresolved) {
      status.textContent = "No completed exchange found yet. Reopen after ingestion to try again.";
      return;
    }
    const chat = $("#conversation").content.firstElementChild.cloneNode(true);
    const date = new Date(span.messages[0].createdAt).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
    const prefix = locator.spanId == null ? `Span #${span.id} · ` : "";
    chat.querySelector("time").textContent = prefix + date + (span.complete ? "" : " · Incomplete");
    const labels = { user: "You", final_answer: "Assistant", commentary: "Commentary" };
    for (const { contentType, content } of span.messages) {
      const message = document.createElement("div");
      message.className = "message " + contentType;
      const author = document.createElement("strong");
      author.textContent = labels[contentType];
      const body = document.createElement("div");
      body.className = "markdown";
      body.innerHTML = markdown.render(content);
      for (const link of body.querySelectorAll("a")) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      message.append(author, body);
      chat.append(message);
    }
    chat.querySelector("label").hidden = !chat.querySelector(".commentary");
    raw.hidden = Object.keys(locator).length === 1;
    status.replaceWith(chat);
  } catch (error) {
    status.textContent = "Could not load conversation. " + error.message;
  }
}

function sourceGroup(label, sources) {
  const group = document.createElement("div");
  group.className = "source-group";
  const heading = document.createElement("small");
  heading.textContent = `${label} (${sources.length})`;
  group.append(heading);
  for (const { kind, locator } of sources) {
    const row = $("#source-row").content.firstElementChild.cloneNode(true);
    row.querySelector("b").textContent = kind;
    row.querySelector("span").textContent = sourceLabel({ kind, locator });
    row.querySelector("pre").textContent = JSON.stringify(locator, null, 2);
    if (kind === "conversation" && (locator?.spanId != null || locator?.turnId != null)) {
      row.addEventListener("toggle", () => {
        if (!row.open) row.querySelector(".span-status")?.remove();
        else if (!row.querySelector(".conversation")) showConversation(row, locator);
      });
    }
    group.append(row);
  }
  return group;
}

function showSources(entity, topic, revision) {
  const groups = $("#source-groups");
  if (revision) {
    groups.replaceChildren(sourceGroup(`Revision #${revision.id}`, revision.sources));
  } else {
    groups.replaceChildren(sourceGroup(`Entity · ${entity.name}`, entity.sources));
  }
  if (topic && !revision) {
    groups.append(sourceGroup(`Topic · ${topic.name}`, topic.sources));
    if (topic.currentRevisionId !== null) {
      groups.append(
        sourceGroup(`Current revision #${topic.currentRevisionId}`, topic.currentSources),
      );
    }
  }
  sourcesButton.querySelector("b").textContent = groups.querySelectorAll("details").length;
}

function showRevision(revision, button) {
  markSelected($("#revisions"), button);
  $("#reasoning").textContent = revision.content;
  $("#past-conclusion").textContent =
    revision.conclusion ?? "No conclusion recorded for this revision.";
  $("#revision-sources").replaceChildren(sourceGroup("Revision sources", revision.sources));
  $("article").scrollTop = 0;
}

async function openHistory() {
  const list = $("#revisions");
  const status = $("#history-status");
  $("#history-title").textContent = $("section h2").textContent;
  list.replaceChildren();
  status.textContent = "Loading revisions…";
  $("#history-dialog").showModal();
  try {
    const revisions = await window.xm.readRevisions(selection.data("topic").id);
    if (!revisions.length) {
      status.textContent = "No revisions yet.";
      return;
    }
    status.textContent = "";
    for (const revision of revisions) {
      const button = $("#revision-button").content.firstElementChild.cloneNode(true);
      button.querySelector("strong").textContent = `Revision #${revision.id}`;
      button.querySelector("b").hidden = !revision.current;
      button.querySelector(".source-count span").textContent = revision.sources.length;
      button.querySelector(".source-count").title = "Revision sources";
      const time = button.querySelector("time");
      time.dateTime = revision.createdAt;
      time.textContent = new Date(revision.createdAt).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
      button.addEventListener("click", () => showRevision(revision, button));
      list.append(button);
    }
    const selected = selection.data("revision");
    const index = Math.max(
      0,
      revisions.findIndex((r) => (selected ? r.id === selected.id : r.current)),
    );
    showRevision(revisions[index], list.children[index]);
    list.children[index].scrollIntoView({ block: "nearest" });
  } catch (error) {
    status.textContent = error.message;
  }
}

async function loadChain(node) {
  const topic = node.data("topic");
  const history = await window.xm.readRevisions(topic.id);
  if (selection !== node) return;
  // Follow the stored pointers. IDs can be interleaved with other topics.
  const byId = new Map(history.map((r) => [r.id, r]));
  const linked = [];
  let id = topic.currentRevisionId;
  while (id != null) {
    const revision = byId.get(id);
    if (!revision) throw new Error(`Broken revision link at #${id}.`);
    linked.push(revision);
    byId.delete(id);
    id = revision.previousRevisionId;
  }
  chain = linked;
  $("#revision-count").hidden = false;
  $("#chain-controls").hidden = chain.length <= 3;
  const reverse = chainDirection(node) < 0;
  $("#chain-controls").classList.toggle("reverse", reverse);
  slider.dir = reverse ? "rtl" : "ltr";
  slider.max = Math.max(0, chain.length - 3);
  renderChain(node, 0);
}

function setRange(offset) {
  slider.value = offset;
  $("#newer").disabled = offset === 0;
  $("#older").disabled = offset === Number(slider.max);
  const label =
    chain.length > 3
      ? `Revisions ${offset + 1}–${offset + 3} of ${chain.length}`
      : chain.length + (chain.length === 1 ? " revision" : " revisions");
  $("#revision-count").textContent = label;
  slider.setAttribute("aria-valuetext", label);
}

function renderChain(topicNode, offset) {
  setRange(offset);
  chainPosition = offset;
  drawChain(topicNode, chain, offset);
}

function showInlineSources(node) {
  cy.$(".inline").remove();
  if (!node?.is(".revision")) return;
  const { revision, topic } = node.data();
  const direction = chainDirection(cy.$id("topic-" + topic.id));
  const side = direction > 0 ? "outward-right" : "outward-left";
  const sources = new Map(revision.sources.map((source) => [sourceKey(source), source]));
  const others = new Map();
  const link = (source, target) =>
    cy.add({ classes: "inline reference", data: { source, target } });

  // Leave the horizontal rail free, even when the selection is in the middle.
  const position = (dx, dy) => ({
    x: node.position("x") + direction * dx,
    y: node.position("y") + dy,
  });
  function addCitation(owner, position) {
    const id = "inline-citation-" + owner.revision.id;
    return cy.add({
      classes: "inline citation inline-citation " + side,
      data: {
        id,
        name: `#${owner.revision.id} · ${owner.topic.name}\n${owner.entity.name}`,
        ...owner,
      },
      position,
    });
  }

  // A revision may already be on the rail, or linked through another source.
  function findCitation(owner) {
    const id = owner.revision.id;
    const visible = cy.$id("revision-" + id).not(".preview");
    return visible.length ? visible : cy.$id("inline-citation-" + id);
  }

  let citationRow = 0;
  function cite(owner, incoming) {
    let other = findCitation(owner);
    if (!other.length) {
      other = addCitation(owner, position(112, -96 - citationRow++ * 62));
    }
    const [source, target] = incoming ? [other, node] : [node, other];
    cy.add({
      classes: other.is(".revision") ? "inline cites arc" : "inline cites",
      data: {
        source: source.id(),
        target: target.id(),
        bend: source.position("x") < target.position("x") ? -88 : 88,
      },
    });
  }

  // Only an exact local revision locator replaces a paperclip.
  for (const key of sources.keys()) {
    const owner = sourceIndex.revisions.get(key);
    if (!owner || owner.revision.id === revision.id) continue;
    cite(owner, false);
    sources.delete(key);
  }
  const incoming = sourceIndex.groups.get(revisionKey(revision.id));
  for (const owner of incoming?.owners.values() ?? []) {
    if (owner.revision.id !== revision.id) cite(owner, true);
  }

  const split = node.connectedEdges(".cites").length ? 0 : Math.ceil(sources.size / 2);
  let row = 0;
  for (const [key, reference] of sources) {
    const id = "inline-source-" + row;
    const dy = row < split ? (row - split) * 54 - 10 : (row - split) * 54 + 80;
    cy.add({
      classes: "inline source inline-source " + side,
      data: { id, name: sourceName(reference), reference },
      position: position(102, dy),
    });
    link(node.id(), id);
    for (const owner of sourceIndex.groups.get(key)?.owners.values() ?? []) {
      if (owner.revision.id === revision.id) continue;
      const visible = findCitation(owner);
      if (visible.length) {
        link(visible.id(), id);
        continue;
      }
      if (!others.has(owner)) others.set(owner, []);
      others.get(owner).push(id);
    }
    row++;
  }
  const end = Math.max(
    ...cy.nodes(".revision").map((n) => direction * (n.position("x") - node.position("x"))),
  );
  let i = 0;
  for (const [owner, targets] of others) {
    const other = addCitation(
      owner,
      position(Math.max(296, end + 64), (i++ - (others.size - 1) / 2) * 56),
    );
    for (const target of targets) link(other.id(), target);
  }
}

function scrollChain(offset, focus = false) {
  cancelAnimationFrame(slideFrame);
  const topic = cy.$id("topic-" + selection.data("topic").id);
  const index = selection.data("index");
  const start = chainPosition;
  const startTime = performance.now();
  const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220;
  setRange(offset);

  function slide(now) {
    const progress = duration ? Math.min(1, Math.max(0, now - startTime) / duration) : 1;
    chainPosition = offset + (start - offset) * (1 - progress) ** 3;
    const before = selection.position("x");
    drawChain(topic, chain, chainPosition);
    cy.nodes(".inline").shift({ x: selection.position("x") - before, y: 0 });
    if (progress < 1) {
      slideFrame = requestAnimationFrame(slide);
      return;
    }

    // Keep the same revision selected until it leaves the fully visible range.
    if (index != null) {
      const next = Math.max(offset, Math.min(index, offset + 2));
      selection = cy.$id("revision-" + chain[next].id);
      if (next !== index) showDetails(selection);
      // A previously off-screen citation may now be part of the visible chain.
      showInlineSources(selection);
      focus = true;
    }
    highlight(selection);
    if (focus) focusMap(selection);
  }
  slide(startTime);
}

function showDetails(node) {
  $("#locate").hidden = !node.is(".citation");
  const sharedSource = node.is(".source");
  sourcesButton.querySelector("span").textContent = sharedSource ? "Source details" : "Sources";
  sourcesButton.querySelector("b").hidden = sharedSource;
  if (sharedSource) return showSharedSource(node);
  const { entity, topic, revision } = node.data();
  const label = $("section small");
  const time = $("section time");
  $("#history").hidden = !topic;
  $("#revision-note").hidden = !revision;
  $("section h2").textContent = topic?.name ?? entity.name;
  $("#topics").replaceChildren();
  if (revision) {
    label.textContent = `${revision.id === topic.currentRevisionId ? "Current revision" : "Revision"} #${revision.id}`;
    time.textContent = new Date(revision.createdAt).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
    $("#revision-note p").textContent = revision.content;
    $("#conclusion").textContent =
      revision.conclusion ?? "No conclusion recorded for this revision.";
  } else if (topic) {
    label.textContent = "Current conclusion";
    time.textContent =
      "Updated " + new Date(topic.updatedAt).toLocaleDateString(undefined, { dateStyle: "medium" });
    $("#conclusion").textContent = topic.conclusion ?? "No conclusion yet.";
  } else {
    label.textContent = "Entity";
    time.textContent = "";
    $("#conclusion").textContent = "";
    if (!entity.topics.length) $("#topics").textContent = "No topics yet.";
    for (const item of entity.topics) {
      const button = $("#topic-button").content.firstElementChild.cloneNode(true);
      button.querySelector("span").textContent = item.name;
      button.title = item.name;
      button.addEventListener("click", () => selectNode(cy.$id("topic-" + item.id)));
      $("#topics").append(button);
    }
  }
  showSources(entity, topic, revision);
  $("section").scrollTop = 0;
}

async function selectNode(node, animate = true, revisionId) {
  if (node?.is(".inline-source")) {
    const source = node.data("reference");
    const group = sourceGroup("Revision source", [source]);
    group.querySelector("details").open = true;
    $("#source-groups").replaceChildren(group);
    // Let the canvas click finish before the dialog starts listening for outside clicks.
    setTimeout(() => $("#sources-dialog").showModal(), 0);
    return;
  }
  cancelAnimationFrame(slideFrame);
  if (node?.is(".inline-citation")) {
    // Follow the link in place so the camera can travel from the previous selection.
    revisionId = node.data("revision").id;
    node = cy.$id("topic-" + node.data("topic").id);
  }
  if (node?.is(".revision") && chain.length > 3) {
    const index = node.data("index");
    const offset = Math.max(index - 2, Math.min(slider.valueAsNumber, index));
    if (chainPosition !== offset) {
      selection = node;
      showInlineSources(node);
      showDetails(node);
      scrollChain(offset, true);
      return;
    }
  }
  selection = node;
  showInlineSources(node);
  if (!node?.is(".revision")) {
    chain = [];
    cy.$(".chain").remove();
    $("#chain-controls").hidden = true;
    $("#revision-count").hidden = !sharedView;
  }
  $("section").hidden = !node;
  if (node) showDetails(node);
  if (node?.is(".topic")) {
    try {
      await loadChain(node);
    } catch (error) {
      if (selection === node) {
        $("#revision-count").hidden = false;
        $("#revision-count").textContent = error.message;
      }
    }
    if (selection !== node) return;
    if (revisionId != null) {
      const index = chain.findIndex((item) => item.id === revisionId);
      if (index > 2) renderChain(node, index - 2);
      if (index >= 0) return selectNode(cy.$id("revision-" + revisionId), animate);
    }
  }
  highlight(node);
  focusMap(node, animate);
}

function overview() {
  selectNode();
}

async function refresh(shared = sharedView, locate = null) {
  $("#shared").disabled = $("#refresh").disabled = true;
  try {
    const entities = await window.xm.readGraph();
    if (!entities) throw new Error("No graph found at ~/.external-memory/knowledge.db.");
    if (!entities.length) throw new Error("No entities yet.");
    sourceIndex = await indexSources(entities);
    $("#status").hidden = true;
    $("#canvas").hidden = false;

    const previous = shared === sharedView ? selection : null;
    const revision = locate ?? previous?.data("revision");
    const parent = locate ? locate.topicId : previous?.data("topic")?.id;

    cancelAnimationFrame(slideFrame);
    sharedView = shared;
    $("#shared").setAttribute("aria-pressed", shared);
    $("#entity-count").hidden = $("#topic-count").hidden = shared;
    $("#shared-count").hidden = !shared;
    if (shared) {
      const groups = [...sourceIndex.groups.values()].filter((group) => group.owners.size > 1);
      drawShared(groups);
      const count = cy.nodes(".citation").length;
      $("#shared-count").textContent =
        groups.length + (groups.length === 1 ? " shared source" : " shared sources");
      $("#revision-count").textContent = count + " revisions";
      if (!groups.length) {
        $("#canvas").hidden = $("section").hidden = true;
        $("#status").textContent = "No two revisions share an exact source.";
        $("#status").hidden = false;
        selection = null;
        return;
      }
      const current = previous?.is(".source")
        ? cy
            .nodes(".source")
            .filter((n) => sourceKey(n.data("reference")) === sourceKey(previous.data("reference")))
            .first()
        : previous && cy.$id(previous.id());
      await selectNode(current?.length ? current : null, false);
      return;
    }

    drawMap(entities);
    const count = cy.nodes(".topic").length;
    $("#entity-count").textContent =
      entities.length + (entities.length === 1 ? " entity" : " entities");
    $("#topic-count").textContent = count + (count === 1 ? " topic" : " topics");
    const current = revision ? cy.$id("topic-" + parent) : previous && cy.$id(previous.id());
    await selectNode(current?.length ? current : null, false, revision?.id);
  } catch (error) {
    $("#canvas").hidden = $("section").hidden = true;
    $("#status").hidden = false;
    $("#status").textContent = error.message;
  } finally {
    $("#shared").disabled = $("#refresh").disabled = false;
  }
}

cy.on("tap", (event) => {
  if (event.target === cy) {
    if (selection) overview();
  } else if (event.target.isNode()) selectNode(event.target);
});
$("#map").addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const nodes = cy.nodes().not(".revision").toArray();
  if (chain.length) {
    const topic = cy.$id("topic-" + selection.data("topic").id);
    const revisions = cy
      .nodes(".revision")
      .toArray()
      .sort((a, b) => a.data("index") - b.data("index"));
    nodes.splice(nodes.indexOf(topic[0]) + 1, 0, ...revisions);
  }
  const index = selection ? nodes.indexOf(selection[0]) : step > 0 ? -1 : 0;
  selectNode(nodes[(index + step + nodes.length) % nodes.length]);
});
slider.addEventListener("input", () => scrollChain(slider.valueAsNumber));
$("#newer").addEventListener("click", () => scrollChain(slider.valueAsNumber - 1));
$("#older").addEventListener("click", () => scrollChain(slider.valueAsNumber + 1));
let wheelDistance = 0;
let lastWheel = 0;
$("#canvas").addEventListener(
  "wheel",
  (event) => {
    if (chain.length <= 3 || event.ctrlKey) return;
    const box = cy.nodes(".revision").renderedBoundingBox();
    const inside =
      event.clientX >= box.x1 &&
      event.clientX <= box.x2 &&
      event.clientY >= box.y1 &&
      event.clientY <= box.y2;
    if (!inside && !event.target.closest("#chain-controls")) return;
    event.preventDefault();
    event.stopPropagation();
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    // Trackpads emit many small deltas for a single gesture.
    if (event.timeStamp - lastWheel > 180 || wheelDistance * delta < 0) wheelDistance = 0;
    lastWheel = event.timeStamp;
    wheelDistance += event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? delta : delta * 40;
    if (Math.abs(wheelDistance) < 60) return;
    wheelDistance = 0;
    const direction =
      Math.abs(event.deltaX) > Math.abs(event.deltaY) && slider.dir === "rtl" ? -1 : 1;
    const offset = slider.valueAsNumber + direction * Math.sign(delta);
    if (offset >= 0 && offset <= Number(slider.max)) scrollChain(offset);
  },
  { capture: true, passive: false },
);
$("#overview").addEventListener("click", overview);
$("#dismiss").addEventListener("click", overview);
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !$("dialog[open]")) overview();
});
window.addEventListener("resize", () => {
  if ($("#canvas").hidden) return;
  focusMap(selection, false);
});

$("#shared").addEventListener("click", () => refresh(!sharedView));
$("#locate").addEventListener("click", () => refresh(false, selection.data("revision")));
$("#refresh").addEventListener("click", () => refresh());
$("#history").addEventListener("click", openHistory);
$("#close").addEventListener("click", () => $("#history-dialog").close());
sourcesButton.addEventListener("click", () => {
  if (selection?.is(".revision"))
    showSources(selection.data("entity"), selection.data("topic"), selection.data("revision"));
  $("#sources-dialog").showModal();
  $("#source-groups").scrollTop = 0;
});
refresh();
