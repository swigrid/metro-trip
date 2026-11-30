import { Color, Vector4, type Material } from 'three';
import { FIELD_MAX_POINTS, FIELD_SOFT, worldSlot, type FieldPoint } from '../core/groundField';
import { ALL_WORLDS } from '../core/types';
import { WORLDS } from '../core/worlds';

/**
 * Colours the endless ground plane by the world each place belongs to (see
 * core/groundField.ts), per vertex in the shader, so the land has a border in
 * space instead of changing colour everywhere at once. Cheap: a few thousand
 * vertices times at most `FIELD_MAX_POINTS` distances, and nothing per pixel.
 */
export class GroundField {
  private readonly points = Array.from({ length: FIELD_MAX_POINTS }, () => new Vector4());
  private readonly count = { value: 0 };
  private readonly colors = ALL_WORLDS.map((w) => {
    const g = WORLDS[w].env.ground;
    return new Color().setRGB(g.r, g.g, g.b, 'srgb');
  });

  /** Hook the field into the ground material (its own colour becomes a plain multiplier). */
  apply(material: Material & { color: Color }): void {
    material.color.setHex(0xffffff);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uGF = { value: this.points };
      shader.uniforms.uGFCount = this.count;
      shader.uniforms.uGFCol = { value: this.colors };
      const n = ALL_WORLDS.length;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          #define GF_N ${FIELD_MAX_POINTS}
          #define GF_W ${n}
          uniform vec4 uGF[GF_N];
          uniform int uGFCount;
          uniform vec3 uGFCol[GF_W];
          varying vec3 vGF;`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          {
            vec2 q = (modelMatrix * vec4(transformed, 1.0)).xz;
            float d[GF_W];
            for (int k = 0; k < GF_W; k++) d[k] = 1e6;
            for (int i = 0; i < GF_N; i++) {
              if (i >= uGFCount) break;
              vec4 p = uGF[i];
              int k = int(p.z + 0.5);
              d[k] = min(d[k], distance(q, p.xy) + p.w);
            }
            float dm = 1e6;
            for (int k = 0; k < GF_W; k++) dm = min(dm, d[k]);
            vec3 c = vec3(0.0);
            float ws = 0.0;
            for (int k = 0; k < GF_W; k++) {
              float w = d[k] > 9e5 ? 0.0 : exp(-(d[k] - dm) / ${FIELD_SOFT.toFixed(1)});
              c += w * uGFCol[k];
              ws += w;
            }
            vGF = ws > 0.0 ? c / ws : uGFCol[0];
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGF;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGF;');
    };
    material.needsUpdate = true;
  }

  /** The points for this frame (nearest first when there are too many). */
  update(points: readonly FieldPoint[]): void {
    const n = Math.min(points.length, FIELD_MAX_POINTS);
    for (let i = 0; i < n; i++) {
      const p = points[i]!;
      this.points[i]!.set(p.x, p.z, worldSlot(p.world), p.penalty);
    }
    this.count.value = n;
  }
}
