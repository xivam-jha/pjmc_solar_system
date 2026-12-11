import * as THREE from "three";
import { Rocket } from "../explorer/Rocket.js";

const clamp = THREE.MathUtils.clamp;
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function flightLab(id, ui, game) {
  const { t } = ui;
  const land = id === "landing",
    survey = id === "europa",
    debris = id === "debris",
    precision = !land && !survey;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x081322);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.06, 420);
  const resources = new Set();
  function mesh(geometry, color, x, y, z, options = {}) {
    const material = new THREE.MeshStandardMaterial({ color, ...options });
    resources.add(geometry);
    resources.add(material);
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x, y, z);
    scene.add(obj);
    return obj;
  }
  const hemi = new THREE.HemisphereLight(0xf3faff, 0x60748b, 2);
  const sun = new THREE.DirectionalLight(0xffedca, 3);
  sun.position.set(-8, 14, 7);
  scene.add(hemi, sun);
  const vehicle = new Rocket();
  vehicle.setPaint(game.progress.data.color);
  if (game.progress.skin) vehicle.setLivery(game.progress.skin);
  const ship = vehicle.root;
  ship.scale.setScalar(1.35);
  scene.add(ship);
  const target = new THREE.Group();
  scene.add(target);
  const targetAt = (obj) => {
    target.add(obj);
    return obj;
  };
  let x = land ? -4 : 2.6,
    y = land ? 30 : survey ? 9 : 1.8,
    distance = precision ? 40 : survey ? 26 : 0;
  let vx = 0,
    vy = 0,
    closing = 0,
    angle = 0.38,
    spin = 0,
    elapsed = 0,
    selectedSite = -1,
    phase = 0,
    instrument = 0,
    regions = 0;
  const siteX = [-5, 0, 6];
  const sites = [
    [4, 12],
    [1, 9],
    [8, 4],
  ];
  let pads = [],
    windowMesh,
    ready = false;
  const stateButtons = [];
  const lightBlue = 0x7bcdda,
    gold = 0xe4b962;
  if (precision) {
    targetAt(
      mesh(new THREE.CylinderGeometry(1.4, 1.4, 2, 16), 0x8999a9, 0, 0, 0),
    ).rotation.x = Math.PI / 2;
    for (const side of [-1, 1])
      targetAt(
        mesh(
          new THREE.BoxGeometry(2.9, 0.12, 1.3),
          0x376496,
          side * 2.65,
          0,
          0,
        ),
      );
    targetAt(mesh(new THREE.TorusGeometry(0.74, 0.1, 8, 32), gold, 0, 0, 1.06));
    targetAt(
      mesh(new THREE.BoxGeometry(0.16, 0.46, 0.1), 0xffe6a1, 0, 0.8, 1.1),
    );
    if (debris)
      targetAt(
        mesh(new THREE.BoxGeometry(1, 0.24, 0.35), gold, 1.15, 0.5, 0.65),
      );
  } else {
    const base = game.planetRegistry.get(land ? "mars" : "europa")?.surfaceMesh
      ?.material?.map;
    const terrain = mesh(
      new THREE.PlaneGeometry(140, 140),
      land ? 0xba795e : 0xb8c4c3,
      0,
      -0.05,
      0,
      { map: base || null },
    );
    terrain.rotation.x = -Math.PI / 2;
    if (land) {
      pads = siteX.map((sx, i) => {
        const pad = mesh(
          new THREE.RingGeometry(1.25, 1.45, 36),
          i === 0 ? gold : lightBlue,
          sx,
          0.06,
          0,
          { side: THREE.DoubleSide },
        );
        pad.rotation.x = -Math.PI / 2;
        return pad;
      });
      for (let i = 0; i < 24; i++) {
        const rx = Math.cos(i * 23.78) * 12,
          rz = Math.sin(i * 18.33) * 11;
        if (siteX.some((s) => Math.hypot(rx - s, rz) < 2)) continue;
        mesh(
          new THREE.DodecahedronGeometry(0.35 + (i % 4) * 0.17),
          0x834d39,
          rx,
          0.28,
          rz,
        );
      }
    } else {
      windowMesh = mesh(
        new THREE.TorusGeometry(1.8, 0.08, 8, 44),
        lightBlue,
        0,
        9,
        0,
      );
      for (let i = 0; i < 14; i++)
        mesh(
          new THREE.BoxGeometry(0.15, 0.12, 14),
          0x657b80,
          Math.sin(i * 3) * 13,
          0.05,
          (i - 7) * 4,
        ).rotation.y = i * 0.62;
    }
  }
  const held = new Set(),
    bindings = new Map();
  function hold(key, label, code) {
    const button = ui.button(label, () => {});
    button.title = code;
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId);
      held.add(key);
    };
    button.onlostpointercapture = () => held.delete(key);
    button.onkeydown = (e) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        held.add(key);
      }
    };
    button.onkeyup = () => held.delete(key);
    bindings.set(code, key);
    return button;
  }
  const stick = document.createElement("div");
  stick.className = "science-stick";
  stick.ariaLabel = t("Steering", "दिशा नियंत्रण", "दिशा नियन्त्रण");
  stick.textContent = land ? "↔" : "✥";
  ui.panel.append(stick);
  const stickKeys = new Set();
  function steer(e) {
    if (!stick.hasPointerCapture(e.pointerId)) return;
    const box = stick.getBoundingClientRect();
    const dx = (e.clientX - box.left) / box.width - 0.5,
      dy = (e.clientY - box.top) / box.height - 0.5;
    stickKeys.clear();
    if (Math.abs(dx) > 0.12) stickKeys.add(dx > 0 ? "right" : "left");
    if (!land && Math.abs(dy) > 0.12) stickKeys.add(dy > 0 ? "down" : "up");
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId);
    steer(e);
  };
  stick.onpointermove = steer;
  stick.onlostpointercapture = () => stickKeys.clear();
  function pickLandingSite(event) {
    if (selectedSite >= 0 || ui.panel.inert) return;
    const rect = ui.canvas.getBoundingClientRect();
    let nearest = -1,
      nearestDistance = 30;
    pads.forEach((pad, i) => {
      const p = pad.position.clone().project(camera);
      const px = rect.left + ((1 + p.x) * rect.width) / 2;
      const py = rect.top + ((1 - p.y) * rect.height) / 2;
      const delta = Math.hypot(px - event.clientX, py - event.clientY);
      if (delta < nearestDistance) {
        nearestDistance = delta;
        nearest = i;
      }
    });
    if (nearest >= 0) stateButtons[nearest].click();
  }
  if (land) {
    ui.canvas?.addEventListener("click", pickLandingSite);
    ui.guide(
      t(
        "Select a landing site. Match its pad and slow the descent below 1.5 m/s.",
        "स्थल चुनें। उसी घेरे पर 1.5 मी/से से धीमे उतरें।",
        "स्थल चुनू। ओहि घेरामे 1.5 मी/से सँ धीरे उतरू।",
      ),
    );
    sites.forEach(([slope, rocks], i) => {
      const b = ui.button(
        String.fromCharCode(65 + i) +
          " · " +
          slope +
          "° · " +
          rocks +
          "% " +
          t("rocks", "चट्टान", "पाथर"),
        () => {
          if (selectedSite !== -1) return;
          selectedSite = i;
          pads.forEach((pad, j) => (pad.visible = j === i));
          stateButtons.forEach((btn) => (btn.disabled = true));
        },
      );
      stateButtons.push(b);
    });
  } else if (survey)
    ui.guide(
      t(
        "Fly through three survey windows. Photograph and sound each region, then choose a follow-up site.",
        "तीन क्षेत्रों से गुज़रें। हर क्षेत्र में कैमरा और रडार चलाएँ, फिर अगला अध्ययन स्थल चुनें।",
        "तीन क्षेत्र सँ गुजरू। सभ क्षेत्रमे कैमरा आ रडार चलाउ, फेर अध्ययन स्थल चुनू।",
      ),
    );
  else
    ui.guide(
      debris
        ? t(
            "Match the target’s spin and approach slowly. Capture when the port markers align.",
            "लक्ष्य की घूर्णन गति मिलाएँ। पास पहुँचकर निशान मिलें तो पकड़ें।",
            "लक्ष्यक घूर्णन गति मिलाउ। लग पहुँचि निशान मिलला पर पकड़ू।",
          )
        : t(
            "Close the range, align both ports, then dock below 0.5 m/s.",
            "दूरी घटाएँ, पोर्ट मिलाएँ और 0.5 मी/से से धीमे जुड़ें।",
            "दूरी घटाउ, पोर्ट मिलाउ आ 0.5 मी/से सँ धीरे जोड़ू।",
          ),
    );
  hold("left", "← A", "KeyA");
  hold("right", "D →", "KeyD");
  if (!land) {
    hold("up", "↑ R", "KeyR");
    hold("down", "↓ F", "KeyF");
  }
  hold(
    "go",
    land
      ? t("Descent thrust · W", "उठान · W", "उठान · W")
      : t("Speed + · W", "गति + · W", "गति + · W"),
    "KeyW",
  );
  hold("hold", t("Brake · S", "ब्रेक · S", "ब्रेक · S"), "KeyS");
  if (precision) {
    hold("ccw", "↶ Q", "KeyQ");
    hold("cw", "↷ E", "KeyE");
    const action = ui.button(
      debris ? t("Capture", "पकड़ें", "पकड़ू") : t("Dock", "जोड़ें", "जोड़ू"),
      () => {
        if (ready)
          ui.finish(
            debris
              ? t("Object secured", "मलबा सुरक्षित", "मलबा सुरक्षित")
              : t("Ports connected", "पोर्ट जुड़ गए", "पोर्ट जुड़ि गेल"),
          );
        else
          ui.note(
            t(
              "Align within 1 m, slow below 0.5 m/s and match roll within 8°.",
              "1 मी के अंदर आएँ, गति 0.5 मी/से से कम और कोण का अंतर 8° से कम करें।",
              "1 मी भीतर आउ, गति 0.5 मी/से सँ कम आ कोणान्तर 8° सँ कम करू।",
            ),
          );
      },
    );
    ui.shortcut("Enter", action);
  }
  let cameraMask = 0,
    radarMask = 0;
  if (survey) {
    const cameraButton = ui.button(
      t("Camera", "कैमरा", "कैमरा"),
      () => (instrument = 0),
    );
    const radarButton = ui.button(
      t("Radar", "रडार", "रडार"),
      () => (instrument = 1),
    );
    const scan = ui.button(t("Scan", "स्कैन", "स्कैन"), () => {
      if (
        phase > 2 ||
        Math.abs(distance) > 4 ||
        Math.abs(x) > 2 ||
        Math.abs(y - 9) > 2
      ) {
        ui.note(
          t(
            "Move into the scan window",
            "स्कैन घेरे में आएँ",
            "स्कैन घेरामे आउ",
          ),
        );
        return;
      }
      if (instrument === 0) cameraMask |= 1 << phase;
      else radarMask |= 1 << phase;
      if (cameraMask & radarMask & (1 << phase)) {
        phase++;
        regions++;
        distance = 22;
        x = phase % 2 ? 2 : -2;
        closing = 0;
        if (phase === 3) {
          windowMesh.visible = false;
          ui.note(
            t(
              "Radar ice estimates A 9 km · B 3 km · C 7 km. Select the thinnest region.",
              "रडार अनुमान A 9 किमी · B 3 किमी · C 7 किमी। सबसे पतली बर्फ चुनें।",
              "रडार अनुमान A 9 किमी · B 3 किमी · C 7 किमी। सभसँ पातर बर्फ चुनू।",
            ),
          );
          ["A", "B", "C"].forEach((name, i) =>
            ui.button(name, () =>
              i === 1
                ? ui.finish(
                    t("Survey complete", "सर्वेक्षण पूरा", "सर्वेक्षण पूरा"),
                  )
                : ui.note(
                    t(
                      "Compare the three depths",
                      "तीनों गहराइयाँ देखें",
                      "तीनू गहराइ देखू",
                    ),
                  ),
            ),
          );
        }
      }
    });
    ui.shortcut("Digit1", cameraButton);
    ui.shortcut("Digit2", radarButton);
    ui.shortcut("Enter", scan);
  }
  function update(dt) {
    if ((land && selectedSite < 0) || (survey && phase === 3)) return;
    elapsed += dt;
    const ratio = Math.min(1, Math.hypot(closing, vy, vx) / 6);
    vehicle.update(dt, held.has("go") ? 1 : 0, 0, false, ratio);
    const axis = (plus, minus) =>
      Number(held.has(plus) || stickKeys.has(plus)) -
      Number(held.has(minus) || stickKeys.has(minus));
    const brake = held.has("hold");
    vx = THREE.MathUtils.damp(
      vx,
      brake ? 0 : axis("right", "left") * 2.3,
      3,
      dt,
    );
    if (land) {
      vy += dt * (-1.1 + (held.has("go") ? 2.6 : 0));
      vy = clamp(vy, -5, 2);
      if (brake) vy = THREE.MathUtils.damp(vy, -0.75, 2, dt);
      x = clamp(x + vx * dt, -12, 12);
      y = clamp(y + vy * dt, 0, 34);
      if (y === 0) {
        if (
          Math.abs(x - siteX[selectedSite]) < 1.2 &&
          Math.abs(vy) <= 1.5 &&
          Math.abs(vx) < 0.8
        )
          ui.finish(
            t("Soft touchdown", "सुरक्षित लैंडिंग", "सुरक्षित लैंडिंग"),
          );
        else
          ui.fail(
            t(
              "Touchdown outside landing limits",
              "लैंडिंग सीमा के बाहर",
              "लैंडिंग सीमासँ बाहर",
            ),
          );
      }
    } else {
      const fine = distance < 8;
      const targetSpeed = held.has("go") ? (fine ? 0.72 : 6) : 0;
      closing = THREE.MathUtils.damp(
        closing,
        brake ? 0 : targetSpeed,
        brake ? 6 : 1.8,
        dt,
      );
      const turn = axis("cw", "ccw");
      spin = debris ? clamp(spin + turn * 0.62 * dt, -0.8, 0.8) : turn * 0.65;
      angle = wrap(angle + spin * dt);
      if (debris) target.rotation.z = elapsed * 0.18;
      vy = THREE.MathUtils.damp(vy, brake ? 0 : axis("up", "down") * 2, 3, dt);
      x = clamp(x + vx * dt, -8, 8);
      y = clamp(y + vy * dt, survey ? 4 : -6, survey ? 14 : 6);
      distance -= closing * dt;
      if (distance < -0.35 && precision) {
        ui.fail(
          t("Port overshoot", "पोर्ट से आगे निकल गए", "पोर्टसँ आगाँ चल गेलहुँ"),
        );
        return;
      }
      if (survey && distance < -5) {
        distance = 22;
        closing = 0;
        ui.note(t("Repeat flyby", "फिर पास से गुज़रें", "फेर लग सँ गुजरू"));
      }
      ready =
        distance <= 1 &&
        Math.hypot(x, y) < 0.65 &&
        Math.hypot(vx, vy, closing) < 0.5 &&
        Math.abs(wrap(angle - target.rotation.z)) < 0.14 &&
        (!debris || Math.abs(spin - 0.18) < 0.11);
    }
  }
  function draw(w, h) {
    ship.position.set(
      x,
      y + (land ? 1 : 0),
      precision ? distance + 2.7 : distance,
    );
    ship.rotation.set(0, Math.PI, land ? -vx * 0.08 : angle, "ZXY");
    camera.position
      .copy(ship.position)
      .add(new THREE.Vector3(land ? 6 : 1.5, land ? 6 : 2.6, land ? 10 : 6.4));
    camera.lookAt(
      ship.position.x * 0.7,
      ship.position.y - (land ? 1.6 : 0),
      ship.position.z - 2,
    );
    if (land && selectedSite < 0) {
      camera.position.set(0, 19, 6);
      camera.lookAt(0, 0, 0);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Reuse the application's WebGL context and draw buffer.
    game.renderer.render(scene, camera);
    ui.ctx.drawImage(game.renderer.domElement, 0, 0, w, h);
    const g = ui.ctx;
    if (land) {
      g.font = "bold 14px system-ui";
      pads.forEach((pad, i) => {
        if (!pad.visible) return;
        const pos = pad.position.clone().project(camera);
        if (pos.z < -1 || pos.z > 1) return;
        g.fillStyle = "#fff";
        g.fillText(
          String.fromCharCode(65 + i),
          ((pos.x + 1) * w) / 2,
          ((1 - pos.y) * h) / 2,
        );
      });
    }
    if (survey) {
      const cell = Math.min(56, w / 7);
      g.font = "13px system-ui";
      for (let i = 0; i < 3; i++) {
        const x = 8 + i * (cell + 3);
        g.fillStyle = cameraMask & radarMask & (1 << i) ? "#237774" : "#26384c";
        g.fillRect(x, 8, cell, 27);
        g.fillStyle = "#fff";
        g.fillText(
          "ABC"[i] + (radarMask & (1 << i) ? " " + [9, 3, 7][i] + "km" : ""),
          x + 4,
          26,
        );
      }
    }
    const speed = Math.hypot(vx, vy, closing).toFixed(1);
    const bearing = Math.round(
      (wrap(angle - target.rotation.z) * 180) / Math.PI,
    );
    ui.readout(
      land
        ? t("Altitude", "ऊँचाई", "ऊँचाइ") +
            " " +
            y.toFixed(1) +
            " m · ↓ " +
            (-vy).toFixed(1) +
            " m/s · ↔ " +
            vx.toFixed(1) +
            " m/s · Δx " +
            (siteX[Math.max(0, selectedSite)] - x).toFixed(1) +
            " m"
        : survey
          ? "ABC"[Math.min(phase, 2)] +
            " · " +
            regions +
            "/3 · " +
            distance.toFixed(1) +
            " m · " +
            (instrument
              ? t("Radar", "रडार", "रडार")
              : t("Camera", "कैमरा", "कैमरा")) +
            " · 📷 " +
            ((cameraMask >> phase) & 1) +
            " / ◉ " +
            ((radarMask >> phase) & 1)
          : distance.toFixed(1) +
            " m · " +
            speed +
            " m/s · Δx " +
            x.toFixed(1) +
            " · Δy " +
            y.toFixed(1) +
            " · Δθ " +
            bearing +
            "°" +
            (debris
              ? " · Δω " + (((spin - 0.18) * 180) / Math.PI).toFixed(1) + "°/s"
              : "") +
            (ready ? " ✓" : ""),
    );
  }
  return {
    draw,
    update,
    key(code, down) {
      const key = bindings.get(code);
      if (!key) return false;
      if (down) held.add(key);
      else held.delete(key);
      return true;
    },
    clear() {
      held.clear();
      stickKeys.clear();
    },
    dispose() {
      if (land) ui.canvas?.removeEventListener("click", pickLandingSite);
      vehicle.dispose();
      resources.forEach((r) => r.dispose());
    },
  };
}
