import { icon, missionArt } from './MissionIcons.js';
import { flightNames, word } from '../science/language.js';

const levels = {
  EASY: ['Easy','आसान','सहज'], MEDIUM: ['Medium','मध्यम','मध्यम'],
  HARD: ['Hard','कठिन','कठिन'], EXPERT: ['Expert','विशेषज्ञ','विशेषज्ञ'],
  PUZZLE: ['Puzzle','पहेली','पहेली'], FREE: ['Free','मुक्त','स्वतन्त्र'],
};
const summaries = {
  rescue: ['3 capsules · safe return','3 कैप्सूल सुरक्षित लौटाएँ','3 कैप्सूल सुरक्षित लौटाउ'],
  repair: ['3 parts · steady repair','3 पुर्जे जुटाएँ','3 पुर्जा जुटाउ'],
  cargo: ['Deliver with care','सामान सुरक्षित पहुँचाएँ','सामान सुरक्षित पहुँचाउ'],
  signal: ['Follow the signal','संकेत का पीछा करें','संकेतक पाछाँ चलू'],
  sample: ['Scan 3 marked rocks','3 चट्टानें स्कैन करें','3 पाथर स्कैन करू'],
  relay: ['Align 3 relay dishes','3 एंटीना की दिशा मिलाएँ','3 एंटीनाक दिशा मिलाउ'],
};
const rewards = {
  mission_01: ['चंद्र खोजी','चन्द्र अन्वेषक'],
  mission_02: ['मंगल पथिक','मंगल पथिक'],
  mission_03: ['वलय पथिक','वलय पथिक'],
  mission_04: ['बृहस्पति विजेता','बृहस्पति विजेता'],
  challenge_01: ['बचाव दल के कप्तान','बचाव दलक कप्तान'],
  challenge_02: ['अंतरिक्ष अभियंता','अन्तरिक्ष अभियन्ता'],
  challenge_03: ['कुशल वाहक','कुशल वाहक'],
  challenge_04: ['संकेत खोजी','संकेत खोजी'],
  challenge_05: ['चट्टान विशेषज्ञ','पाथर विशेषज्ञ'],
  challenge_06: ['संचार विशेषज्ञ','संचार विशेषज्ञ'],
};
const medals = {
  Gold: ['स्वर्ण','स्वर्ण'], Silver: ['रजत','रजत'], Bronze: ['कांस्य','कांस्य'],
};

export function rewardLine(m, best, lang) {
  const t = (...args) => word(lang, ...args);
  if (m.id === 'free_flight') return [];
  const parts = [t(m.reward, ...(rewards[m.id] || [m.reward,m.reward])), '3'];
  if (m.duration) parts.push(m.kind === 'rescue'
    ? t(m.duration,'3 मिनट','3 मिनट')
    : t(m.duration,'समय सीमा नहीं','समय सीमा नहि'));
  if (best) {
    const medal = t(best.medal, ...(medals[best.medal] || [best.medal,best.medal]));
    parts.push(t('Best on this device','इस डिवाइस पर सर्वश्रेष्ठ','एहि डिवाइस पर सर्वोत्तम') +
      ' ' + best.seconds + t('s',' सेकंड',' सेकंड'), medal);
  }
  return parts;
}

// Only catalog strings and generated artwork are interpolated. Student input
// and saved flight records are assigned through DOM properties by FlightHUD.
function cardMarkup(m, t) {
  const free = m.id === 'free_flight';
  const summary = free ? t('Fly anywhere','कहीं भी उड़ें','कतहु उड़ू') :
    summaries[m.kind] ? t(...summaries[m.kind]) :
    m.waypoints.length + t(' PJMC Gold',' PJMC गोल्ड',' PJMC गोल्ड');
  const name = t(...flightNames[m.id]);
  return `<div class="pjmc-mission-card" data-id="${m.id}" data-requires="${m.requires || ''}" data-category="${m.category || 'missions'}">
    ${missionArt(m.id)}
    <div class="picker-copy">
      <div class="picker-level">${free ? '' : m.num + ' · '}${t(...levels[m.difficulty])}</div>
      <h3 class="pjmc-card-title">${name}</h3>
      <p class="pjmc-card-desc">${m.waypoints.length ? icon('gold', 16) : ''}${summary}</p>
    </div>
    <span class="mission-status" aria-hidden="true"></span>
    <button type="button" class="pjmc-select-mission-btn" data-id="${m.id}" aria-label="${name}"></button>
  </div>`;
}

export function pickerMarkup(missions, lang, logo, verified) {
  const t = (...args) => word(lang, ...args);
  const cards = missions.filter(m => m.kind !== 'training').map(m => cardMarkup(m, t));
  const tabs = [
    ['missions','rocket',t('Missions','मिशन','अभियान')],
    ['challenges','trophy',t('Challenges','चुनौतियाँ','चुनौती')],
    ['science','atom',t('Science','विज्ञान','विज्ञान')],
  ];
  return `<div class="pjmc-modal-backdrop"></div>
    <div class="pjmc-modal-window picker-sheet" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <div class="picker-body">
        <header class="picker-header">
          ${logo}
          <div><div class="picker-brand">PJMC SPACE EXPLORER</div>
            <h2 id="picker-title">${t('Choose your mission','मिशन चुनें','अभियान चुनू')}</h2>
          </div>
          <button type="button" id="pjmc-mission-close" aria-label="${t('Close','बंद करें','बन्द करू')}">${icon('close',21)}</button>
        </header>
        <div class="picker-profile">
          <div class="picker-name">
            <button type="button" class="passport-link" aria-label="${t('Space Passport','अंतरिक्ष पासपोर्ट','अन्तरिक्ष पासपोर्ट')}" title="${t('Space Passport','अंतरिक्ष पासपोर्ट','अन्तरिक्ष पासपोर्ट')}">${icon('pilot',34)}</button>
            <input id="student-pilot-name" maxlength="24" autocomplete="off" spellcheck="false"
              aria-label="${t('Pilot','पायलट','पायलट')}" placeholder="${t('Your name','आपका नाम','अहाँक नाम')}"/>
            ${verified ? '' : `<label for="student-pilot-name">${icon('edit',15)}</label>`}
          </div>
          <div id="student-progress-summary"></div>
          <button type="button" class="practice-button">${icon('play',14)}${t('Practice · 30s','अभ्यास · 30 सेकंड','अभ्यास · 30 सेकंड')}</button>
        </div>
        <div class="mission-tabs" role="tablist" aria-label="${t('Categories','श्रेणियाँ','श्रेणी')}">
          ${tabs.map(([id, symbol, label]) => `<button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-controls="mission-cards">${icon(symbol,19)}${label}</button>`).join('')}
        </div>
        <div class="pjmc-mission-grid" id="mission-cards" role="tabpanel">${cards.join('')}</div>
        <div class="mission-brief" aria-live="polite"><p></p><div class="picker-reward"></div></div>
      </div>
      <footer class="picker-actions">
        <button type="button" id="pjmc-back-to-solar">${icon('back')}${t('Back','वापस','पाछाँ')}</button>
        <button type="button" id="pjmc-launch-btn">${icon('rocket',21)}<span></span>${icon('next',19)}</button>
      </footer>
    </div>`;
}

export function progressMarkup(stars, count, completed, lang) {
  const t = (...args) => word(lang, ...args);
  return `<div class="picker-score">
    <strong aria-label="${t('Stars','सितारे','तारा')}">${icon('star',18)} ${stars}/${count * 3}</strong>
    <span>${completed}/${count} ${t('complete','पूरे','पूरा')}</span>
  </div><progress max="${count}" value="${completed}" aria-label="${t('Missions complete','पूरे मिशन','पूर्ण अभियान')}"></progress>`;
}

export function updateCard(card, progress, lang) {
  const id = card.dataset.id;
  const unlocked = progress.unlocked(id);
  const complete = Boolean(progress.data.badges[id]);
  const t = (...args) => word(lang, ...args);
  const required = card.dataset.requires;
  const hint = required && !unlocked ? t('Complete ', 'पहले पूरा करें · ', 'पहिने पूरा करू · ') + t(...flightNames[required]) : '';
  card.title = hint;
  const state = !unlocked ? t('Locked','लॉक','बन्द') : complete ?
    t('Completed','पूरा','पूर्ण') : t('Ready','तैयार','तैयार');
  card.dataset.locked = String(!unlocked);
  card.dataset.complete = String(complete);
  const button = card.querySelector('button');
  button.disabled = !unlocked;
  button.setAttribute('aria-label', [t(...flightNames[id]),card.querySelector('.picker-level').textContent,
    card.querySelector('p').textContent,state,hint].filter(Boolean).join(', '));
  card.querySelector('.mission-status').innerHTML = icon(unlocked ? 'check' : 'lock', 17);
  const level = card.querySelector('.picker-level');
  level.querySelector('.earned-stars')?.remove();
  if (complete) level.insertAdjacentHTML('beforeend', '<span class="earned-stars">' + icon('star',13).repeat(3) + '</span>');
}

export function scienceCard(id, names, complete, lang) {
  const name = word(lang,...names);
  const state = complete ? word(lang,'Completed','पूरा','पूर्ण') : '';
  return `${missionArt(id)}<strong>${name}</strong><span class="science-state" title="${state}">${icon(complete ? 'check' : 'right')}</span>`;
}
