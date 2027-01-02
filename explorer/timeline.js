const moment = document.querySelector("#moment");
let timer;
let finishTween;
let direction = 1;

function setPlaying(playing) {
  clearTimeout(timer);
  timer = undefined;
  const play = $("#play");
  play.title = playing ? "Pause" : direction === 1 ? "Play" : "Play backward";
  play.setAttribute("aria-label", play.title);
  $("#play-icon").setAttribute("d", playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M7 4v16l13-8Z");
}

function pauseTimeline() {
  setPlaying(false);
  finishTween?.();
}

function atTime(item, time) {
  const history = item.history
    .filter((r) => r.createdAt <= time)
    .map((r, i) => ({ ...r, current: i === 0 }));
  const current = history[0];
  return {
    ...item,
    history,
    currentRevisionId: current?.id ?? null,
    updatedAt: current?.createdAt ?? item.createdAt,
    conclusion: current?.conclusion ?? null,
    active: current?.active ?? null,
    label: current?.label ?? null,
  };
}

// A timestamp maps to one layout regardless of playback direction. Only changes
// to connectivity need a solver pass. Revisions reuse the previous positions.
function buildFrames(subjects) {
  const events = new Map();
  function record(time, item, revision) {
    if (!events.has(time)) events.set(time, []);
    events.get(time).push({ item, revision });
  }
  for (const item of subjects) {
    record(item.createdAt, item);
    for (const revision of item.history) record(revision.createdAt, item, revision);
  }
  let layout;
  return [...events.keys()].sort().map((time) => {
    const changes = events.get(time);
    if (changes.some((change) => !change.revision)) {
      drawMap(subjects.filter((item) => item.createdAt <= time));
      layout = new Map(
        cy.nodes().map((n) => [
          n.id(),
          {
            position: { ...n.position() },
            leaf: n.hasClass("leaf"),
            above: n.hasClass("above"),
          },
        ]),
      );
    }
    return { time, layout, changes };
  });
}

function prepareTimeline(subjects, previous, locate) {
  const frames = buildFrames(subjects);
  const last = frames.length - 1;
  moment.max = last;
  $("#playback").hidden = false;
  $("#play").disabled = last === 0;
  let index = last;

  function project(next, duration, initial = false) {
    finishTween?.();
    const prior = frames[index];
    const { time, layout, changes } = frames[next];
    index = next;
    moment.value = index;
    $("#start").disabled = $("#back").disabled = index === 0;
    $("#forward").disabled = $("#latest").disabled = index === last;
    $("#date").textContent = new Date(time).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
    $("#event").textContent = changes
      .map(({ item, revision }) => (revision ? "#" + revision.id + " · " + item.name : item.name))
      .join(" · ");
    $("#progress").textContent = index + 1 + " / " + frames.length;
    moment.setAttribute("aria-valuetext", $("#date").textContent + " · " + $("#event").textContent);

    const focus = initial ? previous : selection;
    const key = focus?.data("subject")?.key;
    const visible = [];
    const graph = cy.$(".entity, .relationship");
    const before = graph.not(".future");
    const camera = { pan: { ...cy.pan() }, zoom: cy.zoom() };
    const inactive = before.filter(".inactive");
    cy.batch(() => {
      for (const original of subjects) {
        const item = cy.$id(original.key);
        item.toggleClass("future", original.createdAt > time);
        if (original.createdAt > time) continue;
        const subject = index === last ? original : atTime(original, time);
        visible.push(subject);
        item.data("subject", subject);
        if (item.isEdge()) item.data("caption", subject.label || "#" + subject.id);
        else {
          const place = layout.get(item.id());
          item.position(place.position);
          item.toggleClass("leaf", place.leaf);
          item.toggleClass("above", place.above);
        }
        item.toggleClass("inactive", subject.active === false);
      }
    });
    sourceIndex = indexSources(visible);
    const entities = layout.size;
    const edges = visible.length - entities;
    $("#entity-count").textContent = entities + (entities === 1 ? " entity" : " entities");
    $("#edge-count").textContent = edges + (edges === 1 ? " edge" : " edges");
    const target =
      initial && locate ? sourceIndex.revisions.get(revisionKey(locate.id))?.subject.key : key;
    const item = target && cy.$id(target);
    if (initial || selection || layout !== prior.layout)
      selectNode(
        item?.length && !item.hasClass("future") ? item : null,
        false,
        initial ? locate?.id : undefined,
      );
    if (initial || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const after = graph.not(".future");
    const changed = cy.collection(changes.map(({ item }) => cy.$id(item.key)[0]));
    tweenGraph({ prior: prior.layout, layout, before, after, camera, inactive, changed, duration });
  }

  function seek(next) {
    setPlaying(false);
    project(next, 380);
  }
  function tick() {
    if (index + direction < 0 || index + direction > last) {
      setPlaying(false);
      return;
    }
    const delay = 1200 / Number($("#speed").value);
    project(index + direction, delay * 0.68);
    timer = setTimeout(tick, delay);
  }
  moment.oninput = () => seek(moment.valueAsNumber);
  $("#start").onclick = () => seek(0);
  $("#back").onclick = () => seek(index - 1);
  $("#forward").onclick = () => seek(index + 1);
  $("#latest").onclick = () => seek(last);
  $("#reverse").onclick = () => {
    direction *= -1;
    $("#reverse").setAttribute("aria-pressed", direction < 0);
    $("#playback").classList.toggle("reverse", direction < 0);
    if (!timer) setPlaying(false);
  };
  $("#play").onclick = () => {
    if (timer) {
      setPlaying(false);
      return;
    }
    if (selection) overview();
    setPlaying(true);
    if (index + direction < 0 || index + direction > last) {
      project(direction === 1 ? 0 : last, 400);
      timer = setTimeout(tick, 1200 / Number($("#speed").value));
    } else tick();
  };
  project(last, 0, true);
}

// Interpolate the camera together with the node positions. An arriving or
// departing leaf travels to or from its neighbor instead of the canvas origin.
function tweenGraph({ prior, layout, before, after, camera, inactive, changed, duration }) {
  const entering = after.difference(before);
  const leaving = before.difference(after);
  const moving = selection || prior === layout ? cy.collection() : before.union(after).nodes();
  const toggled = inactive
    .symmetricDifference(after.filter(".inactive"))
    .intersection(before)
    .intersection(after);
  const end = { pan: { ...cy.pan() }, zoom: cy.zoom() };
  function position(node, frame, other) {
    if (frame.has(node.id())) return frame.get(node.id()).position;
    const neighbor = node
      .neighborhood()
      .nodes()
      .filter((n) => frame.has(n.id()))
      .first();
    return (frame.get(neighbor.id()) ?? other.get(node.id())).position;
  }
  const paths = moving.map((node) => ({
    node,
    start: position(node, prior, layout),
    end: position(node, layout, prior),
  }));
  const start = performance.now();
  let frame;
  function draw(now) {
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    const p = t * t * (3 - 2 * t);
    const mix = (a, b) => a + (b - a) * p;
    const point = (a, b) => ({ x: mix(a.x, b.x), y: mix(a.y, b.y) });
    cy.batch(() => {
      for (const path of paths)
        path.node.position(t === 1 ? path.end : point(path.start, path.end));
      for (const [items, fraction] of [
        [entering, p],
        [leaving, 1 - p],
      ]) {
        items.style("opacity", fraction);
        items.nodes().forEach((n) => {
          const size = (n.hasClass("leaf") ? 40 : 56) * (0.35 + 0.65 * fraction);
          n.style({ width: size, height: size });
        });
        items.edges().forEach((edge) => {
          const a = edge.source(),
            b = edge.target();
          const length = Math.hypot(
            a.position("x") - b.position("x"),
            a.position("y") - b.position("y"),
          );
          const available = Math.max(0, length - (a.width() + b.width()) / 2 - 18);
          edge.style({
            "target-distance-from-node": available * (1 - fraction),
            "text-opacity": fraction,
          });
        });
      }
      for (const edge of toggled.edges()) {
        edge.style("opacity", 1 - 0.65 * Math.sin(t * Math.PI));
      }
      for (const node of toggled.nodes()) {
        const f = node.hasClass("inactive") ? p : 1 - p;
        node.style(
          "background-color",
          "rgb(" + [88 + 59 * f, 68 + 84 * f, 200 - 37 * f].map(Math.round).join(",") + ")",
        );
      }
      changed.style("underlay-opacity", 0.42 * Math.sin(t * Math.PI));
      if (moving.length)
        cy.viewport(
          t === 1 ? end : { pan: point(camera.pan, end.pan), zoom: mix(camera.zoom, end.zoom) },
        );
    });
    if (t < 1) frame = requestAnimationFrame(draw);
    else {
      entering
        .union(leaving)
        .removeStyle("width height opacity text-opacity target-distance-from-node");
      toggled.edges().removeStyle("opacity");
      toggled.nodes().removeStyle("background-color");
      leaving.addClass("future").removeStyle("events");
      changed.removeStyle("underlay-opacity").removeClass("changed");
      finishTween = undefined;
    }
  }
  leaving.removeClass("future").style("events", "no");
  changed.addClass("changed");
  finishTween = () => {
    cancelAnimationFrame(frame);
    draw(start + duration + 1);
  };
  draw(start);
}
