/**
 * The test browser has no voices, so a stand-in for `speechSynthesis`
 * records what the game asks it to say (in `window.__speech`).
 */
export interface Said {
  text: string;
  at: number;
  rate: number;
  volume: number;
  voice: string | undefined;
}

export function fakeSpeech(): void {
  type U = {
    text: string;
    voice: { name: string } | null;
    rate: number;
    volume: number;
    onend: (() => void) | null;
    onerror: ((e: unknown) => void) | null;
  };
  const said: Said[] = [];
  const events: string[] = [];
  let current: U | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const voices = [
    { name: 'Laura', lang: 'sk-SK', voiceURI: 'sk', localService: true, default: true },
    { name: 'Google UK English Male', lang: 'en-GB', voiceURI: 'g', localService: false, default: false },
    { name: 'Daniel', lang: 'en-GB', voiceURI: 'compact.Daniel', localService: true, default: false },
  ];
  class Utterance {
    voice = null;
    lang = '';
    rate = 1;
    pitch = 1;
    volume = 1;
    onend = null;
    onerror = null;
    constructor(public text: string) {}
  }
  const synth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => voices,
    addEventListener: () => undefined,
    resume: () => undefined,
    speak(u: U) {
      // The silent phrase that unlocks speech on iOS.
      if (u.volume === 0) return void events.push('unlock');
      said.push({
        text: u.text,
        at: performance.now(),
        rate: u.rate,
        volume: u.volume,
        voice: u.voice?.name,
      });
      current = u;
      synth.speaking = true;
      clearTimeout(timer);
      timer = setTimeout(
        () => {
          synth.speaking = false;
          current = null;
          u.onend?.();
        },
        400 + u.text.length * 60,
      );
    },
    cancel() {
      events.push('cancel');
      clearTimeout(timer);
      const u = current;
      current = null;
      synth.speaking = false;
      u?.onerror?.({ error: 'interrupted' });
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    value: Utterance,
    configurable: true,
    writable: true,
  });
  (window as unknown as { __speech: unknown }).__speech = { said, events };
}
