#!/usr/bin/env node
/**
 * Records every English phrase of the game (src/audio/phrases.ts) as a small
 * mp3 clip in src/audio/voice/, with Kokoro-82M running offline on this Mac.
 *
 *   node scripts/generate-voice.mjs                     record phrases that have no clip yet
 *   node scripts/generate-voice.mjs --all               record everything again
 *   node scripts/generate-voice.mjs --all --voice bf_lily   ...in another voice
 *   node scripts/generate-voice.mjs "Open the doors!"   also record phrases the code does not have yet
 *   node scripts/generate-voice.mjs --check             only list phrases without a clip
 *   node scripts/generate-voice.mjs --prune             also delete clips of phrases the game no longer has
 *
 * Needs ffmpeg and, outside the repository, a folder METRO_TTS_DIR (default
 * ~/Downloads/metro-na-vylete/tts) with venv/ (kokoro-onnx, soundfile and,
 * for picking the clearest take, faster-whisper) and models/kokoro-v1.0.onnx +
 * models/voices-v1.0.bin. See README ("Anglický hlas").
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allPhrases, clipName } from '../src/audio/phrases.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'src/audio/voice');
const INFO = join(OUT, 'voice.json');
const TTS = process.env.METRO_TTS_DIR ?? join(homedir(), 'Downloads/metro-na-vylete/tts');

/** Kokoro voice, speaking speed (a little slower for small children) and accent. */
const DEFAULTS = { voice: 'bf_lily', speed: 0.9, lang: 'en-gb' };
/**
 * Text given to the voice when the written phrase comes out wrong. Kept
 * empty unless a recording needs help; the clip keeps the phrase's own name.
 */
const SAY = {};
/**
 * Phrases said by another Kokoro voice than the game's narrator: Santa's
 * deep, jolly "Ho ho ho!" (am_santa, also Apache-2.0, part of the same
 * voices-v1.0.bin).
 */
const OWN_VOICE = { 'Ho ho ho!': { voice: 'am_santa', lang: 'en-us', speed: 0.85 } };

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const optionValues = new Set(['--voice', '--speed'].map((n) => option(n, null)).filter(Boolean));
const extras = args.filter((a) => !a.startsWith('--') && !optionValues.has(a));

const info = existsSync(INFO) ? JSON.parse(readFileSync(INFO, 'utf8')) : { clips: {} };
/** What each clip says and how it was recorded, by clip name. */
const takes = new Map(Object.entries(info.clips));
const voice = option('--voice', flag('--all') ? DEFAULTS.voice : (info.voice ?? DEFAULTS.voice));
const speed = Number(option('--speed', flag('--all') ? DEFAULTS.speed : (info.speed ?? DEFAULTS.speed)));
if (info.voice && info.voice !== voice && !flag('--all')) {
  console.error(`Clips are in ${info.voice}; mixing in ${voice} needs --all (re-record everything).`);
  process.exit(1);
}

// Phrases of the game, extra ones from the command line and (unless pruning) earlier extras.
const earlier = flag('--prune') ? [] : [...takes.values()].map((t) => t.text);
const texts = [...new Set([...allPhrases(), ...extras, ...earlier])];
const names = new Map();
for (const text of texts) {
  const name = clipName(text);
  if (names.has(name) && names.get(name) !== text)
    throw new Error(`"${text}" and "${names.get(name)}" would share the clip ${name}.mp3`);
  names.set(name, text);
}
const clipPath = (text) => join(OUT, `${clipName(text)}.mp3`);
const todo = flag('--all') ? texts : texts.filter((t) => !existsSync(clipPath(t)));

if (flag('--check')) {
  for (const t of todo) console.warn(`missing: ${t}`);
  process.exit(todo.length ? 1 : 0);
}

/** Delete clips nobody says any more (with --prune) and list the clips in voice.json. */
function finish() {
  for (const file of readdirSync(OUT).filter((f) => f.endsWith('.mp3')))
    if (!names.has(file.slice(0, -4))) {
      rmSync(join(OUT, file));
      console.warn(`removed ${file}`);
    }
  const clips = Object.fromEntries(
    texts
      .filter((t) => existsSync(clipPath(t)))
      .map((t) => [clipName(t), takes.get(clipName(t)) ?? { text: t }])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const model = 'Kokoro-82M v1.0 (Apache-2.0), kokoro-onnx';
  writeFileSync(INFO, `${JSON.stringify({ model, voice, speed, clips }, null, 2)}\n`);
  const bytes = Object.keys(clips).reduce((sum, n) => sum + statSync(join(OUT, `${n}.mp3`)).size, 0);
  console.warn(`${Object.keys(clips).length} clips, ${(bytes / 1024).toFixed(0)} KB in src/audio/voice/.`);
}

if (!todo.length) {
  console.warn(`All ${texts.length} phrases have a clip.`);
  finish();
  process.exit(0);
}

const python = join(TTS, 'venv/bin/python');
const model = join(TTS, 'models/kokoro-v1.0.onnx');
const voices = join(TTS, 'models/voices-v1.0.bin');
for (const need of [python, model, voices])
  if (!existsSync(need)) {
    console.error(`Missing ${need}. Set up the voice tools first (README, section "Hlas").`);
    process.exit(1);
  }

// A local Whisper picks the clearest of a few takes when faster-whisper is installed.
const judge = !flag('--no-judge') && spawnSync(python, ['-c', 'import faster_whisper']).status === 0;
if (!judge) console.warn('No faster-whisper in the venv: plain takes, not checked by ear.');

const tmp = mkdtempSync(join(tmpdir(), 'metro-voice-'));
try {
  const items = todo.map((text) => ({
    text,
    ...(SAY[text] ? { say: SAY[text] } : {}),
    ...(OWN_VOICE[text] ?? {}),
    wav: join(tmp, `${clipName(text)}.wav`),
  }));
  const job = join(tmp, 'job.json');
  const report = join(tmp, 'report.json');
  const whisper = judge ? join(TTS, 'whisper') : undefined;
  writeFileSync(
    job,
    JSON.stringify({ model, voices, voice, speed, lang: DEFAULTS.lang, whisper, report, items }),
  );
  console.warn(
    `Recording ${items.length} phrase(s) with Kokoro ${voice} (Santa: am_santa), speed ${speed}...`,
  );
  execFileSync(python, [join(ROOT, 'scripts/voice/kokoro_tts.py'), job], { stdio: 'inherit' });
  // Small mono mp3 that Safari on iOS decodes reliably; no tags, same bytes every time.
  for (const { text, wav } of items)
    execFileSync('ffmpeg', [
      ...['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', '24000'],
      ...['-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', '-id3v2_version', '0'],
      ...['-fflags', '+bitexact', '-flags:a', '+bitexact', clipPath(text)],
    ]);
  const chosen = JSON.parse(readFileSync(report, 'utf8'));
  for (const { text } of items)
    takes.set(clipName(text), {
      text,
      ...(OWN_VOICE[text] ? { voice: OWN_VOICE[text].voice } : {}),
      ...chosen[text],
    });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

finish();
