// Shared, decorative vectors. Interactive elements supply their own localized names.
const shapes = {
  undo: '<path d="M9 4 3 10l6 6m-6-6h11a7 7 0 0 1 7 7v2"/>',
  controls: '<path d="M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="9" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  lens: '<path d="M2 7h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11 11L19 19M5 19l1.4-1.4m11-11L19 5"/>',
  sound: '<path d="M3 9h4l6-5v16l-6-5H3zM16 9q3 3 0 6m3-9q6 6 0 12"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
  display: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8m-4 0v-4"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  next: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  previous: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  up: '<path d="m5 15 7-7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  edit: '<path d="m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4"/>',
  lock: '<rect x="4.5" y="10" width="15" height="11" rx="3" fill="currentColor" fill-opacity=".13"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  check: '<path d="m5 12 4.5 4.5L19 7" stroke-width="2.7"/>',
  play: '<path d="M6 4.8q0-1.3 1.3-.6l12.2 7q1.3.8 0 1.6l-12.2 7Q6 20.5 6 19.2Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4.2"/>',
  retry: '<path d="M4 10a8.3 8.3 0 1 1 1.8 7M4 4v6h6"/>',
  pointer: '<path d="m12 2 9 19-9-5-9 5Z" fill="currentColor"/>',
  rocket: '<path d="M7 13C10 6 15 3 21 3c0 6-3 11-10 14zM9 9H6l-4 4h5m8 2v3l-4 4v-5M7 17l-4 4m1-5-2 2m6 2-2 2"/><circle cx="15.5" cy="8.5" r="1.6"/>',
  trophy: '<path d="M6 3h12v5c0 9-12 9-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10"/>',
  atom: [0,60,120].map(angle => `<ellipse cx="12" cy="12" rx="10.7" ry="4.1" transform="rotate(${angle} 12 12)" stroke-width="1.5"/>`).join('') + '<circle cx="12" cy="12" r="1" fill="currentColor"/>',
  star: '<path d="m12 2 3 6.5 7 1-5 5 1.1 7-6.1-3.3-6.1 3.3 1.1-7-5-5 7-1Z" fill="#ffbd2d" stroke="#c77a0b" stroke-width="1.2"/>',
  gold: '<g fill="#ffbd25" stroke="#ae670d" stroke-width="1.2"><path d="M3 7v10a9 4 0 0 0 18 0V7"/><ellipse cx="12" cy="7" rx="9" ry="4" fill="#ffdb69"/><path d="M3 12a9 4 0 0 0 18 0"/></g>',
  pilot: '<path fill="#e4edf9" stroke="#8397b7" d="M4 22q0-6 8-6t8 6M3 9a9 9 0 1 1 18 0v3a9 7 0 0 1-18 0z"/><rect x="5" y="5" width="14" height="10" rx="5" fill="#17284c" stroke="#b7c9df"/><path d="M8 9q1-2 4-2" stroke="#b8e6ff"/><path d="M10 20h4" stroke="#f29a32"/>',
};

export function icon(name, size = 18) {
  return `<svg aria-hidden="true" focusable="false" class="flight-vector" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes[name]}</svg>`;
}

// Each illustration owns its paint IDs. No texture downloads or animation loops.
const palettes = {
  sea: ['#9cf3ff','#3287e9','#102963'], rust: ['#ffdd9a','#ec6a3f','#722535'],
  sand: ['#fff7db','#efb86c','#9c5030'], ice: ['#fff','#abe3f5','#446897'],
  stone: ['#dfd5c3','#958679','#423947'], metal: ['#fff','#d7e5f4','#627598'],
  blue: ['#95eeff','#326add','#192960'], amber: ['#fff292','#ffb21f','#b14810'],
};

export function missionArt(id) {
  const used = new Set();
  const paint = key => {
    used.add(key);
    return `url(#pj-${id}-${key})`;
  };
  const orb = (x,y,r,key) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${paint(key)}"/>`;
  const group = (transform, body) => `<g transform="${transform}">${body}</g>`;
  const metal = paint('metal');
  const blue = paint('blue');
  const craft = `<path fill="#56c8ff" d="M-6 14 0 40 6 14Z"/><path fill="#fff" d="M-3 14 0 32 3 14Z"/>
    <path fill="${blue}" d="M-6-6-18 11v6L0 12l18 5v-6L6-6Z"/>
    <path fill="${metal}" stroke="#6379a1" stroke-width=".65" d="M0-28Q-12-17-7 14H7Q12-17 0-28"/>
    <path fill="#ff6436" d="M0-28q-4 4-6 11H6q-2-7-6-11M-7 10H7v5H-7Z"/>
    <circle cy="-6" r="5" fill="${blue}" stroke="white"/>`;
  const rover = `<g stroke="#394968" stroke-width="3" fill="none"><path d="M-22 8-8-3H9L22 8M0 8V-3m8-7v-18"/></g>
    <path fill="${metal}" d="M-23-11H21L15 1H-18Z"/><path fill="#e9a644" d="M-18-9H4v7H-18Z"/>
    <rect x="-1" y="-32" width="18" height="10" rx="3" fill="#223853" stroke="#eaf5ff"/>
    <circle cx="11" cy="-27" r="3" fill="#8bdffc"/>${[-21,0,21].map(x=>orb(x,8,7,'stone')+orb(x,8,3,'metal')).join('')}`;
  const satellite = `<rect x="-31" y="-8" width="62" height="16" rx="2" fill="${blue}" stroke="#7d9fe6"/>
    <path stroke="#a6d6ff" d="M-31 0H31M-22-8V8M-14-8V8M14-8V8M22-8V8"/>
    <rect x="-10" y="-14" width="20" height="28" rx="4" fill="${metal}"/><path d="M-10 7H10" stroke="#ed9d32" stroke-width="6"/>
    <path d="M-12-23Q0 0 12-23Z" fill="#fff"/><path stroke="#32415b" stroke-width="2" d="M0-25v9"/>`;
  const dish = `<path fill="${metal}" stroke="#566991" stroke-width="2" d="M0 0-7 15H7ZM-21-13Q0 20 21-13Z"/>
    <path fill="${blue}" d="M-20-13Q0-4 20-13Q0-22-20-13"/><path stroke="#465b82" stroke-width="3" d="M0-10V-23"/>${orb(0,-23,4,'amber')}`;
  const scene = () => {
    switch (id) {
      case 'mission_01':
        return orb(38,43,30,'sea') + `<path fill="#67c888" d="M12 32q5-14 23-17l8 9-9 6-5 10-9-4Z M30 44l16 5-12 19-4-12-5-7Z M54 25l6-1 6 13-11 10-6-11Z"/>
          <path d="M10 44Q-8 78 64 42" fill="none" stroke="#ffbb38" stroke-width="3"/>` + orb(75,14,11,'metal') + group('translate(65 41) rotate(48) scale(.8)',craft);
      case 'mission_02': return orb(42,36,32,'rust') + group('translate(58 61)',rover);
      case 'mission_03':
        return group('rotate(-24 48 42)', orb(48,42,29,'sand') +
          '<path d="M21 33q27 8 54 0M19 43q32 9 58 0" stroke="#bd7537" opacity=".43" fill="none" stroke-width="4"/>' +
          [44,39,35].map((r,i)=>`<path d="M22 33C${48-r-19} 33 ${48-r-10} ${65-i*5} 48 ${55-i*3}S${48+r+14} 31 74 33" fill="none" stroke="${['#c78645','#ffdf91','#fffbdb'][i]}" stroke-width="${5-i}"/>`).join(''));
      case 'mission_04':
        return orb(39,38,32,'sand') + `<path d="M12 23q31 9 54 0M8 35q34 11 62 0M12 52q24 7 54 0" stroke="#fff0d0" stroke-width="6" opacity=".8" fill="none"/>
          <ellipse cx="28" cy="49" rx="10" ry="4" fill="#bf552a"/><rect x="49" y="47" width="43" height="27" rx="5" fill="#293753"/><rect x="55" y="43" width="13" height="6" rx="2" fill="#384769"/>` + orb(72,60,13,'metal') + orb(72,60,10,'blue');
      case 'free_flight': return `<path d="M5 74Q24 49 93 67" fill="none" stroke="#7bc7ff" stroke-width="3"/>` + group('translate(52 36) rotate(52) scale(1.24)',craft);
      case 'challenge_01':
        return orb(46,37,33,'sea') + `<path fill="${metal}" stroke="#587391" stroke-width="2" d="M18 64 35 22H60L79 64Q49 81 18 64Z"/><path stroke="#d8423c" stroke-width="7" d="M48 33V55M37 44H59M23 61H74"/>`;
      case 'challenge_02': return group('translate(39 40) rotate(-32) scale(1.12)',satellite) + '<path d="M77 39a11 11 0 0 0-13 15L46 70l7 7 18-17a11 11 0 0 0 13-14l-8 8-7-7Z" fill="'+metal+'" stroke="#51688f" stroke-width="1.6"/>';
      case 'challenge_03': return `<path fill="${paint('amber')}" d="M16 24 48 9 80 24V60L48 77 16 60Z"/><path fill="#943e1b" opacity=".5" d="M48 39 80 24V60L48 77Z"/><path fill="none" stroke="#ffeac7" stroke-width="6" d="M32 68V32L63 17M32 17 64 32V68"/><path fill="#fff" d="M20 42l4-5 4 9-3-1v9l-3-2v-9Z"/>`;
      case 'challenge_04': return group('translate(43 55) rotate(31) scale(1.42)',dish) + '<path d="M56 12q17 0 17 16M59 4q24 0 24 25" stroke="#397bec" stroke-width="4" fill="none"/>';
      case 'challenge_05': return orb(40,40,28,'stone') + orb(31,30,9,'stone') + orb(46,53,7,'stone') + orb(75,65,10,'stone') + '<g fill="none" stroke="#278ae4" stroke-width="4"><path d="M47 31V13H66M85 32V14H72M48 38V50H61M85 38V50H71M39 34H92"/></g>';
      case 'challenge_06': return '<path d="M17 42 51 11 80 41" fill="none" stroke="#ff465d" stroke-width="4"/>' + group('translate(20 58) scale(.76)',dish) + group('translate(50 27) scale(.7)',dish) + group('translate(76 59) scale(.76)',dish);
      case 'launch': return orb(19,60,16,'sea') + orb(72,23,21,'rust') + '<path d="M12 43Q37-17 76 54" fill="none" stroke="#5087df" stroke-dasharray="4 3" stroke-width="2"/>' + group('translate(49 33) rotate(55) scale(.74)',craft);
      case 'landing': return `<path fill="${paint('rust')}" d="M14 32A34 28 0 0 1 82 32Z"/><path d="M14 32 48 61 82 32M37 32 48 61 60 32" stroke="#65809b" stroke-width="2" fill="none"/><path fill="${metal}" stroke="#5b6d8e" d="M30 71 38 52H58L66 71Z"/>`;
      case 'rover': return group('translate(45 53) scale(1.32)',rover) + '<path d="M68 15q10 1 10 12M70 7q17 1 17 19" stroke="#2884e7" stroke-width="3" fill="none"/>';
      case 'docking': return group('translate(26 43) rotate(90) scale(.83)',satellite) + group('translate(70 43) rotate(-90) scale(.83)',satellite);
      case 'debris': return orb(67,23,14,'stone') + `<path d="M13 72 36 43 17 23 49 14M49 14l10-9M49 14l4 16" fill="none" stroke="${blue}" stroke-linejoin="round" stroke-width="9"/>` + orb(36,43,10,'metal') + orb(17,23,9,'amber');
      case 'europa': return orb(38,42,32,'ice') + '<path d="m10 28 29 14 2 20 14 6M31 12l8 30 20-9 4-9M13 61l28-8" stroke="#a66d4c" stroke-width="2" opacity=".7" fill="none"/>' + group('translate(70 27) rotate(32) scale(.75)',satellite);
      default: return group('translate(48 36)',craft);
    }
  };
  const body = scene();
  const defs = [...used].map(key => {
    const [light, mid, dark] = palettes[key];
    return `<radialGradient id="pj-${id}-${key}" cx="29%" cy="20%" r="84%"><stop stop-color="${light}"/><stop offset=".56" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`;
  }).join('');
  return `<svg class="mission-art" aria-hidden="true" focusable="false" viewBox="0 0 96 84"><defs>${defs}</defs>${body}</svg>`;
}
