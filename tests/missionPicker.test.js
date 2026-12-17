import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from 'vite';
import { MISSIONS } from '../src/explorer/Missions.js';
import { missions } from '../src/science/catalog.js';
import { flightNames } from '../src/science/language.js';
import { pickerMarkup, progressMarkup, rewardLine, scienceCard } from '../src/explorer/MissionPicker.js';

for (const [index, lang] of ['en','hi','mai'].entries()) {
  test('Picker content and unique paint references in ' + lang, () => {
    const menu = pickerMarkup(MISSIONS, lang, '', false);
    assert.equal(menu.match(/class="pjmc-mission-card"/g).length, 11);
    assert.ok(!menu.includes('training_flight'));
    for (const m of MISSIONS.filter(m => m.kind !== 'training')) {
      assert.ok(menu.includes(flightNames[m.id][index]));
      if (m.id !== 'free_flight') {
        const row = rewardLine(m, {seconds: 42, medal: 'Gold'}, lang);
        assert.ok(row.join(' ').includes('42'));
      }
    }
    const science = Object.entries(missions).map(([id, names]) => scienceCard(id, names, true, lang)).join('');
    const all = menu + science + progressMarkup(12, 10, 4, lang);
    assert.equal(all.match(/class="mission-art"/g).length, 17);
    assert.doesNotMatch(all, /undefined|NaN|textures\//);
    const ids = [...all.matchAll(/\bid="(pj-[^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const match of all.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(match[1]));
    assert.match(all, /max="10" value="4"/);
  });
}

// Run the actual HUD and styles with a fresh profile and no server or student data.
async function checkBrowser(t, fixture, sizes, flags) {
  const chrome = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
  if (!chrome || process.getuid?.() === 0) return t.skip('Needs a local Chrome installation and non-root user');
  const dir = mkdtempSync(join(tmpdir(), 'pjmc-ui-'));
  try {
    const entry = fileURLToPath(new URL('./fixtures/' + fixture, import.meta.url));
    const result = await build({configFile:false, logLevel:'error', publicDir:false,
      build:{write:false, lib:{entry, name:'BrowserChecks', formats:['iife']}}});
    const output = [result].flat().flatMap(r => r.output);
    const script = output.find(item => item.type === 'chunk');
    const style = output.find(item => item.fileName.endsWith('.css'));
    // File-URL canvases are not origin-clean. Use the same actual PNG inline
    // for the certificate round-trip without needing a local server.
    const code = fixture === 'passportBrowser.js' ? script.code.replaceAll('./pjmc-logo.png',
      'data:image/png;base64,'+readFileSync(new URL('../public/pjmc-logo.png',import.meta.url)).toString('base64')) : script.code;
    writeFileSync(join(dir,'ui.js'), code);
    writeFileSync(join(dir,'ui.css'), style?.source ?? '');
    const file = join(dir, 'index.html');
    // Desktop Chrome may enforce a minimum window width. Use an exact inner
    // viewport for each phone, independent of window decorations or the host OS.
    const page = '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="ui.css"><body><script src="ui.js"></script>';
    for (const [width,height] of sizes) {
      const size = width + 'x' + height;
      writeFileSync(file, `<!doctype html><meta charset="utf-8"><body>
        <iframe width="${width}" height="${height}" srcdoc='${page}'></iframe>
        <script>
          window.onload = () => {
            const frame = document.querySelector('iframe');
            const result = frame.contentDocument.body;
            document.body.dataset.check = result.dataset.check || 'failed';
            document.body.textContent = result.textContent;
          };
        </script>`);
      const html = execFileSync(chrome, ['--headless',...flags,'--no-first-run',
        '--user-data-dir=' + join(dir, 'profile-' + size), '--window-size=1350,1050', '--dump-dom',
        pathToFileURL(file).href], {encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']});
      assert.ok(html.includes('data-check="passed"'), size + ' ' + html.slice(-550));
    }
  } finally {
    rmSync(dir, { recursive:true, force:true, maxRetries:3 });
  }
}

test('Mission interactions and responsive layout in Chrome', { timeout: 60000 }, t =>
  checkBrowser(t, 'missionBrowser.js', [[360,662],[320,568],[360,800],[568,320],[844,390],[1280,900]],
    ['--disable-gpu']));

test('Planet light header, localization and WebGL day/night pixels in Chrome', { timeout: 60000 }, t =>
  checkBrowser(t, 'planetLighting.js', [[320,568],[375,690],[1280,900]],
    ['--use-gl=angle','--use-angle=swiftshader']));

test('Solar plasma stays close to the limb without washing out the disk in WebGL', { timeout: 30000 }, t =>
  checkBrowser(t, 'solarLimb.js', [[375,690]], ['--use-gl=angle','--use-angle=swiftshader']));

test('Space Passport, certificates, launch controls and 3D preview on mobile and desktop', {timeout:60000}, t =>
  checkBrowser(t, 'passportBrowser.js', [[320,568],[568,320],[1280,900]],
    ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']));

test('Live IST and simulation controls stay usable in all languages and themes', { timeout: 60000 }, t =>
  checkBrowser(t, 'dashboardTime.js', [[320,568],[375,690],[568,320],[641,360],[844,390],[1280,900]],
    ['--disable-gpu']));

test('solar warnings leave steering to the pilot even at full heat', { timeout: 60000 }, t =>
  checkBrowser(t, 'solarWarnings.js', [[320,568],[844,390]], ['--disable-gpu']));
