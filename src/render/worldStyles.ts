import type { WorldId } from '../core/types';
import type { BridgeStyle, StationStyle, TunnelStyle, ViaductStyle } from './structures';

export interface WorldStyle {
  bridge: BridgeStyle;
  tunnel: TunnelStyle;
  station: StationStyle;
  viaduct: ViaductStyle;
}

const TUNNEL_ROCK: TunnelStyle = {
  lining: 0x8d8f93,
  rock: 0x7f776c,
  rockDark: 0x736c66,
  cap: null,
  portal: 0xa59c90,
};

/** Colours of the structures in each world. */
export const WORLD_STYLE: Record<WorldId, WorldStyle> = {
  meadow: {
    bridge: { steel: 0xc0392b, pier: 0xa7a29a },
    tunnel: { ...TUNNEL_ROCK, cap: 0x5f9e45 },
    station: { platform: 0xc9c4ba, roof: 0xb5442f, column: 0x6b4a32, wall: 0xf2e6d0 },
    viaduct: { stone: 0xa7a29a, arch: 0x948e85, parapet: 0xb8b2a8 },
  },
  mountains: {
    bridge: { steel: 0x5a6270, pier: 0x9aa3ad },
    tunnel: { lining: 0x8d8f93, rock: 0x8c8580, rockDark: 0x736c66, cap: 0xf4f7fa, portal: 0xa59c90 },
    station: { platform: 0xb8bcc2, roof: 0x7a5236, column: 0x5a3a24, wall: 0x9a6a42 },
    viaduct: { stone: 0x9aa3ad, arch: 0x8a929c, parapet: 0xb7bec6 },
  },
  sea: {
    bridge: { steel: 0x2e86de, pier: 0xd9cfb8 },
    tunnel: { ...TUNNEL_ROCK, rock: 0xc9b48a, rockDark: 0xb8a078, cap: null, portal: 0xe6dcc6 },
    station: { platform: 0xe6dcc6, roof: 0x2e86de, column: 0xf7f9fb, wall: 0xf7f9fb },
    viaduct: { stone: 0xe6dcc6, arch: 0xd9cfb8, parapet: 0xf7f9fb },
  },
  city: {
    bridge: { steel: 0x4a5568, pier: 0x6b7380 },
    tunnel: { lining: 0x9a9fa8, rock: 0x6b7380, rockDark: 0x5a6270, cap: 0x3f7a35, portal: 0x8d949c },
    station: { platform: 0x9a9fa8, roof: 0x2b313b, column: 0x8d949c, wall: 0x5b6a85 },
    viaduct: { stone: 0x8d949c, arch: 0x7a828c, parapet: 0x9aa3ad },
  },
  desert: {
    bridge: { steel: 0x9a6b3f, pier: 0xd9b06a },
    tunnel: { ...TUNNEL_ROCK, rock: 0xc0703f, rockDark: 0xa85f34, cap: null, portal: 0xd9a46a },
    station: { platform: 0xe0c89a, roof: 0xc0703f, column: 0x8a5a36, wall: 0xf0dcb0 },
    viaduct: { stone: 0xd9a46a, arch: 0xc8925a, parapet: 0xe6b87a },
  },
  jungle: {
    bridge: { steel: 0x2f7d6d, pier: 0x8a8f86 },
    tunnel: { ...TUNNEL_ROCK, rock: 0x6f7a62, rockDark: 0x5f6a55, cap: 0x2f7a35, portal: 0x8a8f86 },
    station: { platform: 0xb0a98f, roof: 0x5a3a24, column: 0x6b4a2a, wall: 0x9a7a52 },
    viaduct: { stone: 0x8a8f86, arch: 0x7a8076, parapet: 0x9aa094 },
  },
  harbor: {
    bridge: { steel: 0xf39c12, pier: 0x9aa1a8 },
    tunnel: { ...TUNNEL_ROCK, rock: 0x7f868e, rockDark: 0x6b7380, portal: 0x9aa1a8 },
    station: { platform: 0xa9afb6, roof: 0xd8342b, column: 0x5a6270, wall: 0xc9ced6 },
    viaduct: { stone: 0x9aa1a8, arch: 0x8a929c, parapet: 0xb7bec6 },
  },
  rainbow: {
    bridge: { steel: 0x2e86de, pier: 0xa7a29a },
    tunnel: { ...TUNNEL_ROCK, cap: 0x6aa84f },
    station: { platform: 0xc9c4ba, roof: 0x8e44ad, column: 0xf7f9fb, wall: 0xf2e6d0 },
    viaduct: { stone: 0xa7a29a, arch: 0x948e85, parapet: 0xb8b2a8 },
  },
  // Red and white like a candy cane; the tunnels are giant presents (see buildPresentTunnel).
  christmas: {
    bridge: { steel: 0xd8342b, pier: 0xe8eef5 },
    tunnel: {
      lining: 0x8d8f93,
      rock: 0xd8342b,
      rockDark: 0x1f8a4c,
      cap: 0xf2c230,
      portal: 0xf7f9fb,
      present: true,
    },
    station: { platform: 0xd9dee5, roof: 0xd8342b, column: 0xf7f9fb, wall: 0x7a4a2a },
    viaduct: { stone: 0xd9dee5, arch: 0xc9cfd8, parapet: 0xf7f9fb },
  },
};
