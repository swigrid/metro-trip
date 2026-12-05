/*
 * Album stickers stuck on a train in the workshop: each one a small square
 * on the side of a car, drawn from the sticker's picture onto a canvas once
 * and shared by every train that wears it.
 */
import { CanvasTexture, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { StickerId } from '../core/album';
import { STICKER_ART } from '../ui/stickers';

const materials = new Map<StickerId, MeshLambertMaterial>();
/** One square for every sticker on every train. */
export const DECAL_GEO = new PlaneGeometry(0.78, 0.78);
DECAL_GEO.userData.shared = true;

/** The material of a sticker: its picture on white with rounded corners (drawn when it is first needed). */
export function decalMaterial(id: StickerId): MeshLambertMaterial | null {
  const have = materials.get(id);
  if (have) return have;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(4, 4, 120, 120, 22);
  g.fill();
  g.fillStyle = '#e3f1fb';
  g.beginPath();
  g.roundRect(12, 12, 104, 104, 16);
  g.fill();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    g.drawImage(img, 18, 18, 92, 92);
    tex.needsUpdate = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(STICKER_ART[id].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" '))}`;
  const mat = new MeshLambertMaterial({ map: tex });
  materials.set(id, mat);
  return mat;
}
