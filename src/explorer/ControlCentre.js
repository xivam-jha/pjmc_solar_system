import {
  choices,
  clamp,
  copy,
  defaults,
  limits,
  normalize,
  orientation,
  profiles,
} from './FlightPreferences.js';
import { icon } from './MissionIcons.js';
import { t } from './FlightText.js';
import { cameraRange } from './FlightCamera.js';
import { chaseOffset } from './LunarDeparture.js';
import { getMonogramSvg } from '../config/brand.js';

const sections = {
  controls: [
    'layout',
    'input',
    'horizontal',
    'vertical',
    'stickSize',
    'pedalSize',
    'opacity',
    'tint',
    'floating',
    'autoBank',
    'invertPitch',
  ],
  camera: [
    'camera',
    'distance',
    'zoomSpeed',
    'orbitSpeed',
    'smooth',
    'shake',
    'pinch',
    'doubleTap',
    'trail',
    'marker',
  ],
  safety: ['escape', 'alarms', 'effects', 'showHeat', 'facts'],
  audio: ['sound', 'master', 'engine', 'launch', 'music', 'gold', 'warning', 'click', 'vibration'],
  visual: ['graphics', 'fps', 'texture', 'fire', 'stars', 'plasma', 'motion', 'battery', 'showFPS'],
  display: [
    'textSize',
    'hudOpacity',
    'speed',
    'health',
    'timer',
    'coins',
    'navigation',
    'names',
    'range',
    'indicator',
    'labels',
  ],
};
const symbols = ['controls', 'lens', 'sun', 'sound', 'layers', 'display'];

function node(tag, cls, txt) {
  const n = document.createElement(tag);
  n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
}

function button(key, click, symbol, cls = '') {
  const b = node('button', cls);
  b.type = 'button';
  b.dataset.action = key;
  if (symbol) b.innerHTML = icon(symbol);
  if (key === 'close' || cls === 'fc-icon') b.setAttribute('aria-label', t(key));
  else b.append(t(key));
  b.onclick = click;
  return b;
}

function select(list, value, action, label = t('profile')) {
  const s = node('select', '');
  s.setAttribute('aria-label', label);
  for (const k of list) {
    const text =
      label === t('layout') && k === 'standard' ? t('right') : typeof k === 'number' ? k + ' FPS' : t(k);
    s.add(new Option(text, k));
  }
  s.value = String(value);
  s.onchange = () => action(list[s.selectedIndex]);
  return s;
}

function slider(value, min, max, action, label) {
  const s = node('input', '');
  s.type = 'range';
  s.min = min;
  s.max = max;
  s.value = value;
  s.setAttribute('aria-label', label);
  s.oninput = () => action(s.valueAsNumber);
  return s;
}

export class ControlCentre {
  constructor(controls) {
    this.c = controls;
    this.root = node('section', 'flight-centre');
    this.root.style.display = 'none';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const items = [...this.root.querySelectorAll('button,input,select')].filter(
        (n) => !n.disabled && n.offsetWidth,
      );
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    });
  }

  open() {
    if (this.opened) return;
    this.previous = document.activeElement;
    this.c.callbacks.onSettingsOpen?.();
    this.opened = true;
    this.root.style.display = 'flex';
    this.root.setAttribute('aria-label', t('title'));
    this.draft = copy(this.c.prefs.current);
    this.custom = copy(this.c.prefs.custom);
    this.profile = this.c.prefs.profile;
    this.tab = 'controls';
    this.render();
    this.root.querySelector('button').focus();
  }

  back() {
    if (this.mode) this.leaveStage();
    else if (this.ask) this.render();
    else this.close();
  }

  close(save = false) {
    if (!this.opened) return;
    if (this.mode) this.leaveStage(false);
    if (save) {
      this.c.prefs.custom = this.custom;
      const persisted = this.c.prefs.save(this.draft, this.profile);
      this.c.settings = this.c.prefs.current;
      this.c.applyLayout();
      this.c.callbacks.onSettingsSave?.(persisted);
    }
    this.root.replaceChildren();
    this.root.style.display = 'none';
    this.opened = false;
    this.c.callbacks.onSettingsClose?.();
    this.previous?.focus?.({ preventScroll: true });
  }

  change(key, value) {
    if (key === 'layout' && value !== this.draft.layout) {
      for (const side of Object.values(this.draft.layouts)) {
        for (const control of Object.values(side)) if (control.x != null) control.x = 1 - control.x;
      }
    }
    this.draft[key] = value;
    this.profile = 'custom';
    this.profileSelect.value = 'custom';
    if (this.note) this.note.hidden = this.draft.escape;
    if (key === 'camera') this.render();
    if (this.c.testing) return;
    if (
      key === 'warning' ||
      key === 'click' ||
      key === 'gold' ||
      key === 'launch' ||
      key === 'master' ||
      key === 'engine' ||
      key === 'music'
    ) {
      this.c.callbacks.onSample?.(key, this.draft);
    }
  }

  value(key) {
    if (key === 'distance')
      return cameraRange(
        ((chaseOffset(innerWidth / innerHeight).length() * this.draft.distance) / 100) *
          (this.draft.camera === 'wide' ? 3 : 1),
      );
    return this.draft[key] + '%';
  }

  field(key) {
    const text = t(key === 'camera' ? 'scene' : key);
    const row = node('label', 'fc-row');
    const label = node('span', '', text);
    row.append(label);
    let input;
    if (choices[key]) {
      input = select(choices[key], this.draft[key], (v) => this.change(key, v), text);
    } else if (typeof defaults[key] === 'boolean') {
      input = node('input', '');
      input.type = 'checkbox';
      input.setAttribute('role', 'switch');
      input.checked = this.draft[key];
      input.onchange = () => this.change(key, input.checked);
    } else {
      const out = node('output', '', this.value(key));
      input = slider(
        this.draft[key],
        ...(limits[key] || [0, 100]),
        (v) => {
          this.change(key, v);
          out.textContent = this.value(key);
        },
        text,
      );
      row.classList.add('fc-range');
      row.append(out);
    }
    input.dataset.setting = key;
    row.append(input);
    return row;
  }

  render() {
    this.ask = false;
    this.note = null;
    const sheet = node('div', 'fc-sheet');
    const head = node('header', '');
    const brand = node('div', '');
    brand.innerHTML = getMonogramSvg(34, 'fc-logo');
    const name = node('div', 'fc-title');
    name.append(node('small', '', 'PJMC  /  PJMC-01'), node('h2', '', t('title')));
    head.append(
      brand,
      name,
      button('close', () => this.close(), 'close'),
    );
    const nav = node('nav', '');
    Object.keys(sections).forEach((key, i) => {
      const b = button(
        key,
        () => {
          this.tab = key;
          this.render();
        },
        symbols[i],
      );
      b.setAttribute('aria-pressed', String(key === this.tab));
      nav.append(b);
    });
    const body = node('div', 'fc-body');
    const profile = node('label', 'fc-profile', t('profile'));
    this.profileSelect = select([...Object.keys(profiles), 'custom'], this.profile, (id) => {
      if (this.profile === 'custom') this.custom = copy(this.draft);
      this.profile = id;
      this.draft =
        id === 'custom' ? copy(this.custom) : normalize({ ...profiles[id], sound: this.draft.sound });
      this.render();
    });
    this.profileSelect.dataset.setting = 'profile';
    profile.append(this.profileSelect);
    body.append(profile);
    if (this.tab === 'controls')
      body.append(button('edit', () => this.stage('edit'), 'edit', 'fc-edit-link'));
    if (this.tab === 'camera') body.append(node('p', '', t('scaleInfo')));
    if (this.tab === 'visual') body.append(node('p', '', t('powerInfo')));
    const group = node('div', 'fc-group');
    for (const key of sections[this.tab]) {
      if (
        this.draft.camera === 'cockpit' &&
        ['distance', 'zoomSpeed', 'doubleTap', 'pinch', 'trail', 'marker'].includes(key)
      )
        continue;
      group.append(this.field(key));
      if (key === 'escape') {
        this.note = node('p', 'fc-note', t('manual'));
        this.note.hidden = this.draft.escape;
        group.append(this.note);
      }
    }
    body.append(group);
    if (this.tab === 'controls') body.append(node('p', '', t('keys')));
    const resets = node('div', 'fc-resets');
    resets.append(
      button('resetSection', () => {
        for (const key of sections[this.tab]) this.draft[key] = defaults[key];
        if (this.tab === 'controls') this.draft.layouts = normalize().layouts;
        this.profile = 'custom';
        this.render();
      }),
      button('resetAll', () => {
        this.ask = true;
        const prompt = node('div', 'fc-confirm');
        prompt.append(
          node('strong', '', t('confirm')),
          button('cancel', () => this.render()),
          button(
            'reset',
            () => {
              this.draft = normalize();
              this.custom = normalize();
              this.profile = 'standard';
              this.render();
            },
            null,
            'fc-primary',
          ),
        );
        resets.replaceChildren(prompt);
        prompt.scrollIntoView({ block: 'nearest' });
      }),
    );
    body.append(resets);
    const footer = node('footer', '');
    footer.append(
      button('test', () => this.stage('test'), 'rocket'),
      button('save', () => this.close(true), 'check', 'fc-primary'),
    );
    sheet.append(head, nav, body, footer);
    this.root.replaceChildren(sheet);
    const tab = nav.querySelector('[aria-pressed=true]');
    nav.scrollLeft = tab.offsetLeft - nav.clientWidth / 2 + tab.offsetWidth / 2;
  }

  get side() {
    return orientation(innerWidth, innerHeight);
  }
  get items() {
    return this.draft.layouts[this.side];
  }
  get item() {
    return (this.items[this.selected] ??= {});
  }
  snapshot() {
    this.history.push(copy(this.draft.layouts));
    if (this.history.length > 40) this.history.shift();
    this.profile = 'custom';
  }
  stage(mode) {
    this.mode = mode;
    this.c.settings = this.draft;
    this.c.releaseInputs();
    this.root.dataset.mode = mode;
    this.root.parentElement.classList.add('fc-active');
    this.root.replaceChildren(this.c.root);
    this.c.show();
    if (mode === 'test') {
      this.c.testing = true;
      this.c.testCockpit = this.draft.camera === 'cockpit';
      this.c.callbacks.onTest?.(true);
      const bar = node('div', 'fc-tools');
      bar.append(
        button('back', () => this.back(), 'back'),
        node('strong', '', t('practice')),
      );
      this.root.append(bar);
    } else {
      this.c.enabled = false;
      this.history = [];
      this.selected = 'stick';
      this.original = copy(this.draft.layouts);
      this.oldProfile = this.profile;
      this.gestures();
      this.toolbar();
    }
  }

  resize() {
    if (this.mode === 'edit') {
      this.touches.clear();
      this.toolbar();
    }
  }
  leaveStage(render = true, keep = false) {
    const c = this.c;
    if (this.mode === 'test') c.callbacks.onTest?.(false);
    if (this.mode === 'edit' && !keep) {
      this.draft.layouts = this.original;
      this.profile = this.oldProfile;
    }
    this.mode = null;
    this.root.classList.remove('fc-preview');
    delete this.root.dataset.mode;
    this.root.parentElement.classList.remove('fc-active');
    this.listener?.abort();
    c.testing = false;
    c.disable();
    c.root.querySelectorAll('.fc-selected').forEach((n) => n.classList.remove('fc-selected'));
    document.body.append(c.root);
    c.settings = c.prefs.current;
    c.applyLayout();
    if (render) this.render();
  }

  toolbar() {
    this.root.querySelector('.fc-tools')?.remove();
    const bar = node('div', 'fc-tools');
    const row = node('div', 'fc-line');
    const preview = this.root.classList.contains('fc-preview');
    const toggle = () => {
      this.root.classList.toggle('fc-preview');
      this.toolbar();
    };
    row.append(
      button('back', () => this.back(), 'back', 'fc-icon'),
      button(preview ? 'edit' : 'preview', toggle),
    );
    if (!preview) {
      row.append(
        button(
          'undo',
          () => {
            if (this.history.length) this.draft.layouts = this.history.pop();
            this.c.applyLayout();
            this.toolbar();
          },
          'undo',
          'fc-icon',
        ),
        button(
          'reset',
          () => {
            this.snapshot();
            this.draft.layouts[this.side] = {};
            this.c.applyLayout();
            this.toolbar();
          },
          'retry',
          'fc-icon',
        ),
      );
    }
    row.append(button('done', () => this.leaveStage(true, true), 'check', 'fc-primary'));
    bar.append(row);
    for (const [id, part] of Object.entries(this.c.parts))
      part.classList.toggle('fc-selected', id === this.selected && !preview);
    if (!preview) {
      const details = node('div', 'fc-line');
      const keys = Object.keys(this.c.boxes);
      if (!keys.includes(this.selected)) this.selected = 'stick';
      const choice = select(
        keys,
        this.selected,
        (id) => {
          this.selected = id;
          this.toolbar();
        },
        t(this.side),
      );
      const item = this.item;
      const adjust = (key, start, min, max, initial, divisor) => {
        const box = node('label', '', t(key));
        const s = slider(
          start,
          min,
          max,
          (v) => {
            item[initial] = v / divisor;
            this.c.applyLayout();
          },
          t(key),
        );
        s.onpointerdown = () => this.snapshot();
        s.onkeydown = () => this.snapshot();
        box.append(s);
        return box;
      };
      details.append(
        choice,
        adjust('size', 100 * (item.scale ?? 1), 70, 140, 'scale', 100),
        adjust('opacity', item.opacity ?? this.draft.opacity, 30, 100, 'opacity', 1),
        select(
          choices.tint,
          item.tint ?? this.draft.tint,
          (v) => {
            this.snapshot();
            item.tint = v;
            this.c.applyLayout();
          },
          t('tint'),
        ),
      );
      if (['camera', 'settings'].includes(this.selected))
        details.append(
          button(item.hidden ? 'show' : 'hide', () => {
            this.snapshot();
            item.hidden = !item.hidden;
            this.c.applyLayout();
            this.toolbar();
          }),
        );
      bar.append(details);
    }
    this.root.append(bar);
  }

  gestures() {
    const c = this.c,
      points = (this.touches = new Map());
    this.listener = new AbortController();
    const on = (name, fn) => c.root.addEventListener(name, fn, { signal: this.listener.signal });
    const gap = () => {
      const [a, b] = points.values();
      return Math.max(8, Math.hypot(a.x - b.x, a.y - b.y));
    };
    let grip;
    on('pointerdown', (e) => {
      const el = e.target.closest('[data-control]');
      if (!el || points.size >= 2 || this.root.classList.contains('fc-preview')) return;
      e.preventDefault();
      if (!points.size) {
        this.selected = el.dataset.control;
        this.snapshot();
        const b = c.boxes[this.selected];
        grip = { dx: e.clientX - b.x, dy: e.clientY - b.y };
        this.toolbar();
      }
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size === 2) {
        grip.gap = gap();
        grip.scale = this.item.scale || 1;
      }
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
    });
    on('pointermove', (e) => {
      if (!points.has(e.pointerId)) return;
      const b = c.boxes[this.selected],
        item = this.item;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size === 2) item.scale = clamp((grip.scale * gap()) / grip.gap, 0.7, 1.4);
      else {
        const top = Math.min(105, innerHeight * 0.29);
        item.x = clamp((e.clientX - grip.dx - 10) / Math.max(1, innerWidth - 20 - b.w), 0, 1);
        item.y = clamp(
          (e.clientY - grip.dy - top) / Math.max(1, innerHeight - 14 - c.inset - top - b.h),
          0,
          1,
        );
      }
      c.applyLayout();
    });
    const end = (e) => {
      if (!points.delete(e.pointerId)) return;
      if (points.size) {
        const p = points.values().next().value,
          b = c.boxes[this.selected];
        grip = { dx: p.x - b.x, dy: p.y - b.y };
      } else this.toolbar();
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) on(event, end);
  }
}
