import '../../src/science/science.css';
import '../../src/styles.css';
import '../../src/appearance.css';
import '../../src/explorer/MissionTheme.css';
import { FlightHUD } from '../../src/explorer/FlightHUD.js';
import { StudentProgress } from '../../src/explorer/StudentProgress.js';

function check(value, message) {
  if (!value) throw new Error(message);
}

try {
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
