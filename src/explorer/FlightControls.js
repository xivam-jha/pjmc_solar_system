import { language, word } from '../science/language.js';
import { icon } from './MissionIcons.js';
import { arrange, clamp, FlightPreferences } from './FlightPreferences.js';
import { ControlCentre } from './ControlCentre.js';

export class FlightControls {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.prefs = new FlightPreferences(callbacks.student);
    this.settings = this.prefs.current;
    this.keys = new Set();
    this.input = {};
    this.pointers = new Map();
    this.abort = new AbortController();
    this.enabled = false;
    this.#buildDOM();
    this.centre = new ControlCentre(this);
    this.settingsModal = this.centre.root;
    this.#bindEvents();
    this.releaseInputs();
    this.applyLayout();
  }

  #buildDOM() {
    this.root = document.createElement('div');
    this.root.className = 'pjmc-controls-root hidden';
    this.root.id = 'pjmc-flight-controls-root';
    this.root.style.display = 'none'; // NEVER show on initial Solar System load

    // -------------------------------------------------------------
    // 1. LEFT THUMB — Directional Joystick (Aage, Piche, Left, Right)
    // -------------------------------------------------------------
    this.joystickZone = document.createElement('div');
    this.joystickZone.className = 'pjmc-joystick-zone';
    this.joystickZone.setAttribute('aria-label', 'Directional Flight Stick');

    this.joystickBase = document.createElement('div');
    this.joystickBase.className = 'pjmc-joystick-base';

    // Clear Hindi / English directional labels (Yaw + Pitch steering yoke)
    this.joystickBase.innerHTML = `
      <div class="pjmc-joy-grid"></div>
      <div class="pjmc-joy-dir dir-uper" id="pjmc-joy-label-up"></div>
      <div class="pjmc-joy-dir dir-niche" id="pjmc-joy-label-down"></div>
      <div class="pjmc-joy-dir dir-left"></div>
      <div class="pjmc-joy-dir dir-right"></div>
      <div class="pjmc-joy-center-ring"></div>
    `;

    this.joystickKnob = document.createElement('div');
    this.joystickKnob.className = 'pjmc-joystick-knob';
    this.joystickKnob.innerHTML = `
      <div class="pjmc-knob-core"></div>
      <div class="pjmc-knob-pip"></div>
    `;

    this.joystickBase.appendChild(this.joystickKnob);
    this.joystickZone.appendChild(this.joystickBase);

    // -------------------------------------------------------------
    // 2. RIGHT THUMB — Vertical Throttle Accelerator Lever (Liver)
    // -------------------------------------------------------------
    this.leverZone = document.createElement('div');
    this.leverZone.className = 'pjmc-lever-zone';
    this.leverZone.setAttribute('aria-label', 'Flight Throttle Accelerator Lever');

    this.leverBase = document.createElement('div');
    this.leverBase.className = 'pjmc-lever-base';

    this.leverBase.innerHTML = `
      <div class="pjmc-lever-dir dir-aage" id="pjmc-lever-label-top"></div>
      <div class="pjmc-lever-track">
        <div class="pjmc-lever-slot"></div>
        <div class="pjmc-lever-ticks">
          <span>MAX</span><span>75%</span><span>50%</span><span>25%</span><span>0</span>
        </div>
        <div class="pjmc-lever-center-mark" id="pjmc-lever-center-text">— 0 STOP —</div>
      </div>
      <div class="pjmc-lever-dir dir-piche" id="pjmc-lever-label-bottom"></div>
    `;

    // Slidable lever knob
    this.leverHandle = document.createElement('div');
    this.leverHandle.className = 'pjmc-lever-handle';
    this.leverHandle.innerHTML = `
      <div class="pjmc-handle-ribs"></div>
      <div class="pjmc-handle-lamp"></div>
    `;

    this.leverBase.querySelector('.pjmc-lever-track').appendChild(this.leverHandle);
    this.leverZone.appendChild(this.leverBase);

    this.accelerateBtn = document.createElement('button');
    this.accelerateBtn.type = 'button';
    this.accelerateBtn.className = 'pjmc-action-btn accelerate-btn';
    this.accelerateBtn.setAttribute('aria-label', 'Increase speed');
    this.accelerateBtn.innerHTML = `
      <span class="action-icon">${icon('up', 20)}</span>
      <span class="action-label">SPEED +</span>
    `;

    this.brakeBtn = document.createElement('button');
    this.brakeBtn.type = 'button';
    this.brakeBtn.className = 'pjmc-action-btn brake-btn';
    this.brakeBtn.innerHTML = '<span class="action-icon">■</span><span class="action-label"></span>';
    const shortcut = (name, svg) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pjmc-action-btn ' + name + '-btn';
      b.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">' +
        svg +
        '</svg>';
      return b;
    };
    this.camBtn = shortcut('cam', '<path d="M2 7h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/>');
    this.settingsBtn = shortcut(
      'settings',
      '<path d="M2 6h6m4 0h10M2 12h12m4 0h4M2 18h4m4 0h12"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    );
    this.parts = {
      stick: this.joystickZone,
      speed: this.accelerateBtn,
      brake: this.brakeBtn,
      lever: this.leverZone,
      camera: this.camBtn,
      settings: this.settingsBtn,
    };
    for (const [id, node] of Object.entries(this.parts)) {
      node.dataset.control = id;
      this.root.append(node);
    }
    document.body.append(this.root);
  }

  applyLayout() {
    const { root, settings } = this;
    this.inset = parseFloat(getComputedStyle(root).paddingBottom) || 0;
    this.boxes = arrange(settings, innerWidth, innerHeight, this.inset);
    root.classList.toggle('no-labels', !settings.labels);
    for (const [id, node] of Object.entries(this.parts)) {
      const b = this.boxes[id];
      node.hidden = !b || b.hidden;
      if (node.hidden) continue;
      Object.assign(node.style, {
        width: b.w + 'px',
        height: b.h + 'px',
        left: b.x + 'px',
        top: b.y + 'px',
        opacity: b.opacity,
      });
      node.dataset.tint = b.tint;
    }
    this.applyControlLabels();
  }

  applyControlLabels() {
    const joyUp = this.joystickBase.querySelector('#pjmc-joy-label-up');
    const joyDown = this.joystickBase.querySelector('#pjmc-joy-label-down');
    const levTop = this.leverBase.querySelector('#pjmc-lever-label-top');
    const levBottom = this.leverBase.querySelector('#pjmc-lever-label-bottom');
    const levCenter = this.leverBase.querySelector('#pjmc-lever-center-text');

    const t = (...labels) => word(language(), ...labels);
    const up = t('UP', 'ऊपर', 'ऊपर'),
      down = t('DOWN', 'नीचे', 'नीचाँ');
    const forward = t('FORWARD', 'आगे', 'आगाँ'),
      back = t('BRAKE', 'ब्रेक', 'ब्रेक');
    const throttle = this.settings.input !== 'pitchLever';
    const setDirection = (element, className, direction, text) => {
      if (!element) return;
      element.className = className;
      element.textContent = text;
      const right = direction === 'right';
      element.insertAdjacentHTML(
        right ? 'beforeend' : 'afterbegin',
        right ? ' ' + icon(direction, 12) : icon(direction, 12) + ' ',
      );
    };
    setDirection(joyUp, 'pjmc-joy-dir dir-' + (throttle ? 'uper' : 'aage'), 'up', throttle ? up : forward);
    setDirection(
      joyDown,
      'pjmc-joy-dir dir-' + (throttle ? 'niche' : 'piche'),
      'down',
      throttle ? down : back,
    );
    setDirection(levTop, 'pjmc-lever-dir dir-' + (throttle ? 'aage' : 'uper'), 'up', throttle ? forward : up);
    setDirection(
      levBottom,
      'pjmc-lever-dir dir-' + (throttle ? 'piche' : 'niche'),
      'down',
      throttle ? back : down,
    );
    if (levCenter)
      levCenter.textContent = throttle ? t('0 STOP', '0 विराम', '0 विराम') : t('LEVEL', 'समतल', 'समतल');
    setDirection(
      this.joystickBase.querySelector('.dir-left'),
      'pjmc-joy-dir dir-left',
      'previous',
      t('LEFT', 'बाएँ', 'बाम'),
    );
    setDirection(
      this.joystickBase.querySelector('.dir-right'),
      'pjmc-joy-dir dir-right',
      'right',
      t('RIGHT', 'दाएँ', 'दहिन'),
    );
    this.accelerateBtn.querySelector('.action-label').textContent = t('SPEED +', 'गति +', 'गति +');
    this.brakeBtn.querySelector('.action-label').textContent = t('BRAKE', 'ब्रेक', 'ब्रेक');
    this.accelerateBtn.setAttribute('aria-label', t('Increase speed', 'गति बढ़ाएँ', 'गति बढ़ाउ'));
    this.joystickZone.setAttribute('aria-label', t('Steer', 'दिशा बदलें', 'दिशा बदलू'));
    this.settingsBtn.setAttribute('aria-label', t('Control Centre', 'कंट्रोल सेंटर', 'कंट्रोल केन्द्र'));
    this.camBtn.setAttribute('aria-label', t('Camera', 'कैमरा', 'कैमरा'));
    this.leverBase.querySelector('.pjmc-lever-center-mark').textContent = t('Stop', 'रुकें', 'रोकू');
    this.levName = throttle ? t('Throttle', 'गति', 'गति') : t('Pitch', 'ऊँचाई', 'ऊँचाइ');
    this.leverZone.setAttribute('aria-label', this.levName);
    this.brakeBtn.setAttribute('aria-label', t('Brake', 'ब्रेक', 'ब्रेक'));
  }

  #bindEvents() {
    const listen = (node, event, fn) => node.addEventListener(event, fn, { signal: this.abort.signal });
    const move = (e) => {
      const touch = this.pointers.get(e.pointerId);
      if (!touch || !this.enabled) return;
      const { id, x, y } = touch;
      if (id === 'stick') {
        const dx = e.clientX - x,
          dy = e.clientY - y;
        const d = Math.hypot(dx, dy),
          limit = this.boxes.stick.w * 0.345;
        const amount = clamp((d / limit - 0.09) / 0.91, 0, 1);
        const gain = (0.8 * amount + 0.2 * amount * amount) / (d || 1);
        this.input.yaw = dx * gain;
        if (this.settings.input === 'pitchLever') this.input.thrust = -dy * gain;
        else this.input.pitch = -dy * gain;
        const k = limit / Math.max(limit, d);
        this.joystickKnob.style.transform =
          'translate(calc(-50% + ' + dx * k + 'px),calc(-50% + ' + dy * k + 'px))';
      } else if (id === 'lever') {
        const range = this.boxes.lever.h * 0.32;
        const axis = this.settings.input === 'pitchLever' ? 'pitch' : 'thrust';
        const value = clamp((y - e.clientY) / range, -1, 1);
        this.input[axis] = Math.abs(value) < 0.08 ? 0 : value;
        this.leverHandle.style.transform = 'translate(-50%,calc(-50% - ' + range * this.input[axis] + 'px))';
      }
    };
    const up = (e) => {
      const touch = this.pointers.get(e.pointerId);
      if (!touch) return;
      this.pointers.delete(e.pointerId);
      const id = touch.id;
      this.parts[id].classList.remove('active');
      if (id === 'stick') this.centerStick();
      if (id === 'speed') this.input.accelerate = false;
      if (id === 'brake') this.input.brake = false;
      if (id === 'lever' && (this.settings.input === 'pitchLever' || e.type !== 'pointerup'))
        this.centerLever();
    };
    for (const [id, node] of Object.entries(this.parts)) {
      if (id === 'camera' || id === 'settings') continue;
      listen(node, 'pointerdown', (e) => {
        if (!this.enabled || [...this.pointers.values()].some((p) => p.id === id)) return;
        e.preventDefault();
        const b = this.boxes[id];
        let x = b.x + b.w / 2,
          y = b.y + b.h / 2;
        if (id === 'stick' && this.settings.floating) {
          const ox = clamp(e.clientX - x, -b.w * 0.27, b.w * 0.27);
          const oy = clamp(e.clientY - y, -b.h * 0.27, b.h * 0.27);
          this.joystickBase.style.transform = 'translate(' + ox + 'px,' + oy + 'px)';
          x += ox;
          y += oy;
        }
        this.pointers.set(e.pointerId, { id, x, y });
        try {
          node.setPointerCapture(e.pointerId);
        } catch {}
        node.classList.add('active');
        if (id === 'speed') this.input.accelerate = true;
        if (id === 'brake') this.input.brake = true;
        move(e);
      });
      listen(node, 'lostpointercapture', up);
    }
    listen(window, 'pointermove', move);
    listen(window, 'pointerup', up);
    listen(window, 'pointercancel', up);
    const camera = () => {
      if (!this.enabled) return;
      if (this.testing) this.testCockpit = !this.testCockpit;
      else this.callbacks.onCameraToggle?.();
    };
    listen(this.camBtn, 'click', camera);
    listen(this.settingsBtn, 'click', () => {
      if (!this.enabled) return;
      if (this.testing) this.centre.back();
      else this.openSettingsModal();
    });
    listen(window, 'keydown', (e) => {
      if (e.code === 'Escape') {
        if (!e.repeat) this.callbacks.onPauseToggle?.();
        e.preventDefault();
        return;
      }
      if (!this.enabled || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'KeyC' && !e.repeat) camera();
    });
    listen(window, 'keyup', (e) => this.keys.delete(e.code));
    listen(window, 'blur', () => this.releaseInputs());
    listen(document, 'visibilitychange', () => {
      if (document.hidden) this.releaseInputs();
    });
    listen(window, 'resize', () => {
      this.releaseInputs();
      this.applyLayout();
      this.centre.resize();
    });
  }
  centerLever() {
    this.input[this.settings.input === 'pitchLever' ? 'pitch' : 'thrust'] = 0;
    this.leverHandle.style.transform = 'translate(-50%,-50%)';
  }
  centerStick() {
    this.input.yaw = 0;
    this.input[this.settings.input === 'pitchLever' ? 'thrust' : 'pitch'] = 0;
    this.joystickBase.style.transform = '';
    this.joystickKnob.style.transform = 'translate(-50%,-50%)';
  }
  releaseInputs() {
    this.pointers.clear();
    this.keys.clear();
    this.input.accelerate = this.input.brake = this.input.boost = false;
    this.centerLever();
    this.centerStick();
    for (const node of Object.values(this.parts)) node.classList.remove('active');
  }
  getInput() {
    const has = (...keys) => (keys.some((k) => this.keys.has(k)) ? 1 : 0);
    const { input: i, settings: p } = this;
    const brake = i.brake || has('Space', 'KeyS', 'ArrowDown');
    const thrust = brake ? -1 : i.accelerate || has('KeyW', 'ArrowUp') ? 1 : i.thrust;
    // Adjust response without changing the maximum turn or cruise rate.
    const curve = (value, sensitivity) =>
      Math.sign(value) * Math.abs(value) ** (2 ** ((50 - sensitivity) / 38));
    const yaw = i.yaw || has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft');
    const pitch = i.pitch || has('KeyR', 'PageUp') - has('KeyF', 'PageDown');
    return {
      thrust,
      yaw: curve(yaw, p.horizontal),
      pitch: curve(pitch, p.vertical) * (p.invertPitch ? -1 : 1),
      roll: 0,
      boost: false,
      brake: thrust < -0.15,
      forward: true,
    };
  }
  openSettingsModal() {
    this.centre.open();
  }
  closeSettingsModal() {
    this.centre.close();
  }
  getSteer() {
    const i = this.getInput();
    return { x: i.yaw, y: i.pitch };
  }
  isBoosting() {
    return false;
  }
  isBraking() {
    return this.getInput().brake;
  }
  show() {
    this.enabled = true;
    this.root.style.display = 'block';
    this.root.classList.remove('hidden');
    this.root.classList.add('active');
    this.applyLayout();
  }
  enable() {
    this.show();
  }
  disable() {
    this.enabled = false;
    this.releaseInputs();
    this.root.classList.remove('active');
    this.root.classList.add('hidden');
    this.root.style.display = 'none';
  }
  hide() {
    this.disable();
  }
  destroy() {
    this.centre.close();
    this.abort.abort();
    this.disable();
    this.root.remove();
    this.settingsModal.remove();
  }
}
