import { appearanceSelect } from './appearance.js';
/**
 * Responsive HUD with body search, English, Hindi and Maithili labels, and PJMC Student Branding.
 */
import { SPEED_PRESETS } from '../data/celestialBodies.js';
import { BRAND, getMonogramSvg } from '../config/brand.js';

const HI = {
  Sun: 'सूर्य',
  Mercury: 'बुध',
  Venus: 'शुक्र',
  Earth: 'पृथ्वी',
  Moon: 'चंद्रमा',
  'The Moon': 'चंद्रमा',
  Mars: 'मंगल',
  Phobos: 'फोबोस',
  Deimos: 'डिमोस',
  Jupiter: 'बृहस्पति',
  Io: 'आयो',
  Europa: 'यूरोपा',
  Ganymede: 'गेनीमेड',
  Callisto: 'कैलिस्टो',
  Saturn: 'शनि',
  Titan: 'टाइटन',
  Triton: 'ट्राइटन',
  Uranus: 'अरुण',
  Neptune: 'वरुण',
  Pluto: 'प्लूटो',
  Charon: 'कैरोन',
  'SOLAR SYSTEM': 'सौरमंडल',
  EXPLORER: 'अन्वेषण',
  BODIES: 'ग्रह व उपग्रह',
  SEARCH: 'ग्रह खोजें…',
  VISUALIZATION: 'दृश्य मोड',
  'TRUE SCALE': 'वास्तविक माप',
  ORBITS: 'कक्षाएँ',
  LABELS: 'नाम',
  'FREE CAM': 'मुक्त कैमरा',
  'RESET VIEW': 'दृश्य रीसेट',
  '1 HR/S': '1 घंटा/से',
  '1 DAY/S': '1 दिन/से',
  '1 MO/S': '1 माह/से',
  '1 YR/S': '1 वर्ष/से',
  'REAL TIME': 'वास्तविक समय',
  'APPROXIMATE ORBITS': 'अनुमानित कक्षाएँ',
  '🚀 EXPLORE SPACE': '🚀 अंतरिक्ष यात्रा',
  'ℹ️ ABOUT': 'ℹ️ परिचय',
};

import { nextLanguage, word } from '../science/language.js';
const MAI = { ...HI, SEARCH:'ग्रह ताकू…', 'FREE CAM':'मुक्त कैमरा', 'RESET VIEW':'मूल दृश्य', BODIES:'ग्रह आ उपग्रह', 'TRUE SCALE':'वास्तविक माप', 'REAL TIME':'वर्तमान समय', '1 HR/S':'1 घंटा/से' };
const translate = (text, lang) => word(lang,text,HI[text] || text,MAI[text] || text);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, className, onClick) {
  const b = el('button', `hud-btn ${className ?? ''}`, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export function createHUD(app, bodyList) {
  let lang = 'en',
    query = '';
  const hud = el('div', 'hud');
  const top = el('header', 'top-bar');

  // 1. Branded Application Title Header
  const title = el('div', 'app-title pjmc-app-title');
  title.innerHTML = `
    <div class="pjmc-title-brand-row">
      ${getMonogramSvg(34, 'pjmc-nav-logo')}
      <div class="pjmc-title-text-stack">
        <div class="pjmc-title-top">
          <span class="pjmc-brand-main">PJMC STUDENT</span>
          <span class="pjmc-brand-pill" id="pjmc-head-pill">3D LIVE</span>
        </div>
        <div class="title-sub-row">
          <span class="title-main" id="pjmc-title-main">SOLAR SYSTEM</span>
          <span class="title-sub" id="pjmc-title-sub">EXPLORER</span>
        </div>
        <div class="pjmc-title-inst">POWERED BY PAWAN JHA MATHEMATICS CLASSES</div>
      </div>
    </div>
  `;

  const titleMain = title.querySelector('#pjmc-title-main');
  const titleSub = title.querySelector('#pjmc-title-sub');

  // Always reachable beside the mobile menu. This is a viewing aid, not a
  // saved preference or a change to the interface's light/dark theme.
  let nightLight = false;
  const lightBtn = button('', 'planet-light', () => {
    nightLight = !nightLight;
    renderLight();
    app.onNightSideLight?.(nightLight);
  });
  lightBtn.innerHTML = `
    <svg viewBox="0 0 24 24" width="23" height="23" fill="none"
         stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="7"/>
      <path class="planet-shadow" d="M12 5a7 7 0 0 0 0 14Z" fill="currentColor" stroke="none"/>
      <path class="planet-rays" d="M12 1v1.6M12 21.4V23M1 12h1.6M21.4 12H23M4.2 4.2l1.2 1.2m13.2 13.2 1.2 1.2M4.2 19.8l1.2-1.2M18.6 5.4l1.2-1.2"/>
    </svg>`;
  const lightLabel = el('span', 'planet-light-label');
  lightBtn.append(lightLabel);
  title.append(lightBtn);

  function renderLight() {
    lightLabel.textContent = word(lang, 'Planet light', 'ग्रह की रोशनी', 'ग्रहक इजोत');
    lightBtn.setAttribute('aria-pressed', String(nightLight));
    lightBtn.setAttribute('aria-label', word(lang, 'Light up the night side of planets',
      'ग्रहों के अँधेरे हिस्से को रोशन करें', 'ग्रहक अन्हार भागमे इजोत करू'));
    lightBtn.title = nightLight
      ? word(lang, 'Restore natural lighting', 'प्राकृतिक रोशनी पर लौटें', 'प्राकृतिक इजोत पर लौटू')
      : lightBtn.getAttribute('aria-label');
  }

  // 2. View Controls
  const viewControls = el('div', 'view-controls');
  viewControls.id = 'universe-view-controls';
  const menuBtn = button('☰', 'mobile-menu-btn', () => setMobileMenu(!hud.classList.contains('mobile-menu-open')));
  menuBtn.setAttribute('aria-label', 'Open controls menu');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.setAttribute('aria-controls', viewControls.id);
  function setMobileMenu(open) {
    hud.classList.toggle('mobile-menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close controls menu' : 'Open controls menu');
    menuBtn.textContent = open ? '×' : '☰';
    if (!open) {
      hud.querySelector('.body-list')?.classList.remove('open');
      hud.querySelector('.bodies-toggle')?.classList.remove('active');
    }
  }
  hud.addEventListener('keydown', event => {
    if (event.key === 'Escape') { setMobileMenu(false); menuBtn.focus(); }
  });
  const vizBtn = button('VISUALIZATION', 'scale-btn active', () => app.onSetScaleMode('viz'));
  const trueBtn = button('TRUE SCALE', 'scale-btn', () => app.onSetScaleMode('true'));
  const scaleGroup = el('div', 'btn-group');
  scaleGroup.append(vizBtn, trueBtn);

  let orbitsOn = true,
    labelsOn = true;
  const orbitsBtn = button('ORBITS', 'toggle-btn active', () => {
    orbitsOn = !orbitsOn;
    orbitsBtn.classList.toggle('active', orbitsOn);
    app.onToggleOrbits(orbitsOn);
  });
  const labelsBtn = button('LABELS', 'toggle-btn active', () => {
    labelsOn = !labelsOn;
    labelsBtn.classList.toggle('active', labelsOn);
    app.onToggleLabels(labelsOn);
  });
  const freeBtn = button('FREE CAM', 'action-btn active', () => app.onFreeCamera());
  const resetBtn = button('RESET VIEW', 'action-btn', () => app.onResetView());

  const aboutBtn = button('ℹ️ ABOUT', 'action-btn about-btn', () => app.onOpenAbout?.());

  const langBtn = button('हिंदी', 'action-btn language-btn', () => {
    lang = nextLanguage(lang);
    document.documentElement.lang = lang;
    try { localStorage.setItem('pjmc_language',lang); } catch {}
    langBtn.textContent = word(lang,'हिन्दी','मैथिली','English');
    renderText();
    app.onLanguageChange?.(lang);
  });

  let currentQualityMode = 'auto';
  let currentQualityTier = 'high';
  const qualityBtn = button('⚡ AUTO (HIGH)', 'action-btn quality-btn', () => {
    app.onCycleQuality?.();
  });

  const exploreBtn = button('🚀 EXPLORE SPACE', 'explore-btn', () => app.onStartExplore?.());

  const appearance = appearanceSelect();
  viewControls.append(scaleGroup, orbitsBtn, labelsBtn, freeBtn, resetBtn, qualityBtn, aboutBtn, langBtn, appearance, exploreBtn);
  top.append(title, viewControls, menuBtn);
  hud.append(top);
  const mobileExploreBtn = button('🚀 EXPLORE SPACE', 'mobile-explore-btn', () => {
    setMobileMenu(false);
    app.onStartExplore?.();
  });

  // 3. Body Search Panel
  const listWrap = el('aside', 'body-list');
  const heading = el('div', 'panel-heading', 'BODIES');
  const search = el('input', 'body-search');
  search.type = 'search';
  search.placeholder = 'Search planets…';
  search.setAttribute('aria-label', 'Search planets');
  const list = el('div', 'body-list-items');
  const itemButtons = new Map();
  for (const body of bodyList) {
    const item = button(body.name, `body-item ${body.isMoon ? 'moon-item' : ''}`, () => { setMobileMenu(false); app.onSelectBody(body.id); });
    item.dataset.name = body.name.toLowerCase();
    item.dataset.id = body.id;
    itemButtons.set(body.id, item);
    list.append(item);
  }
  search.addEventListener('input', () => {
    query = search.value.trim().toLowerCase();
    filterBodies();
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const visible = [...itemButtons.values()].filter((b) => b.style.display !== 'none');
      if (visible.length === 1) app.onSelectBody(visible[0].dataset.id);
      else {
        const exact = bodyList.find((b) => [b.name.toLowerCase(), (HI[b.name] || '').toLowerCase(), b.id].includes(query));
        if (exact) app.onSelectBody(exact.id);
      }
    }
  });
  listWrap.append(heading, search, list);
  hud.append(listWrap);

  const bodiesToggle = button('BODIES ▾', 'bodies-toggle', () => {
    listWrap.classList.toggle('open');
    bodiesToggle.classList.toggle('active', listWrap.classList.contains('open'));
  });
  viewControls.append(bodiesToggle);

  // 4. Time Controls Bar
  const timeBar = el('footer', 'time-bar');
  const dateGroup = el('div', 'date-group');
  function readout(name) {
    const wrap = el('div', 'clock-readout ' + name + '-clock');
    const label = el('div', 'clock-label');
    const time = el('strong', 'clock-time');
    const date = el('span', name + '-date');
    wrap.append(label, time, date);
    dateGroup.append(wrap);
    return { label, time, date };
  }
  const live = readout('live');
  const simulated = readout('sim');
  const nowBtn = button('', 'now-btn', () => app.onGoToNow());
  dateGroup.append(nowBtn);

  const actions = el('div', 'time-actions');
  const playBtn = button('', 'play-btn', () => app.onTogglePlay());
  const speeds = el('div', 'speed-group');
  const speedSelect = el('select', 'speed-select');
  const speedButtons = SPEED_PRESETS.map((preset, i) => {
    const b = button(preset.label, 'speed-btn', () => app.onSetSpeed(i));
    speeds.append(b);
    speedSelect.add(new Option(preset.label, String(i)));
    return b;
  });
  speedSelect.addEventListener('change', () => app.onSetSpeed(speedSelect.selectedIndex));
  actions.append(playBtn, speeds, speedSelect, mobileExploreBtn);
  timeBar.append(dateGroup, actions);
  hud.append(timeBar);

  let dateFormat, timeFormat;
  function renderClockText() {
    // Reuse formatters between frames. Both clocks use IST, even outside India.
    const locale = [lang + '-IN', 'en-IN'];
    dateFormat = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    });
    timeFormat = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
    });
    live.label.textContent = word(lang, 'Live time', 'वर्तमान समय', 'एखनक समय') + ' · IST';
    simulated.label.textContent = word(lang, 'Simulated time', 'सिमुलेशन समय', 'सिमुलेशन समय');
    speedSelect.setAttribute('aria-label', word(lang, 'Simulation speed', 'सिमुलेशन की गति', 'सिमुलेशनक गति'));
    speedButtons.forEach((b, i) => {
      const title = translate(SPEED_PRESETS[i].label, lang);
      b.textContent = title;
      speedSelect.options[i].text = title;
    });
  }

  function writeDate(readout, ms) {
    const time = timeFormat.format(ms);
    const date = dateFormat.format(ms);
    if (readout.time.textContent !== time) readout.time.textContent = time;
    if (readout.date.textContent !== date) readout.date.textContent = date;
  }

  // 5. Global Brand Signature Footer
  const brandFooter = el('div', 'pjmc-global-footer');
  brandFooter.innerHTML = `
    <span class="pjmc-gf-brand">PJMC STUDENT</span>
    <span class="pjmc-gf-dot">•</span>
    <span class="pjmc-gf-text" id="pjmc-gf-text">An Interactive Learning Experience by Pawan Jha Mathematics Classes</span>
    <span class="pjmc-gf-dot">•</span>
    <span class="pjmc-gf-tagline" id="pjmc-gf-tagline">LEARN • EXPLORE • DISCOVER</span>
  `;
  hud.append(brandFooter);

  document.body.append(hud);

  const gfText = brandFooter.querySelector('#pjmc-gf-text');
  const gfTagline = brandFooter.querySelector('#pjmc-gf-tagline');

  function filterBodies() {
    for (const b of itemButtons.values()) {
      const body = bodyList.find((x) => x.id === b.dataset.id);
      const hay = [body.name, body.id, HI[body.name] || ''].join(' ').toLowerCase();
      b.style.display = hay.includes(query) ? 'block' : 'none';
    }
  }

  function renderText() {
    renderLight();
    if (titleMain) titleMain.textContent = translate('SOLAR SYSTEM', lang);
    if (titleSub) titleSub.textContent = translate('EXPLORER', lang);
    vizBtn.textContent = translate('VISUALIZATION', lang);
    trueBtn.textContent = translate('TRUE SCALE', lang);
    orbitsBtn.textContent = translate('ORBITS', lang);
    labelsBtn.textContent = translate('LABELS', lang);
    freeBtn.textContent = translate('FREE CAM', lang);
    resetBtn.textContent = translate('RESET VIEW', lang);
    appearance.setAttribute('aria-label', lang === 'hi' ? 'ऐप की थीम' : 'App appearance');
    const themeNames = lang === 'mai' ? ['सिस्टम अनुसार', 'उज्जर', 'गाढ़'] : lang === 'hi' ? ['सिस्टम डिफ़ॉल्ट', 'लाइट', 'डार्क'] : ['System default', 'Light', 'Dark'];
    Array.from(appearance.options).forEach((option, i) => { option.text = themeNames[i]; });
    aboutBtn.textContent = translate('ℹ️ ABOUT', lang);
    exploreBtn.textContent = translate('🚀 EXPLORE SPACE', lang);
    mobileExploreBtn.textContent = translate('🚀 EXPLORE SPACE', lang);
    heading.textContent = translate('BODIES', lang);
    search.placeholder = translate('SEARCH', lang);
    renderClockText();
    for (const body of bodyList) itemButtons.get(body.id).textContent = translate(body.name, lang);
    if (gfText) {
      gfText.textContent =
        lang === 'hi'
          ? 'पवन झा गणित क्लासेज द्वारा संवादात्मक शिक्षण अनुभव'
          : 'An Interactive Learning Experience by Pawan Jha Mathematics Classes';
    }
    if (gfTagline) {
      gfTagline.textContent = lang === 'hi' ? BRAND.taglineHi : BRAND.tagline;
    }
    updateQualityLabel();
    filterBodies();
  }

  function updateQualityLabel() {
    const modeUpper = currentQualityMode.toUpperCase();
    const tierUpper = currentQualityTier.toUpperCase();
    if (currentQualityMode === 'auto') {
      qualityBtn.textContent = lang === 'hi' ? `⚡ ऑटो (${tierUpper})` : `⚡ AUTO (${tierUpper})`;
    } else {
      qualityBtn.textContent = lang === 'hi' ? `⚡ गुणवत्ता: ${modeUpper}` : `⚡ QUALITY: ${modeUpper}`;
    }
    qualityBtn.classList.toggle('active', currentQualityMode === 'ultra');
  }

  try {
    const saved = localStorage.getItem('pjmc_language');
    if (['en','hi','mai'].includes(saved)) lang = saved;
  } catch {}
  document.documentElement.lang = lang;
  langBtn.textContent = word(lang,'हिन्दी','मैथिली','English');
  renderText();
  return {
    setVisible(visible) {
      hud.style.display = visible ? '' : 'none';
      if (!visible) setMobileMenu(false);
      // Keep flight and surface modes in natural light, then restore this view.
      if (nightLight) app.onNightSideLight?.(visible);
    },
    setQuality(mode, tier) {
      currentQualityMode = mode;
      currentQualityTier = tier;
      updateQualityLabel();
    },
    setDates(nowMs, simulatedMs) {
      writeDate(live, nowMs);
      writeDate(simulated, simulatedMs);
    },
    setTimeControls({playing, speedIndex, live: synced}) {
      playBtn.textContent = playing ? '❚❚' : '▶';
      playBtn.setAttribute('aria-label', playing
        ? word(lang, 'Pause simulation', 'सिमुलेशन रोकें', 'सिमुलेशन रोकू')
        : word(lang, 'Resume simulation', 'सिमुलेशन चलाएँ', 'सिमुलेशन चलाउ'));
      nowBtn.textContent = synced
        ? word(lang, '✓ Live', '✓ लाइव', '✓ लाइव')
        : word(lang, 'Go Live', 'लाइव देखें', 'लाइव देखू');
      nowBtn.title = word(lang, 'Sync with the current time', 'वर्तमान समय से मिलाएँ', 'एखनक समय सँ मिलाउ');
      nowBtn.classList.toggle('active', synced);
      speedSelect.selectedIndex = speedIndex;
      speedButtons.forEach((b, i) => {
        b.classList.toggle('active', i === speedIndex);
        b.setAttribute('aria-pressed', String(i === speedIndex));
      });
    },
    setScaleMode(mode) {
      vizBtn.classList.toggle('active', mode === 'viz');
      trueBtn.classList.toggle('active', mode === 'true');
    },
    setFreeCam(isFree) {
      freeBtn.classList.toggle('active', isFree);
    },
    setActiveBody(id) {
      for (const [bodyId, btn] of itemButtons) btn.classList.toggle('active', bodyId === id);
      listWrap.classList.remove('open');
      bodiesToggle.classList.remove('active');
    },
    getLanguage() {
      return lang;
    },
  };
}
