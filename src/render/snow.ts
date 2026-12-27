import { BufferAttribute, BufferGeometry, Points, PointsMaterial, type Vector3 } from 'three';
import { shared } from './material';

const FLAKES = 260, BOX = 46, HIGH = 22;

/** Chute de neige légère : un seul objet, tout le mouvement se fait dans le programme graphique. */
export class Snow {
  readonly points: Points;
  private readonly center = { value: [0, 0] as [number, number] };

  constructor() {
    const g = new BufferGeometry(), pos = new Float32Array(FLAKES * 3);
    for (let i = 0; i < FLAKES; i++) { pos[i * 3] = Math.random() * BOX; pos[i * 3 + 1] = Math.random() * HIGH; pos[i * 3 + 2] = Math.random() * BOX; }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    const material = new PointsMaterial({ color: 0xffffff, size: 5, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false });
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: shared.uTime, uCenter: this.center });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uCenter;')
        .replace('#include <begin_vertex>', `float speed = 0.7 + fract(position.x * 7.31) * 0.7;
vec3 transformed;
transformed.x = mod(position.x + sin(uTime * 0.5 + position.y) * 1.4 + uTime * 0.35 - uCenter.x, ${BOX}.0) - ${BOX / 2}.0 + uCenter.x;
transformed.z = mod(position.z + cos(uTime * 0.4 + position.y * 1.7) * 1.2 - uCenter.y, ${BOX}.0) - ${BOX / 2}.0 + uCenter.y;
transformed.y = mod(position.y - uTime * speed, ${HIGH}.0);`)
        .replace('gl_PointSize = size;', 'gl_PointSize = size * (0.6 + fract(position.z * 3.7) * 0.8);');
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (length(gl_PointCoord - 0.5) > 0.5) discard;');
    };
    this.points = new Points(g, material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 5;
  }
  /** Les flocons restent autour de ce que le joueur regarde. */
  follow(target: Vector3): void { this.center.value[0] = target.x; this.center.value[1] = target.z; }
}
