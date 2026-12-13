// The simulation's Sun is at world origin. In view space its position is
// viewMatrix[3].xyz, and vViewPosition points from the surface to the camera.
// Use the material's final normal and diffuse colour so bump/detail maps and
// the Venus surface switch also work. No extra light, pass or texture lookup.
const nightFill = `
  if (pjmcNightFill > 0.0) {
    vec3 pjmcToSun = normalize(viewMatrix[3].xyz + vViewPosition);
    float pjmcShadow = clamp(-dot(normal, pjmcToSun), 0.0, 1.0);
    float pjmcFill = smoothstep(0.0, 0.32, pjmcShadow) * (0.16 + 0.18 * pjmcShadow);
    outgoingLight += diffuseColor.rgb * (pjmcFill * pjmcNightFill);
  }
  #include <opaque_fragment>`;

function attachFill(material, uniform) {
  // Compose with Earth's city lights and Saturn's analytic ring shadows.
  // Snapshot the key before replacing the hook: the default Three.js key
  // is derived from onBeforeCompile itself.
  const key = material.customProgramCacheKey();
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.pjmcNightFill = uniform;
    shader.fragmentShader = 'uniform float pjmcNightFill;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', nightFill);
  };
  material.customProgramCacheKey = () => key + '|pjmc-night-fill-v1';
}

// Install once before the first render. A single uniform survives recompiles
// and is shared by all planet and moon surfaces in this viewer only.
export function createNightSideLight(planets) {
  const uniform = { value: 0 };
  function register(body) {
    attachFill(body.surfaceMaterial, uniform);
    if (body.cloudMaterial) attachFill(body.cloudMaterial, uniform);
    body.moons.forEach(register);
  }
  planets.forEach(register);
  return enabled => { uniform.value = enabled ? 1 : 0; };
}
