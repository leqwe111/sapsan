// Общие для окружения величины: снег ложится на все материалы сразу.
export const snow = { value: 0 };

/** Добавляет материалу снежный покров на поверхностях, обращённых вверх. */
export function withSnow(material, { amount = 1, softNormals = false } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = snow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSnow;\nvarying float vUp;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.92), uSnow * ${amount.toFixed(2)} * smoothstep(-0.1, 0.75, vUp));`);
    if (softNormals) {
      // Листва освещается как единый объём, а не как отдельные плоскости.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize(vNormal);',
      );
    }
  };
  material.customProgramCacheKey = () => `snow-${amount}-${softNormals}`;
  return material;
}
