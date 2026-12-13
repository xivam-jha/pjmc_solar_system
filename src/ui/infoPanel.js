/**
 * Info panel: facts and figures for the currently selected body.
 */

import { labHeader } from '../config/brand.js';
import { compareButton } from './planetComparison.js';
import { bodyFact, word } from '../science/language.js';
const HI = { Sun:'सूर्य', Mercury:'बुध', Venus:'शुक्र', Earth:'पृथ्वी', 'The Moon':'चंद्रमा', Mars:'मंगल', Phobos:'फोबोस', Deimos:'डिमोस', Jupiter:'बृहस्पति', Io:'आयो', Europa:'यूरोपा', Ganymede:'गेनीमेड', Callisto:'कैलिस्टो', Saturn:'शनि', Titan:'टाइटन', Triton:'ट्राइटन', Uranus:'अरुण', Neptune:'वरुण', Pluto:'प्लूटो', Charon:'कैरोन', 'DIAMETER':'व्यास', 'DIST. FROM SUN':'सूर्य से दूरी', 'ORBITAL PERIOD':'परिक्रमण अवधि', 'DAY LENGTH':'दिन की अवधि', 'AXIAL TILT':'अक्षीय झुकाव', 'MOONS':'उपग्रह', 'G2V Star':'G2V तारा', 'Terrestrial Planet':'स्थलीय ग्रह', 'Gas Giant':'गैसीय दानव', 'Ice Giant':'बर्फीला दानव', 'Moon':'उपग्रह' };
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class InfoPanel {
  constructor(onClose, onToggleVenusRadar = null, onLandMars = null, exhibits = null) {
    this.panel = el('div', 'info-panel hidden');
    this.onLandMars = onLandMars;
    this.exhibits = exhibits;
    this.onToggleVenusRadar = onToggleVenusRadar;
    this.venusRadarActive = false;

    const header = el('div', 'info-header');
    this.nameEl = el('div', 'info-name');
    this.typeEl = el('div', 'info-type');
    const titleWrap = el('div', 'info-title-wrap');
    titleWrap.innerHTML = labHeader();
    titleWrap.append(this.nameEl, this.typeEl);
    const closeBtn = el('button', 'info-close', '✕');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', onClose);
    header.append(titleWrap, closeBtn);

    this.rows = el('div', 'info-rows');
    this.factEl = el('div', 'info-fact');
    this.actionArea = el('div', 'info-action-area');
    this.lang = 'en';
    this.currentData = null; this.currentParentName = null;
    this.panel.append(header, this.rows, this.actionArea, this.factEl);
    document.body.append(this.panel);
  }

  #row(label, value) {
    const row = el('div', 'info-row');
    row.append(el('div', 'info-label', label), el('div', 'info-value', value));
    return row;
  }

  /** @param {object} data body data entry; @param {string|null} parentName */
  setLanguage(lang) { this.lang = lang; if (this.currentData) this.show(this.currentData, this.currentParentName); }

  show(data, parentName) {
    this.currentData = data; this.currentParentName = parentName;
    const tr = (v) => this.lang !== 'en' ? (HI[v] || v) : v;
    this.nameEl.textContent = tr(data.name).toUpperCase();
    this.typeEl.textContent = tr(data.type);
    this.rows.replaceChildren();

    this.rows.append(this.#row(tr('DIAMETER'), `${data.diameterKm.toLocaleString(this.lang+'-IN')} km`));

    if (data.distanceAU > 0) {
      const mkm = Math.round((data.distanceAU * 149_597_870) / 1e6);
      this.rows.append(this.#row(tr('DIST. FROM SUN'), `${data.distanceAU} AU (${mkm.toLocaleString('en-US')}M km)`));
    } else if (data.distanceKm) {
      this.rows.append(
        this.#row(word(this.lang, `DIST. FROM ${(parentName ?? 'PARENT').toUpperCase()}`, `${tr(parentName ?? 'PARENT')} से दूरी`, `${tr(parentName ?? 'PARENT')} सँ दूरी`), `${data.distanceKm.toLocaleString('en-US')} km`),
      );
    }

    this.rows.append(this.#row(tr('ORBITAL PERIOD'), data.periodDisplay ?? '—'));
    this.rows.append(this.#row(word(this.lang,'ROTATION PERIOD','घूर्णन अवधि','घूर्णन अवधि'), data.dayDisplay ?? '—'));
    this.rows.append(this.#row(tr('AXIAL TILT'), data.tiltDisplay ?? `${data.axialTiltDeg}°`));
    if (data.moonsDisplay !== undefined) {
      this.rows.append(this.#row(tr('MOONS'), data.moonsDisplay));
    }

    this.actionArea.replaceChildren();
    const compare = compareButton(data.id, this.lang);
    if (compare) this.actionArea.append(compare);
    if (data.id === 'mars' && this.onLandMars) {
      const land = el('button', 'info-action-btn', word(this.lang, 'Explore Mars surface', 'मंगल की सतह देखें', 'मंगलक सतह देखू'));
      land.type = 'button'; land.onclick = this.onLandMars;
      this.actionArea.append(land);
    }
    if (data.id === 'venus' && this.onToggleVenusRadar) {
      const radarBtn = el('button', `info-action-btn ${this.venusRadarActive ? 'active' : ''}`);
      radarBtn.textContent = this.venusRadarActive
        ? word(this.lang,'View clouds','बादल देखें','मेघ देखू')
        : word(this.lang,'Magellan radar surface','मैगेलन रडार सतह','मैगेलन रडार सतह');
      radarBtn.onclick = () => {
        this.venusRadarActive = !this.venusRadarActive;
        this.onToggleVenusRadar(this.venusRadarActive);
        this.show(this.currentData, this.currentParentName);
      };
      this.actionArea.append(radarBtn);
    }

    this.exhibits?.addButtons(this.actionArea, data.id);
    this.factEl.textContent = bodyFact(this.lang,data.id,data.fact || '');
    this.panel.classList.remove('hidden');
  }

  hide() {
    this.currentData = null;
    this.panel.classList.add('hidden');
  }
}
