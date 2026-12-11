import { position, closestApproach, travelDays, epoch } from "./orbit.js";

export function launchLab(ui, history) {
  const { t, panel, ctx: g } = ui;
  const today = Math.floor((Date.now() - epoch) / 86400000);
  let day = today,
    elapsed = 0,
    running = false,
    previous = history.previous;
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = today;
  slider.max = today + 790;
  slider.value = today;
  slider.ariaLabel = t("Launch date", "प्रक्षेपण की तारीख", "प्रक्षेपणक तिथि");
  const date = document.createElement("output");
  const setDay = (n) => {
    day = Math.min(+slider.max, Math.max(today, n));
    slider.value = day;
    date.textContent = new Date(epoch + day * 86400000).toLocaleDateString(
      ui.lang + "-IN",
      { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" },
    );
    elapsed = 0;
    ui.draw();
  };
  panel.append(date, slider);
  const step = (n) => {
    if (!running) setDay(day + n);
  };
  ui.button("−1", () => step(-1));
  ui.button("+1", () => step(1));
  ui.button(t("Launch", "लॉन्च", "लॉन्च"), () => {
    if (!running) {
      previous = history.previous;
      running = true;
      elapsed = 0;
      slider.disabled = true;
    }
  });
  slider.oninput = () => setDay(+slider.value);
  const advanced = ui.advanced();
  ui.guide(
    t(
      "Choose a departure date. Predict where Mars will be when you arrive.",
      "प्रस्थान की तारीख चुनें। अनुमान लगाएँ कि पहुँचने पर मंगल कहाँ होगा।",
      "प्रस्थानक तिथि चुनू। पहुँचबाक समय मंगल कतऽ रहत, अनुमान लगाउ।",
    ),
  );
  function trace(d, max, color) {
    g.beginPath();
    for (let i = 0; i <= 80; i++) {
      const [x, y] = position(d, (max * i) / 80).ship;
      if (i === 0) g.moveTo(x, -y);
      else g.lineTo(x, -y);
    }
    g.strokeStyle = color;
    g.stroke();
  }
  function draw(w, h) {
    const scale = Math.min(w, h) * 0.277;
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(scale, scale);
    g.lineWidth = 1.5 / scale;
    for (const r of [1, 1.524]) {
      g.beginPath();
      g.arc(0, 0, r, 0, 2 * Math.PI);
      g.strokeStyle = "#51657e";
      g.stroke();
    }
    if (previous != null) trace(previous, travelDays, "#8790aa");
    if (advanced.checked) {
      g.setLineDash([3 / scale, 5 / scale]);
      trace(day, travelDays, "#a2b58d");
      g.setLineDash([]);
    }
    trace(day, elapsed, "#76e2dc");
    const frame = position(day, elapsed);
    for (const [p, r, c] of [
      [[0, 0], 0.07, "#f8c368"],
      [frame.earth, 0.045, "#78baff"],
      [frame.mars, 0.05, "#fa946e"],
      [frame.ship, 0.026, "#fff"],
    ]) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(p[0], -p[1], r, 0, 2 * Math.PI);
      g.fill();
    }
    g.restore();
    g.font = "13px system-ui";
    const label = (point, text, color) => {
      g.fillStyle = color;
      g.fillText(
        text,
        w / 2 + point[0] * scale + 6,
        h / 2 - point[1] * scale - 7,
      );
    };
    label(frame.earth, t("Earth", "पृथ्वी", "पृथ्वी"), "#9dc9ff");
    label(frame.mars, t("Mars", "मंगल", "मंगल"), "#f5b897");
    if (previous != null) {
      g.fillStyle = "#abb9c9";
      g.fillText(
        t("Grey · previous flight", "धूसर · पिछली उड़ान", "धूसर · पछिला उड़ान"),
        8,
        h - 8,
      );
    }
    ui.readout(
      t("Flight", "यात्रा", "यात्रा") +
        " " +
        Math.round(elapsed) +
        " d" +
        (advanced.checked || history.previous != null
          ? "   ·   Δθ " +
            position(day, 0).angle.toFixed(1) +
            "°" +
            (advanced.checked
              ? "   ·   a = 1.262 AU   ·   T² = a³   ·   T/2 ≈ 259 d"
              : "")
          : ""),
    );
  }
  setDay(today);
  return {
    draw,
    update(dt) {
      if (!running) return;
      elapsed = Math.min(travelDays, elapsed + dt * 42);
      if (elapsed >= travelDays) {
        running = false;
        slider.disabled = false;
        const miss = closestApproach(day);
        let message =
          t("Closest approach", "न्यूनतम दूरी", "न्यूनतम दूरी") +
          " · " +
          miss.toFixed(2) +
          " M km";
        if (previous != null)
          message +=
            " · " +
            t("Previous", "पिछली उड़ान", "पछिला उड़ान") +
            " " +
            closestApproach(previous).toFixed(2) +
            " M km";
        if (miss < 2) {
          ui.finish(
            message +
              " · " +
              t("Mangalyaan", "मंगलयान", "मंगलयान") +
              " 05.11.2013 → 24.09.2014",
          );
        } else {
          const angle = position(day, 0).angle;
          const earlier = ((angle - 44 + 540) % 360) - 180 < 0;
          ui.note(
            message +
              " · " +
              (earlier
                ? t(
                    "Try an earlier date. Aim for Mars 44° ahead.",
                    "कुछ दिन पहले उड़ें। मंगल को पृथ्वी से करीब 44° आगे रखें।",
                    "किछु दिन पहिने उड़ू। मंगल पृथ्वी सँ लगभग 44° आगाँ रहए।",
                  )
                : t(
                    "Try a later date. Aim for Mars 44° ahead.",
                    "कुछ दिन बाद उड़ें। मंगल को पृथ्वी से करीब 44° आगे रखें।",
                    "किछु दिन बाद उड़ू। मंगल पृथ्वी सँ लगभग 44° आगाँ रहए।",
                  )),
          );
        }
        history.previous = day;
      }
    },
  };
}

export function roverLab(ui) {
  const { t, ctx: g, panel } = ui;
  const names = [
    t("Forward", "आगे", "आगाँ"),
    t("Left", "बाएँ", "बाम"),
    t("Right", "दाएँ", "दहिन"),
    t("Scan", "स्कैन", "स्कैन"),
  ];
  const queue = [],
    blocks = new Set(["2,3", "1,1", "3,2"]);
  let x = 0,
    y = 3,
    heading = 0,
    step = -1,
    wait = 0;
  const list = document.createElement("select");
  list.size = 3;
  list.ariaLabel = t("Command queue", "कमांड सूची", "कमांड सूची");
  const refresh = () => {
    list.replaceChildren(
      ...queue.map((c, i) => new Option(i + 1 + ". " + names[c], i)),
    );
  };
  names.forEach((name, id) =>
    ui.button(name, () => {
      if (step < 0 && queue.length < 32) {
        queue.push(id);
        refresh();
        list.selectedIndex = queue.length - 1;
      }
    }),
  );
  panel.append(list);
  function move(delta) {
    const a = list.selectedIndex,
      b = a + delta;
    if (step >= 0 || a < 0 || b < 0 || b >= queue.length) return;
    [queue[a], queue[b]] = [queue[b], queue[a]];
    refresh();
    list.selectedIndex = b;
  }
  ui.button("↑", () => move(-1));
  ui.button("↓", () => move(1));
  ui.button(t("Remove", "हटाएँ", "हटाउ"), () => {
    if (step < 0 && list.selectedIndex >= 0) {
      queue.splice(list.selectedIndex, 1);
      refresh();
    }
  });
  ui.button(t("Send", "भेजें", "पठाउ"), () => {
    if (step < 0 && queue.length) {
      x = 0;
      y = 3;
      heading = 0;
      step = 0;
      wait = 1.6;
      ui.note(
        t("Signal in transit…", "संकेत रास्ते में है…", "संकेत बाटमे अछि…"),
      );
    }
  });
  ui.guide(
    t(
      "Plan a route from the blue rover to the gold sample. Avoid rocks, then scan.",
      "नीले रोवर को सुनहरे नमूने तक ले जाएँ। चट्टानों से बचें, फिर स्कैन करें।",
      "नीला रोवर केँ सुनहरा नमूना धरि लऽ जाउ। पाथर सँ बचू, फेर स्कैन करू।",
    ),
  );
  return {
    draw(w, h) {
      const k = Math.min(w / 6, h / 4) * 0.9,
        ox = (w - 6 * k) / 2,
        oy = (h - 4 * k) / 2;
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 6; col++) {
          const xx = ox + col * k,
            yy = oy + row * k;
          g.fillStyle = blocks.has(col + "," + row) ? "#ac634a" : "#283749";
          g.fillRect(xx + 2, yy + 2, k - 4, k - 4);
          if (col === 4 && row === 1) {
            g.fillStyle = "#f8ca6d";
            g.beginPath();
            g.arc(xx + k / 2, yy + k / 2, k * 0.15, 0, Math.PI * 2);
            g.fill();
          }
        }
      g.save();
      g.translate(ox + (x + 0.5) * k, oy + (y + 0.5) * k);
      g.rotate((heading * Math.PI) / 2);
      g.fillStyle = "#80dfff";
      g.beginPath();
      g.moveTo(0, -0.31 * k);
      g.lineTo(0.24 * k, 0.23 * k);
      g.lineTo(-0.24 * k, 0.23 * k);
      g.fill();
      g.restore();
    },
    update(dt) {
      if (step < 0) return;
      wait -= dt;
      if (wait > 0) return;
      wait = 0.55;
      const cmd = queue[step];
      list.selectedIndex = step;
      const reject = () => {
        ui.note(
          "#" +
            (step + 1) +
            " · " +
            t("Check this command", "यह कमांड जाँचें", "ई कमांड जाँचू"),
        );
        step = -1;
      };
      if (cmd === 0) {
        const nx = x + [0, 1, 0, -1][heading],
          ny = y + [-1, 0, 1, 0][heading];
        if (nx < 0 || nx > 5 || ny < 0 || ny > 3 || blocks.has(nx + "," + ny)) {
          reject();
          return;
        }
        x = nx;
        y = ny;
      } else if (cmd === 3) {
        if (x === 4 && y === 1) {
          step = -1;
          ui.finish(
            t("Sample scanned", "नमूने का स्कैन पूरा", "नमूनाक स्कैन पूरा"),
          );
        } else reject();
        return;
      } else heading = (heading + (cmd === 1 ? 3 : 1)) % 4;
      if (++step === queue.length) {
        step = -1;
        ui.note(
          t(
            "Edit the route and send again",
            "रास्ता बदलें और फिर भेजें",
            "बाट बदलू आ फेर पठाउ",
          ),
        );
      }
    },
  };
}
