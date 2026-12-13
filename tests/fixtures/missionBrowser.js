import '../../src/branding.css';
import '../../src/science/science.css';
import '../../src/styles.css';
import '../../src/appearance.css';
import '../../src/explorer/MissionTheme.css';
import { FlightHUD } from '../../src/explorer/FlightHUD.js';
import { StudentProgress } from '../../src/explorer/StudentProgress.js';

function check(value, message) {
  if (!value) throw new Error(message);
}

function checkActions(get, science = false) {
  const sheet = get('.picker-sheet');
  const action = get(science ? '#pjmc-back-to-solar' : '#pjmc-launch-btn');
  const r = action.getBoundingClientRect();
  const panel = sheet.getBoundingClientRect();
  const desc = [innerWidth, innerHeight, r.top, r.bottom].join(' ');
  check(r.height >= 40 && r.top >= 0 && r.bottom <= Math.min(innerHeight, panel.bottom) &&
    r.left >= 0 && r.right <= innerWidth, 'Action outside viewport ' + desc);
  check(action.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
    'Action clipped or covered ' + desc);
  check(sheet.scrollHeight <= sheet.clientHeight + 1, 'Outer panel overflows ' + desc);
}

function checkScrolling(get, tab, cards) {
  const grid = get('#mission-cards');
  const body = get('.picker-body');
  const scroller = getComputedStyle(body).display === 'contents' ? grid : body;
  const limit = scroller.scrollHeight - scroller.clientHeight;
  if (innerWidth <= 390 && innerHeight <= 665) check(limit > 0, tab + ' needs a scrolling list');
  if (limit <= 0) return;
  check(getComputedStyle(scroller).overflowY === 'auto', 'Missing scroll area');
  check(getComputedStyle(scroller).touchAction === 'pan-y', 'Swipe blocked');
  const firstButton = cards[0].querySelector('button') || cards[0];
  check(getComputedStyle(firstButton).touchAction === 'pan-y', 'Card blocks vertical gestures');
  scroller.scrollTop = limit;
  check(scroller.scrollTop > 0, 'Cannot reach bottom');
  check(cards.at(-1).getBoundingClientRect().bottom <= scroller.getBoundingClientRect().bottom + 1,
    'Last card clipped ' + tab);
  checkActions(get, tab === 'science');
  scroller.scrollTop = 0;
  check(scroller.scrollTop === 0, 'Cannot return to top');
}

try {
  // Make geometry deterministic while checking the whole button, including its hit area.
  const style = document.createElement('style');
  style.textContent = '* { animation: none !important; transition: none !important; }';
  document.head.append(style);
  const progress = Object.create(StudentProgress.prototype);
  progress.data = { name:'Test pilot', badges:{}, flights:{}, science:{} };
  let selected, science, practice = 0;
  const hud = new FlightHUD({progress, onPractice: () => practice++,
    onSelectMission: id => selected = id, onScienceMission: id => science = id});
  const get = selector => hud.missionModalEl.querySelector(selector);
  const click = selector => get(selector).click();
  for (const lang of ['hi','mai','en']) {
    document.documentElement.lang = lang;
    hud.openMissionModal();
    click('#tab-missions');
    check(get('#student-pilot-name').value === 'Test pilot', 'Pilot');
    check(get('[data-id="mission_02"] button').disabled, 'Locked');
    click('[data-id="mission_02"] button');
    check(hud.selectedMissionId === 'mission_01', 'Lock bypass');
    for (const mode of ['light','dark']) {
      document.documentElement.dataset.appearance = mode;
      for (const tab of ['missions','challenges','science']) {
        click('#tab-' + tab);
        const sheet = get('.picker-sheet');
        const grid = get('#mission-cards');
        check(sheet.clientWidth && grid.clientHeight > 56, 'Empty picker ' + tab);
        check(sheet.scrollWidth <= sheet.clientWidth + 1, 'Sheet overflow ' + tab);
        check(grid.scrollWidth <= grid.clientWidth + 1, 'Grid overflow ' + tab);
        check(Boolean(get('#pjmc-launch-btn').offsetWidth) === (tab !== 'science'), 'Launch visibility');
        const cards = [...grid.querySelectorAll('.pjmc-mission-card,.science-choice')].filter(el => el.offsetWidth);
        check(cards.length === (tab === 'missions' ? 5 : 6), 'Card count ' + tab);
        check(cards.every(el => el.querySelector('.mission-art').clientWidth > 0), 'Art');
        checkActions(get, tab === 'science');
        checkScrolling(get, tab, cards);
      }
    }
    click('[data-science="rover"]');
    check(science === 'rover', 'Science callback');
    click('#tab-challenges');
    click('[data-id="challenge_06"] button');
    click('#pjmc-launch-btn');
    check(selected === 'challenge_06', 'Launch callback');
    hud.openMissionModal();
    click('#tab-missions');
    click('[data-id="mission_01"] button');
  }
  progress.data.badges.mission_01 = true;
  hud.openMissionModal();
  check(!get('[data-id="mission_02"] button').disabled, 'Unlock');
  check(get('progress').value === 1, 'Progress');
  // Two finished missions, then Saturn Rings selected on a phone.
  progress.data.badges.mission_02 = true;
  hud.openMissionModal();
  const saturn = get('[data-id="mission_03"] button');
  saturn.scrollIntoView({block:'nearest'});
  saturn.click();
  check(get('progress').value === 2 && get('#student-progress-summary').textContent.includes('6/30'), 'Stars');
  checkActions(get);
  click('#pjmc-launch-btn');
  check(selected === 'mission_03', 'Saturn launch');
  hud.openMissionModal();
  checkActions(get);
  click('.practice-button');
  check(practice === 1, 'Practice');
  click('[data-id="free_flight"] button');
  click('#pjmc-launch-btn');
  check(selected === 'free_flight', 'Free flight');
  hud.destroy();
  document.body.dataset.check = 'passed';
} catch (error) {
  document.body.textContent = String(error) + ' ' + error.stack?.slice(0,250);
}
