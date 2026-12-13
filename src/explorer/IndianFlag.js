import * as THREE from "three";

export function flagTexture() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 240;
  const g = canvas.getContext("2d");
  if (!g) return null;
  ["#ff9933", "#ffffff", "#138808"].forEach((color, i) => {
    g.fillStyle = color;
    g.fillRect(0, i * 80, 360, 80);
  });
  g.translate(180, 120);
  g.strokeStyle = g.fillStyle = "#000080";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 35, 0, 2 * Math.PI);
  g.stroke();
  for (let i = 0; i < 24; i++) {
    g.beginPath();
    g.moveTo(0, -4);
    g.lineTo(1.25, -12);
    g.lineTo(0, -34);
    g.lineTo(-1.25, -12);
    g.fill();
    g.rotate(Math.PI / 24);
    g.beginPath();
    g.arc(0, -33.2, 1.3, 0, 2 * Math.PI);
    g.fill();
    g.rotate(Math.PI / 24);
  }
  g.beginPath();
  g.arc(0, 0, 5, 0, 2 * Math.PI);
  g.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function attachFlag(model) {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.023, 0.023, 1.03, 8),
    new THREE.MeshStandardMaterial({ color: 0x627285 }),
  );
  pole.position.set(0.48, 0.98, -1.85);
  model.add(pole);
  const geometry = new THREE.PlaneGeometry(1.08, 0.72, 16, 4);
  const cloth = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      map: flagTexture(),
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  cloth.name = "Indian tricolour";
  cloth.position.set(0.48, 1.13, -1.85);
  model.add(cloth);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  pos.setUsage(THREE.DynamicDrawUsage);
  let phase = 0;
  return (dt, speedRatio) => {
    const speed = THREE.MathUtils.clamp(speedRatio, 0, 2);
    phase += dt * (2 + 6 * speed);
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i);
      const ripple = Math.sin(u * 7 - phase) * u * (0.032 + 0.045 * speed);
      pos.setXYZ(
        i,
        0.90 * u + ripple,
        (uv.getY(i) - 0.5) * 0.72 - (u * u * 0.19) / (1 + 4 * speed),
        -0.597 * u,
      );
    }
    pos.needsUpdate = true;
  };
}
