# Credits

Všetky 3D modely, ikony, piktogramy a zvuky v hre sú vlastné:

- **3D modely** (vlaky, zberače, trolejové vedenie, mosty, tunely, zvieratá, domy, rastliny) sú
  generované kódom v `src/render` z jednoduchých geometrických tvarov. Nepoužívajú sa žiadne
  externé modely ani textúry.
- **Piktogramy a ikona aplikácie** sú ručne písané SVG v `src/ui/icons.ts` a `scripts/icon.svg`, nálepky
  albumu v `src/ui/stickers.ts`.
- **Zvuky** sa syntetizujú za behu cez Web Audio API (`src/audio/audio.ts`). Jediné zvukové súbory sú
  anglické slová (nižšie). Hlásenia staníc si môže nahrať rodič, ukladajú sa len v zariadení.
- **Anglické slová** (`src/audio/voice/*.mp3`) sme vygenerovali sami offline modelom
  [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 od hexgrad, hlas `bf_lily`. Model aj jeho
  hlasy majú licenciu [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0), ktorá šírenie vygenerovaného
  zvuku nijako neobmedzuje. Model sa do hry nebalí, je len v nástrojoch na generovanie.
- Súpravy metra sú vlastný dizajn. Farby (zelená, žltá, červená) sú inšpirované linkami pražského
  metra, bez log a bez kópie skutočných vozidiel.
- Veci hľadačky (traktor, orol, delfín, vrtuľník, džíp, slon, hydroplán, motýľ), návestidlá, veci na vlastnú
  stanicu (lavička, kvety, lampa, strom, mačka, pes) a kresby dielne sú vlastný dizajn z jednoduchých tvarov.
- Zvláštne súpravy z albumu (stará električka, snežný pluh, nočný vlak, dúhový vlak a štyri parné vlaky) sú
  vlastný dizajn z jednoduchých tvarov, bez kópie skutočných vozidiel.
- Parné vlaky (rušne, tendre a vozne) sú vlastný hračkársky dizajn z jednoduchých tvarov, bez kópie
  skutočných rušňov či postavičiek. Ich dym a para sú obláčiky generované kódom.
- Klaksóny metra, parné píšťaly a čuchtanie parných vlakov sú tiež syntetizované cez Web Audio API,
  bez nahrávok.

## Knižnice

| Knižnica                                             | Licencia | Použitie                       |
| ---------------------------------------------------- | -------- | ------------------------------ |
| [three.js](https://threejs.org)                      | MIT      | 3D vykresľovanie               |
| [Vite](https://vite.dev)                             | MIT      | build                          |
| [vite-plugin-pwa](https://vite-pwa-org.netlify.app)  | MIT      | manifest a service worker      |
| [Workbox](https://developer.chrome.com/docs/workbox) | MIT      | offline cache (service worker) |

Vývojové nástroje (TypeScript, ESLint, Prettier, Vitest, Playwright) sa do hry nebalia. Na nahratie
anglických slov (`scripts/generate-voice.mjs`, mimo hry a mimo repa) slúžia
[kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT), [eSpeak NG](https://github.com/espeak-ng/espeak-ng)
(GPL-3.0, prevod textu na hlásky), [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (MIT) s modelom
Whisper small.en (MIT) na výber najzrozumiteľnejšieho podania a [FFmpeg](https://ffmpeg.org) (LGPL/GPL) na mp3.
