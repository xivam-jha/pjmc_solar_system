import { labHeader } from '../config/brand.js';
import { bodyName, word } from "../science/language.js";

import { CELESTIAL_BODIES } from "../data/celestialBodies.js";

// NASA NSSDC Planetary Fact Sheet, metric. Solar days and equatorial diameters.
const values = {
  mercury: [4879, 4222.6, 57.9],
  venus: [12104, 2802, 108.2],
  earth: [12756, 24, 149.6],
  mars: [6792, 24.7, 228],
  jupiter: [142984, 9.9, 778.5],
  saturn: [120536, 10.7, 1432],
  uranus: [51118, 17.2, 2867],
  neptune: [49528, 16.1, 4515],
};

export function compareButton(id, lang) {
  if (!Object.hasOwn(values, id)) return null;
  const t = (...s) => word(lang, ...s);
  const button = document.createElement("button");
  button.className = "info-action-btn";
  button.textContent = t("Compare planets", "ग्रह तुलना", "ग्रहक तुलना");
  button.onclick = () => {
    const dialog = document.createElement("dialog");
    dialog.className = "planet-comparison";
    dialog.innerHTML =
      '<header><h2></h2><button type="button">×</button></header><div class="compare-pair"></div><table><thead></thead><tbody></tbody></table><a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/" target="_blank" rel="noopener">NASA · Planetary Fact Sheet</a>';
    dialog.querySelector("h2").textContent = button.textContent;
    dialog.querySelector('header').insertAdjacentHTML('afterbegin', labHeader());
    const close = dialog.querySelector("button");
    close.ariaLabel = t("Close", "बंद करें", "बन्द करू");
    close.onclick = () => dialog.close();
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        event.stopPropagation();
        dialog.close();
      }
    });
    const labels = [
      t(
        "Equatorial diameter (km)",
        "भूमध्यरेखीय व्यास (किमी)",
        "भूमध्यरेखीय व्यास (किमी)",
      ),
      t("Solar day (hours)", "सौर दिन (घंटे)", "सौर दिन (घंटा)"),
      t(
        "Mean Sun distance (million km)",
        "सूर्य से औसत दूरी (मिलियन किमी)",
        "सूर्य सँ औसत दूरी (मिलियन किमी)",
      ),
    ];
    const selectors = [id, id === "earth" ? "mars" : "earth"].map(
      (initial, i) => {
        const select = document.createElement("select");
        select.ariaLabel = t("Planet", "ग्रह", "ग्रह") + " " + (i + 1);
        for (const planet of CELESTIAL_BODIES) {
          if (Object.hasOwn(values, planet.id))
            select.add(
              new Option(bodyName(lang, planet.id) || planet.name, planet.id),
            );
        }
        select.value = initial;
        dialog.querySelector(".compare-pair").append(select);
        return select;
      },
    );
    const render = () => {
      const keys = selectors.map((s) => s.value);
      selectors.forEach((s, i) =>
        Array.from(s.options).forEach(
          (o) => (o.disabled = o.value === keys[1 - i]),
        ),
      );
      const head = dialog.querySelector("thead");
      const body = dialog.querySelector("tbody");
      head.replaceChildren();
      body.replaceChildren();
      const row = head.insertRow();
      for (const title of ["", ...keys.map((k) => bodyName(lang, k))]) {
        const th = document.createElement("th");
        th.textContent = title;
        row.append(th);
      }
      labels.forEach((label, i) => {
        const row = body.insertRow();
        row.insertCell().textContent = label;
        keys.forEach(
          (k) =>
            (row.insertCell().textContent = values[k][i].toLocaleString(
              lang + "-IN",
            )),
        );
      });
    };
    selectors.forEach((s) => (s.onchange = render));
    dialog.onclose = () => {
      dialog.remove();
      button.focus();
    };
    document.body.append(dialog);
    render();
    dialog.showModal();
  };
  return button;
}
