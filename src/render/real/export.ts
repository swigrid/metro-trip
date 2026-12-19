/*
 * The realistic look's own 3D models as glTF binary files (GLB), for the
 * Unity version of the game (docs/ukazka-krajina.md). The game builds them in
 * code at run time; this builds the same ones once and writes them out, with
 * their colours in the vertices and what they are made of (stone, planks...)
 * in a vertex attribute `_MAT` (see scenery.ts's M). Run by
 * scripts/real-export.mjs through the dev server (it needs a canvas for the
 * needles' texture); not part of the game.
 */
import { Group, Mesh, MeshStandardMaterial } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Rng } from '../../core/rng';
import { GeoBuilder } from '../kit';
import { TrainModel } from '../train';
import { TRAIN_SETS } from '../trainSets';
import type { MetroSet } from '../trainSets';
import { branchTexture, farGeometry, spruceGeometry } from './forest';
import { materialOf } from './scenery';
import { adobe, chalet, church, waterTower } from './village';

function fromBuilder(name: string, fn: (b: GeoBuilder) => void): Group {
  GeoBuilder.materials = materialOf;
  const b = new GeoBuilder();
  fn(b);
  const geo = b.build()!;
  // glTF keeps custom vertex data under a name starting with an underscore.
  geo.setAttribute('_mat', geo.getAttribute('mat'));
  geo.deleteAttribute('mat');
  const g = new Group();
  g.name = name;
  g.add(new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
  return g;
}

export async function exportModels(): Promise<Record<string, ArrayBuffer>> {
  const models: Record<string, Group> = {};
  const tree = new Group();
  tree.name = 'smrek';
  const tex = branchTexture();
  tree.add(
    new Mesh(
      spruceGeometry(),
      new MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.36, side: 2, roughness: 0.9 }),
    ),
  );
  models.smrek = tree;
  const far = new Group();
  far.name = 'smrek-z-dialky';
  far.add(new Mesh(farGeometry(), new MeshStandardMaterial({ vertexColors: true, color: 0x3f5a38 })));
  models['smrek-z-dialky'] = far;
  models.chalupa = fromBuilder('chalupa', (b) => chalet(b, new Rng(4), 0.4));
  models.kostol = fromBuilder('kostol', (b) => church(b, 0.4));
  models['hlineny-dom'] = fromBuilder('hlineny-dom', (b) => adobe(b, new Rng(9), 0.3));
  models['vodna-veza'] = fromBuilder('vodna-veza', (b) => waterTower(b, 0.3));
  const metro = TRAIN_SETS.find((t) => t.kind === 'metro') as MetroSet;
  const train = new TrainModel(metro);
  const car = train.cars[0]!.group;
  car.name = 'metro-celo';
  models['metro-celo'] = car;
  const out: Record<string, ArrayBuffer> = {};
  const exporter = new GLTFExporter();
  for (const [name, obj] of Object.entries(models))
    out[name] = (await exporter.parseAsync(obj, { binary: true, onlyVisible: true })) as ArrayBuffer;
  return out;
}
