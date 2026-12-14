// Flight preferences are device-local. Scores and passport data live elsewhere.
export const defaults = {
  layout: 'standard',
  input: 'buttons',
  floating: false,
  invertPitch: false,
  autoBank: true,
  horizontal: 50,
  vertical: 50,
  stickSize: 100,
  pedalSize: 100,
  opacity: 95,
  tint: 'blue',
  camera: 'chase',
  distance: 100,
  pinch: true,
  zoomSpeed: 50,
  orbitSpeed: 50,
  smooth: 50,
  doubleTap: true,
  shake: 35,
  trail: true,
  marker: true,
  escape: true,
  alarms: true,
  effects: true,
  showHeat: true,
  facts: true,
  sound: true,
  master: 85,
  engine: 85,
  launch: 90,
  music: 0,
  gold: 90,
  warning: 85,
  click: 35,
  vibration: 35,
  graphics: 'auto',
  fps: 60,
  texture: 'high',
  fire: 'realistic',
  stars: 100,
  plasma: 100,
  motion: true,
  battery: false,
  showFPS: false,
  speed: true,
  health: true,
  timer: true,
  coins: true,
  navigation: true,
  names: false,
  range: true,
  indicator: true,
  labels: true,
  textSize: 100,
  hudOpacity: 100,
};
export const choices = {
  layout: ['standard', 'southpaw'],
  input: ['buttons', 'lever', 'pitchLever'],
  tint: ['blue', 'teal', 'amber', 'violet'],
  camera: ['chase', 'cockpit', 'wide'],
  graphics: ['auto', 'low', 'balanced', 'high', 'ultra'],
  fps: [30, 45, 60],
  texture: ['low', 'high'],
  fire: ['simple', 'realistic'],
};
export const limits = {
  horizontal: [1, 100],
  vertical: [1, 100],
  orbitSpeed: [1, 100],
  zoomSpeed: [1, 100],
  stickSize: [75, 135],
  pedalSize: [75, 135],
  opacity: [30, 100],
  hudOpacity: [45, 100],
  distance: [50, 300],
  textSize: [85, 120],
};
export const profiles = {
  standard: {},
  beginner: { horizontal: 33, vertical: 33, shake: 0, zoomSpeed: 35, names: true },
  advanced: { horizontal: 72, vertical: 72, orbitSpeed: 70, zoomSpeed: 70, autoBank: false },
  cinematic: {
    camera: 'wide',
    shake: 0,
    smooth: 85,
    opacity: 45,
    hudOpacity: 60,
    speed: false,
    health: false,
    timer: false,
    coins: false,
    range: false,
    labels: false,
    music: 35,
  },
  battery: {
    battery: true,
    graphics: 'low',
    texture: 'low',
    fps: 30,
    stars: 40,
    fire: 'simple',
    plasma: 30,
    effects: false,
    shake: 0,
    motion: false,
  },
};
export const parts = ['stick', 'speed', 'brake', 'lever', 'camera', 'settings'];
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const copy = (obj) => JSON.parse(JSON.stringify(obj));
export const orientation = (w, h) => (w > h ? 'landscape' : 'portrait');

export function normalize(raw) {
  const value = { ...defaults, layouts: { portrait: {}, landscape: {} } };
  for (const [key, fallback] of Object.entries(defaults)) {
    const v = raw?.[key];
    if (choices[key]) {
      if (choices[key].includes(v)) value[key] = v;
    } else if (typeof fallback === 'boolean') {
      if (typeof v === 'boolean') value[key] = v;
    } else if (Number.isFinite(v)) value[key] = clamp(Math.round(v), ...(limits[key] || [0, 100]));
  }
  for (const mode of Object.keys(value.layouts)) {
    for (const id of parts) {
      const entry = raw?.layouts?.[mode]?.[id];
      if (!entry) continue;
      const item = (value.layouts[mode][id] = {});
      for (const k of ['x', 'y']) if (Number.isFinite(entry[k])) item[k] = clamp(entry[k], 0, 1);
      if (Number.isFinite(entry.scale)) item.scale = clamp(entry.scale, 0.7, 1.4);
      if (Number.isFinite(entry.opacity)) item.opacity = clamp(entry.opacity, 30, 100);
      if (choices.tint.includes(entry.tint)) item.tint = entry.tint;
      if (['camera', 'settings'].includes(id)) item.hidden = entry.hidden === true;
    }
  }
  return value;
}

export class FlightPreferences {
  constructor(student, storage) {
    this.key = 'pjmc_flight_v3:' + (student ? 'student:' + student.id : 'guest');
    let data;
    try {
      this.storage = storage ?? globalThis.localStorage;
      data = JSON.parse(this.storage.getItem(this.key));
      if (!data) {
        const old = JSON.parse(this.storage.getItem('pjmc_flight_settings_v2'));
        const percent = Math.round(50 * (old?.sensitivity ?? 1));
        const sound = this.storage.getItem('pjmc_muted') !== 'true';
        data = {
          profile: old || !sound ? 'custom' : 'standard',
          current: {
            ...old,
            horizontal: percent,
            vertical: percent,
            sound,
            input: old?.leverRole === 'pitch' ? 'pitchLever' : 'buttons',
          },
        };
      }
    } catch {
      /* Restricted WebView storage still supports a session. */
    }
    this.current = normalize(data?.current);
    this.custom = normalize(data?.custom ?? this.current);
    this.profile = Object.hasOwn(profiles, data?.profile) ? data.profile : 'custom';
    this.learned = data?.learned === true;
  }
  save(current, profile = 'custom') {
    this.current = normalize(current);
    this.profile = profile;
    if (profile === 'custom') this.custom = copy(this.current);
    return this.persist();
  }
  persist() {
    const { current, custom, profile, learned } = this;
    try {
      this.storage.setItem(this.key, JSON.stringify({ current, custom, profile, learned }));
      return true;
    } catch {
      return false;
    }
  }
}

// Anchor positions use fractions of the available travel, not screen pixels.
export function arrange(prefs, w, h, inset = 0, compact = false) {
  const pad = 10,
    top = Math.min(105, h * 0.29),
    bottom = h - 14 - inset;
  const side = orientation(w, h);
  const saved = prefs.layouts[side];
  const left = prefs.layout === 'southpaw';
  const narrow = w < 450 || h < 440;
  const boxes = {};
  const visible = [
    'stick',
    ...(prefs.input !== 'buttons' ? ['lever'] : ['brake', 'speed']),
    'settings',
    'camera',
  ];
  const radius = clamp(Math.min(w * 0.34, h * 0.34), 92, narrow ? 120 : 150);
  const ped = clamp(w * 0.19, 56, 80);
  const dims = {
    stick: [radius, radius],
    speed: [ped, ped * 1.14],
    brake: [ped, ped * 1.14],
    lever: [66, Math.min(168, h * 0.48)],
    camera: [44, 44],
    settings: [44, 44],
  };
  for (const id of visible) {
    const item = saved[id] || {};
    const k =
      (item.scale || 1) *
      (id === 'stick'
        ? prefs.stickSize / 100
        : ['speed', 'lever', 'brake'].includes(id)
          ? prefs.pedalSize / 100
          : 1);
    const width = clamp(dims[id][0] * k, 44, w * 0.5);
    const height = clamp(dims[id][1] * k, 44, Math.max(44, bottom - top));
    const right = w - pad - width;
    let x = id === 'stick' ? pad : right;
    let y = bottom - height;
    if (id === 'speed') x -= boxes.brake.w + 9;
    if (id === 'settings' || id === 'camera') {
      const above = Math.max(boxes.brake?.h || 0, boxes.speed?.h || 0, boxes.lever?.h || 0);
      y -= above + 10;
      if (id === 'camera') x -= boxes.settings.w + 7;
    }
    if (left) x = w - x - width;
    if (item.x != null) x = pad + item.x * (right - pad);
    if (item.y != null) y = top + item.y * (bottom - height - top);
    x = clamp(x, pad, right);
    y = clamp(y, top, bottom - height);
    const box = {
      x,
      y,
      w: width,
      h: height,
      hidden: !!item.hidden,
      tint: item.tint || prefs.tint,
      opacity: (item.opacity ?? prefs.opacity) / 100,
    };
    boxes[id] = box;
    if (box.hidden) continue;
    const others = Object.values(boxes).filter((b) => b !== box && !b.hidden);
    const fits = (x, y) =>
      others.every(
        (b) => x + width + 5 <= b.x || x >= b.x + b.w + 5 || y + height + 5 <= b.y || y >= b.y + b.h + 5,
      );
    if (!fits(x, y)) {
      let best = Infinity;
      for (const u of [x, pad, right, ...others.flatMap((b) => [b.x - width - 6, b.x + b.w + 6])]) {
        for (const v of [
          y,
          top,
          bottom - height,
          ...others.flatMap((b) => [b.y - height - 6, b.y + b.h + 6]),
        ]) {
          const delta = (u - x) ** 2 + (v - y) ** 2;
          if (u >= pad && u <= right && v >= top && v <= bottom - height && delta < best && fits(u, v)) {
            best = delta;
            box.x = u;
            box.y = v;
          }
        }
      }
      if (best === Infinity) {
        if (compact || ['camera', 'settings'].includes(id)) box.hidden = true;
        else
          return arrange(
            normalize({ ...prefs, layouts: {}, pedalSize: 75, stickSize: 75 }),
            w,
            h,
            inset,
            true,
          );
      }
    }
  }
  return boxes;
}
