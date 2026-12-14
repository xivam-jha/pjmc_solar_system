import { QUALITY_PRESETS } from '../renderer/AdaptiveQuality.js';

export class FlightGraphics {
  constructor(renderer, composer, textures, starfield, sun, quality) {
    Object.assign(this, { renderer, composer, textures, starfield, sun, quality });
    this.next = 0;
  }

  skipFrame(game, now) {
    const active = game?.practice || ['FLYING', 'LAUNCHING', 'PAUSED'].includes(game?.state);
    const prefs = active ? game.controls.settings : null;
    const adaptive = this.quality.getCurrentTier();
    if (this.current !== prefs || this.adaptive !== adaptive) {
      if (prefs || this.current) this.apply(game, prefs, adaptive);
      this.adaptive = adaptive;
      this.current = prefs;
      this.next = 0;
    }
    if (!prefs || (game.state === 'PAUSED' && !game.practice)) return false;
    const interval = 1000 / (prefs.battery ? 30 : prefs.fps);
    if (now + 1 < this.next) return true;
    this.next = (this.next && now - this.next < interval ? this.next : now) + interval;
    return false;
  }

  apply(game, prefs, adaptive) {
    const tier = prefs?.battery ? 'low' : prefs && prefs.graphics !== 'auto' ? prefs.graphics : adaptive;
    const ratio = Math.min(window.devicePixelRatio, { low: 1, balanced: 1.5, high: 2, ultra: 2.5 }[tier]);
    if (this.renderer.getPixelRatio() !== ratio) {
      this.renderer.setPixelRatio(ratio);
      this.composer?.setPixelRatio(ratio);
    }
    const filtering = prefs?.texture === 'low' || prefs?.battery ? 1 : QUALITY_PRESETS[tier].anisotropy;
    this.textures.setAnisotropy(Math.min(this.renderer.capabilities.getMaxAnisotropy(), filtering));
    const factor = Math.min(prefs?.battery ? 0.4 : 1, (prefs?.stars ?? 100) / 100);
    this.starfield.traverse((child) => {
      if (child.isPoints)
        child.geometry.setDrawRange(0, Math.round(child.geometry.attributes.position.count * factor));
    });
    const plasma = Math.min(prefs?.battery ? 0.3 : 1, (prefs?.plasma ?? 100) / 100);
    this.sun.prominenceMaterial.uniforms.uIntensity.value = plasma;
    this.sun.prominenceMesh.visible = plasma > 0;
    game.rocket.flameMaterial.uniforms.uSimple.value = !!prefs?.battery || prefs?.fire === 'simple';
  }
}
