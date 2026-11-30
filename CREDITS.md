# Credits

Všetky 3D modely, ikony, piktogramy a zvuky v hre sú vlastné:

- **3D modely** (vlaky, zberače, trolejové vedenie, mosty, tunely, zvieratá, domy, rastliny) sú
  generované kódom v `src/render` z jednoduchých geometrických tvarov. Nepoužívajú sa žiadne
  externé modely ani textúry.
- **Piktogramy a ikona aplikácie** sú ručne písané SVG v `src/ui/icons.ts` a `scripts/icon.svg`.
- **Zvuky** sa syntetizujú za behu cez Web Audio API (`src/audio/audio.ts`); hra neobsahuje žiadne
  zvukové súbory. Hlásenia staníc si môže nahrať rodič, ukladajú sa len v zariadení.
- Súpravy metra sú vlastný dizajn. Farby (zelená, žltá, červená) sú inšpirované linkami pražského
  metra, bez log a bez kópie skutočných vozidiel.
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

Vývojové nástroje (TypeScript, ESLint, Prettier, Vitest, Playwright) sa do hry nebalia.
