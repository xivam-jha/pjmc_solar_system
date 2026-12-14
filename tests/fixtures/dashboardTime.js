import '../../src/styles.css';
import '../../src/appearance.css';
import '../../src/branding.css';
import { SimulationClock, MAX_SIMULATION_MS } from '../../src/SimulationClock.js';
import { createHUD } from '../../src/ui/hud.js';

const get = selector => document.querySelector(selector);
const check = (value, message) => { if (!value) throw new Error(message); };

try {
  const style = document.createElement('style');
  style.textContent = '* { transition: none !important; }';
  document.head.append(style);
  const now = Date.UTC(2026, 11, 14, 18, 29, 59);
  const clock = new SimulationClock(now);
  function render() {
    hud.setTimeControls(clock);
    hud.setDates(now, clock.timeMs);
  }
  const hud = createHUD({
    onTogglePlay() { clock.togglePlay(); render(); },
    onSetSpeed(index) { clock.setSpeed(index); render(); },
    onGoToNow() { clock.goLive(now); render(); },
    onLanguageChange: render,
  }, []);
  render();
  check(get('.speed-select').selectedIndex === 1, 'Default speed');
  check(get('.live-date').textContent.includes('14 Dec'), 'Live date should use IST');
  check(get('.live-clock .clock-time').textContent.includes('11:59:59'), 'Live time should use IST');
  get('.play-btn').click();
  hud.setDates(now + 1000, clock.timeMs);
  check(get('.live-date').textContent.includes('15 Dec') && get('.sim-date').textContent.includes('14 Dec'),
    'Live date should roll over while paused');
  get('.now-btn').click();
  check(clock.live && clock.playing && get('.speed-select').selectedIndex === 0, 'Go Live');
  get('.speed-select').selectedIndex = 4;
  get('.speed-select').dispatchEvent(new Event('change'));
  check(clock.speedIndex === 4 && get('.speed-btn.active').textContent === '1 YR/S', 'Speed select');
  get('.speed-btn:nth-child(2)').click();
  check(!clock.live && get('.speed-select').selectedIndex === 1, 'Desktop speed');
  for (let i = 0; i < 3; i++) {
    hud.setDates(now, MAX_SIMULATION_MS - 1000);
    for (const mode of ['light', 'dark']) {
      document.documentElement.dataset.appearance = mode;
      for (const selector of ['.live-clock', '.sim-clock', '.play-btn', '.now-btn',
        innerWidth <= 990 ? '.speed-select' : '.speed-btn.active',
        innerWidth <= 990 ? '.mobile-explore-btn' : '.explore-btn']) {
        const control = get(selector);
        const r = control.getBoundingClientRect();
        check(r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
          r.height >= 40 && control.scrollWidth <= control.clientWidth + 1,
          'Clipped ' + [selector, document.documentElement.lang, control.clientWidth, control.scrollWidth, r.height].join(' '));
        check(control.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2)),
          'Covered ' + selector);
      }
    }
    get('.language-btn').click();
  }
  document.body.dataset.check = 'passed';
} catch (error) {
  document.body.textContent = String(error) + ' ' + error.stack?.slice(0, 250);
}
