/*
 * The trains in the realistic look (landscape preview): the same cars, doors
 * and pantographs as the game's own (same sizes, so stations and cameras work
 * as before), in materials that read as a real train: lacquered paint with
 * the sky's reflections, dark glass, steel bogies and roof gear, ceramic
 * insulators, a pantograph of thin steel tubes.
 */
import {
  CylinderGeometry,
  ExtrudeGeometry,
  MeshStandardMaterial,
  Shape,
  type BufferGeometry,
} from 'three';
import { REAL_ON } from './flags';

/** Shared by every realistic train (never disposed). */
export const TRAIN_MAT = REAL_ON
  ? {
      /** Car bodies: their colours are in the vertices. */
      paint: new MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.3 }),
      /** Bogies, underframe and roof gear. */
      steel: new MeshStandardMaterial({ color: 0x8e959d, metalness: 0.85, roughness: 0.38 }),
      dark: new MeshStandardMaterial({ color: 0x2c3037, metalness: 0.5, roughness: 0.55 }),
    }
  : null;

/** The window material: dark glass that mirrors the sky, lit from inside at night. */
export function glassMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: 0x101923,
    metalness: 0.15,
    roughness: 0.06,
    emissive: 0xffd98a,
    emissiveIntensity: 0,
  });
}

/** A window pane with rounded corners, `w` x `h`, a thin slab facing +z. */
export function roundedPane(w: number, h: number, r = 0.12, depth = 0.03): BufferGeometry {
  const s = new Shape();
  const x0 = -w / 2;
  const y0 = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  s.moveTo(x0 + rr, y0);
  s.lineTo(x0 + w - rr, y0);
  s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + rr);
  s.lineTo(x0 + w, y0 + h - rr);
  s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - rr, y0 + h);
  s.lineTo(x0 + rr, y0 + h);
  s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - rr);
  s.lineTo(x0, y0 + rr);
  s.quadraticCurveTo(x0, y0, x0 + rr, y0);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A round unit tube along +y from 0 to 1 (the pantograph's arms). */
export function unitTube(): BufferGeometry {
  const g = new CylinderGeometry(0.5, 0.5, 1, 8);
  g.translate(0, 0.5, 0);
  return g;
}
