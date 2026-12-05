import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allPhrases, clipName } from '../src/audio/phrases';

const DIR = new URL('../src/audio/voice/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.mp3'));
const info = JSON.parse(readFileSync(new URL('voice.json', DIR), 'utf8')) as {
  model: string;
  voice: string;
  speed: number;
  clips: Record<string, { text: string; say?: string; speed?: number; heard?: string }>;
};

describe('recorded English words', () => {
  it('every phrase the game can say has its own clip', () => {
    const missing = allPhrases().filter((t) => !files.includes(`${clipName(t)}.mp3`));
    expect(missing).toEqual([]);
  });

  it('has no clips of phrases the game no longer says (npm run voice -- --prune)', () => {
    const wanted = new Set(allPhrases().map(clipName));
    expect(files.map((f) => f.slice(0, -4)).filter((n) => !wanted.has(n))).toEqual([]);
  });

  it('no two phrases would share a clip', () => {
    const names = allPhrases().map(clipName);
    expect(new Set(names).size).toBe(names.length);
    expect(clipName("Let's go!")).toBe('lets-go');
    expect(clipName('Straight on!')).toBe('straight-on');
  });

  it('has the door phrases for the station ready', () => {
    for (const t of ['Open the doors!', 'Close the doors!', 'Doors opening', 'Doors closing'])
      expect(files, t).toContain(`${clipName(t)}.mp3`);
  });

  it('voice.json says what every clip contains and which voice recorded it', () => {
    expect(Object.keys(info.clips).sort()).toEqual(files.map((f) => f.slice(0, -4)).sort());
    for (const [name, take] of Object.entries(info.clips)) expect(clipName(take.text)).toBe(name);
    expect(info.model).toContain('Kokoro-82M');
    // A British English woman's voice.
    expect(info.voice).toMatch(/^bf_/);
  });

  it('clips are small mp3 files without tags, all together well under a megabyte', () => {
    let total = 0;
    for (const f of files) {
      const bytes = readFileSync(new URL(f, DIR));
      total += statSync(new URL(f, DIR)).size;
      expect(bytes.length, f).toBeGreaterThan(1000);
      expect(bytes.length, f).toBeLessThan(20_000);
      // MPEG audio frame sync right at the start: no ID3 tag in front.
      expect(bytes[0], f).toBe(0xff);
      expect(bytes[1]! & 0xe0, f).toBe(0xe0);
    }
    expect(total).toBeLessThan(950_000);
  });
});
