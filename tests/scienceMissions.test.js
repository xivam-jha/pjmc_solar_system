import test from "node:test";
import assert from "node:assert/strict";
import { position, travelDays, closestApproach } from "../src/science/orbit.js";
import { StudentProgress } from "../src/explorer/StudentProgress.js";
import { flightLab } from "../src/science/FlightLab.js";
import { roverLab } from "../src/science/MarsCampaign.js";

test("Mars transfer departs Earth and reaches the orbit of Mars after half an ellipse", () => {
  assert.ok(Math.abs(travelDays - 259) < 1);
  const start = position(10200, 0);
  assert.ok(
    Math.hypot(start.earth[0] - start.ship[0], start.earth[1] - start.ship[1]) <
      1e-10,
  );
  assert.ok(
    Math.abs(Math.hypot(...position(10200, travelDays).ship) - 1.524) < 1e-10,
  );
  const ideal = Array.from({ length: 780 }, (_, i) => 10000 + i).reduce(
    (a, b) =>
      Math.abs(position(a, 0).angle - 44) < Math.abs(position(b, 0).angle - 44)
        ? a
        : b,
  );
  assert.ok(closestApproach(ideal) < 2);
  assert.ok(closestApproach(ideal + 160) > 10);
});

test("science records reload separately from existing awards", () => {
  const memory = new Map();
  globalThis.localStorage = {
    getItem: (k) => memory.get(k),
    setItem: (k, v) => memory.set(k, v),
  };
  try {
    const p = new StudentProgress();
    p.award("mission_01");
    p.completeScience("docking");
    p.completeScience("docking");
    assert.equal(p.completeScience("unrecognized"), false);
    const restored = new StudentProgress();
    assert.deepEqual(restored.data.science, { docking: true });
    assert.equal(restored.stars, 3);
    assert.deepEqual(restored.data.pending, {});
  } finally {
    delete globalThis.localStorage;
  }
});

function testUI() {
  const buttons = new Map();
  const result = {};
  const ui = {
    panel: { append() {} },
    t: (a) => a,
    guide() {},
    shortcut() {},
    note: (m) => (result.note = m),
    finish: (m) => (result.success = m),
    fail: (m) => (result.failure = m),
    button: (name, fn) => {
      const b = { onclick: fn };
      buttons.set(name, b);
      return b;
    },
  };
  return { ui, buttons, result };
}
function withElements(fn) {
  globalThis.document = {
    createElement: () => ({
      append() {},
      replaceChildren() {},
      getContext: () => null,
    }),
  };
  globalThis.Option = class {};
  try {
    fn();
  } finally {
    delete globalThis.document;
    delete globalThis.Option;
  }
}
test("rover executes a queued route, reports a blocked step, then accepts a corrected route", () =>
  withElements(() => {
    const { ui, buttons, result } = testUI(),
      lab = roverLab(ui);
    const click = (name) => buttons.get(name).onclick();
    ["Forward", "Forward", "Forward", "Forward"].forEach(click);
    click("Send");
    for (let i = 0; i < 10; i++) lab.update(1);
    assert.match(result.note, /#4/);
    // Run a fresh queue via Retry from the same start square.
    const retry = roverLab(ui);
    [
      "Forward",
      "Forward",
      "Forward",
      "Right",
      "Forward",
      "Forward",
      "Forward",
      "Forward",
      "Right",
      "Forward",
      "Scan",
    ].forEach(click);
    click("Send");
    for (let i = 0; i < 20; i++) retry.update(1);
    assert.equal(result.success, "Sample scanned");
  }));
test("docking needs alignment and landing requires a selected pad and a safe vertical speed", () =>
  withElements(() => {
    const game = {
      progress: { data: { color: "#e8ecf1" } },
      planetRegistry: new Map(),
    };
    const { ui, result, buttons } = testUI();
    const docking = flightLab("docking", ui, game);
    buttons.get("Dock").onclick();
    assert.equal(result.success, undefined);
    docking.dispose();
    const landing = flightLab("landing", ui, game);
    for (let i = 0; i < 1800; i++) landing.update(1 / 60);
    assert.equal(result.success, undefined);
    assert.equal(result.failure, undefined);
    buttons.get("A · 4° · 12% rocks").onclick();
    landing.key("KeyS", true);
    for (let i = 0; i < 3000 && !result.success; i++) landing.update(1 / 60);
    assert.equal(result.success, "Soft touchdown");
    landing.dispose();
  }));

test("precision flight can dock and capture a rotating target using the displayed errors", () =>
  withElements(() => {
    for (const id of ["docking", "debris"]) {
      const { ui, result, buttons } = testUI();
      let hud = "";
      ui.ctx = { drawImage() {} };
      ui.readout = (value) => {
        hud = value;
      };
      const game = {
        progress: { data: { color: "#eeeeee" } },
        renderer: { render() {}, domElement: {} },
        planetRegistry: new Map(),
      };
      const lab = flightLab(id, ui, game);
      for (let i = 0; i < 2200 && !result.success && !result.failure; i++) {
        lab.draw(400, 240);
        const fields = hud.match(
          /(-?[\d.]+) m · ([\d.]+) m\/s · Δx (-?[\d.]+) · Δy (-?[\d.]+) · Δθ (-?[\d.]+)°(?: · Δω (-?[\d.]+)°\/s)?/,
        );
        assert.ok(fields, hud);
        const [, range, , x, y, roll, rate = 0] = fields.map(Number);
        const adjust = id === "docking" ? -roll : -0.85 * roll - rate;
        for (const [key, down] of Object.entries({
          KeyW: range > 0.9,
          KeyA: x > 0.22,
          KeyD: x < -0.22,
          KeyF: y > 0.2,
          KeyR: y < -0.2,
          KeyQ: adjust < -2.2,
          KeyE: adjust > 2.2,
        }))
          lab.key(key, down);
        lab.update(1 / 30);
        buttons.get(id === "docking" ? "Dock" : "Capture").onclick();
      }
      assert.ok(result.success, id + " " + hud);
      lab.dispose();
    }
  }));

test("Europa requires both instruments at all three flybys and a follow-up based on depth", () =>
  withElements(() => {
    const { ui, result, buttons } = testUI();
    let hud = "";
    ui.ctx = { drawImage() {}, fillRect() {}, fillText() {} };
    ui.readout = (value) => {
      hud = value;
    };
    const game = {
      progress: { data: { color: "#eeeeee" } },
      renderer: { render() {}, domElement: {} },
      planetRegistry: new Map(),
    };
    const lab = flightLab("europa", ui, game);
    buttons.get("Scan").onclick();
    assert.match(result.note, /Move into/);
    for (let region = 0; region < 3; region++) {
      lab.key(region === 2 ? "KeyD" : "KeyA", true);
      for (let i = 0; i < 10; i++) lab.update(1 / 30);
      lab.clear();
      lab.key("KeyW", true);
      for (let i = 0; i < 900; i++) {
        lab.update(1 / 30);
        lab.draw(400, 240);
        if (Number(hud.split(" · ")[2].split(" ")[0]) <= 3) break;
      }
      lab.clear();
      buttons.get("Camera").onclick();
      buttons.get("Scan").onclick();
      buttons.get("Radar").onclick();
      buttons.get("Scan").onclick();
      lab.draw(400, 240);
      assert.ok(hud.includes(region + 1 + "/3"), hud);
    }
    buttons.get("A").onclick();
    assert.equal(result.success, undefined);
    buttons.get("B").onclick();
    assert.equal(result.success, "Survey complete");
    lab.dispose();
  }));
