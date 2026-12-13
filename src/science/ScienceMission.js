import { labHeader } from '../config/brand.js';
import { certificateButton } from '../explorer/SpacePassport.js';
import { missions, scienceSources } from "./catalog.js";
import { word, language } from "./language.js";
import { launchLab, roverLab } from "./MarsCampaign.js";
import { flightLab } from "./FlightLab.js";

export function startScienceMission(game, initialId, afterClose) {
  const lang = language(),
    t = (...s) => word(lang, ...s);
  const dialog = document.createElement("dialog");
  dialog.className = "science-lab";
  dialog.innerHTML =
    '<header><h2></h2><button class="science-back" type="button">×</button></header><p class="science-guide"></p><canvas></canvas><output class="science-readout"></output><div class="science-actions"></div><p role="status"></p><footer></footer>';
  dialog.querySelector('header').insertAdjacentHTML('afterbegin', labHeader());
  document.body.append(dialog);
  const canvas = dialog.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const actions = dialog.querySelector(".science-actions"),
    status = dialog.querySelector("[role=status]");
  const footer = dialog.querySelector("footer"),
    readout = dialog.querySelector("output");
  const events = new AbortController(),
    options = { signal: events.signal };
  const history = {};
  let id,
    lab,
    paused = false,
    ended = false,
    closing = false,
    frame = 0,
    lastTime = 0;
  const shortcuts = new Map();
  function addButton(parent, text, fn) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.onclick = fn;
    parent.append(b);
    return b;
  }
  function draw() {
    if (!lab) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#0a1525";
    ctx.fillRect(0, 0, w, h);
    lab.draw(w, h);
  }
  function tick(time) {
    if (closing) return;
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.08) : 0;
    lastTime = time;
    if (!paused && !ended) {
      lab?.update(dt);
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function close() {
    if (closing) return;
    closing = true;
    cancelAnimationFrame(frame);
    events.abort();
    lab?.dispose?.();
    dialog.close();
    dialog.remove();
    afterClose();
  }
  function setPause(value) {
    if (ended) return;
    paused = value;
    lab?.clear?.();
    actions.inert = paused;
    lastTime = 0;
    const pause = footer.querySelector("[data-pause]");
    if (pause)
      pause.textContent = paused
        ? t("Resume", "जारी रखें", "जारी राखू")
        : t("Pause", "विराम", "विराम");
  }
  function setEnd(message, success) {
    ended = true;
    actions.inert = true;
    lab?.clear?.();
    status.textContent = message;
    if (success) {
      const saved = game.progress.completeScience(id);
      footer.append(certificateButton(game.progress, id));
      if (!saved)
        status.textContent +=
          " · " +
          t(
            "Device storage unavailable",
            "डिवाइस पर सेव नहीं हुआ",
            "डिवाइस पर सेव नहि भेल",
          );
      const next = { launch: "landing", landing: "rover" }[id];
      if (next)
        addButton(
          footer,
          t("Next", "आगे", "आगाँ") + " · " + t(...missions[next]),
          () => start(next),
        );
    }
  }
  function start(next) {
    lab?.dispose?.();
    lab = null;
    id = next;
    shortcuts.clear();
    dialog.querySelector("h2").textContent = t(...missions[id]);
    actions.replaceChildren();
    actions.inert = false;
    footer.replaceChildren();
    status.textContent = "";
    readout.textContent = "";
    paused = false;
    ended = false;
    lastTime = 0;
    const ui = {
      lang,
      t,
      ctx,
      canvas,
      panel: actions,
      draw,
      button: (text, fn) => addButton(actions, text, fn),
      shortcut: (key, button) => shortcuts.set(key, button),
      guide: (text) => {
        dialog.querySelector(".science-guide").textContent = text;
      },
      note: (text) => {
        status.textContent = text;
      },
      readout: (text) => {
        if (readout.textContent !== text) readout.textContent = text;
      },
      finish: (message) => setEnd(message, true),
      fail: (message) => setEnd(message, false),
      advanced: () => {
        const label = document.createElement("label"),
          box = document.createElement("input");
        box.type = "checkbox";
        label.append(
          box,
          " " + t("Orbital data", "कक्षा के आँकड़े", "कक्षाक आँकड़ा"),
        );
        actions.append(label);
        return box;
      },
    };
    lab =
      id === "launch"
        ? launchLab(ui, history)
        : id === "rover"
          ? roverLab(ui)
          : flightLab(id, ui, game);
    const pause = addButton(footer, t("Pause", "विराम", "विराम"), () =>
      setPause(!paused),
    );
    pause.dataset.pause = "";
    addButton(footer, t("Retry", "फिर प्रयास करें", "फेर प्रयास करू"), () =>
      start(id),
    );
    const source = document.createElement("a");
    source.textContent =
      id === "debris" ? "ESA" : id === "docking" ? "ISRO" : "NASA";
    source.href = scienceSources[id];
    source.target = "_blank";
    source.rel = "noopener";
    footer.append(source);
    if (id === "launch") {
      const mom = document.createElement("a");
      mom.href = "https://www.isro.gov.in/ISRO_EN/FAQ_MarsOrbiterMission.html";
      mom.target = "_blank";
      mom.rel = "noopener";
      mom.textContent = t("Mangalyaan", "मंगलयान", "मंगलयान");
      footer.append(mom);
    }
    draw();
  }
  const back = dialog.querySelector(".science-back");
  back.ariaLabel = t("Back to missions", "मिशन सूची", "मिशन सूची");
  back.onclick = close;
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  for (const type of ["keydown", "keyup"])
    dialog.addEventListener(
      type,
      (e) => {
        if (e.code === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (type === "keydown") close();
          return;
        }
        if (paused || ended || e.target.matches("select,input")) return;
        if (e.code === "Enter" && e.target.matches("button")) return;
        if (lab.key?.(e.code, type === "keydown")) {
          e.stopPropagation();
          e.preventDefault();
        } else if (type === "keydown" && !e.repeat && shortcuts.has(e.code)) {
          e.preventDefault();
          shortcuts.get(e.code).click();
        }
      },
      options,
    );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) setPause(true);
    },
    options,
  );
  window.addEventListener("blur", () => setPause(true), options);
  dialog.showModal();
  start(initialId);
  frame = requestAnimationFrame(tick);
  return { close, pause: () => setPause(true) };
}
