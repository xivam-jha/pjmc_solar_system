import * as THREE from "three";

// Only the focused globe owns a detail map. A late response cannot replace
// the material of the next planet selected by the user.
export class FocusedTexture {
  constructor(renderer) {
    this.renderer = renderer;
    this.loader = new THREE.TextureLoader();
    this.active = null;
  }
  select(entry, tier) {
    const supported = ["earth", "mars", "jupiter", "saturn"].includes(
      entry?.id,
    );
    const eligible =
      supported &&
      ["high", "ultra"].includes(tier) &&
      this.renderer.capabilities.maxTextureSize >= 4096;
    const material = eligible ? entry.body.surfaceMesh.material : null;
    if (material && this.active?.material === material) return;
    if (this.active) {
      this.active.material.map = this.active.base;
      this.active.texture?.dispose();
      this.active = null;
    }
    if (!material) return;
    const ticket = { material, base: material.map, texture: null };
    this.active = ticket;
    this.loader.load(
      import.meta.env.BASE_URL + "textures/detail/" + entry.id + ".webp",
      (texture) => {
        if (this.active !== ticket) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        ticket.texture = texture;
        material.map = texture;
        material.needsUpdate = true;
      },
      undefined,
      () => {
        if (this.active === ticket) this.active = null;
      },
    );
  }
}
