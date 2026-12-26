import { MeshLambertMaterial } from 'three';

/** Uniformes partagés par tous les matériaux de la scène. */
export const shared = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uWind: { value: 1 },
};

/**
 * Un seul matériau pour presque tout : facettes et couleurs viennent de la géométrie,
 * le vent et la lueur des fenêtres de l'attribut « fx ».
 */
function create(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 fx;
varying float vGlow;
uniform float uTime;
uniform float uWind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow = fx.y;
if (fx.x > 0.0) {
  #ifdef USE_INSTANCING
    vec3 origin = instanceMatrix[3].xyz;
  #else
    vec3 origin = modelMatrix[3].xyz + position * 0.35;
  #endif
  float phase = origin.x * 0.35 + origin.z * 0.28;
  float gust = 0.65 + 0.35 * sin(uTime * 0.45 + phase * 0.4);
  float bend = (sin(uTime * 1.7 + phase) + 0.45 * sin(uTime * 3.9 + phase * 2.3 + position.y)) * 0.032 * fx.x * gust * uWind;
  transformed.x += bend;
  transformed.z -= bend * 0.6;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vGlow;
uniform float uNight;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * (vGlow > 1.0 ? vGlow - 1.0 : vGlow * uNight);`);
  };
  return material;
}

export const solid = create();
