# Odpovede do App Store Connect

Návrh odpovedí pre Romana. Predajca je **DBest, s. r. o.** (rozhodnutie 13. 12. 2026). Overené podľa kódu verzie s
Capacitorom (krok 1).

## Aplikácia

| Pole                       | Hodnota                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| Platformy                  | iOS (iPhone a iPad); iPad aplikácia na Macoch s Apple silicon: zapnuté; Apple Vision Pro: vypnuté |
| Bundle ID                  | `com.swigrid.metrotrip`                                                                           |
| SKU                        | `metro-trip-ios`                                                                                  |
| Hlavný jazyk               | English (U.K.)                                                                                    |
| Lokalizácie                | slovenčina, čeština (texty v `store/metadata/`)                                                   |
| Kategória                  | Games, podkategórie Kids a Family; **Kids Category: 5 and Under**                                 |
| Cena                       | 3,99 € (cenová úroveň pre EUR), bez nákupov v aplikácii                                           |
| Krajiny                    | všetky okrem pevninskej Číny                                                                      |
| Rodinné zdieľanie          | platené aplikácie sa zdieľajú automaticky                                                         |
| URL podpory                | <https://swigrid.github.io/metro/support/>                                                        |
| URL zásad ochrany súkromia | <https://swigrid.github.io/metro/privacy/>                                                        |
| Copyright                  | 2026 DBest, s. r. o.                                                                              |

## Predajca a kontakt

- **Predajca** (zobrazí sa v App Store; Apple ho berie z D-U-N-S firmy): DBest, s. r. o.
- **Sídlo:** Úžiny 7468/3, 831 06 Bratislava, Slovenská republika. **IČO:** 47 665 327.
- **Kontaktný e-mail** (podpora, zásady, DSA): dbest@autolog.pro.
- **Telefón:** Roman ho nechce zverejniť, preto ho nikde v textoch, na webe ani v aplikácii nie je. Apple však pri
  vyhlásení obchodníka podľa DSA vyžaduje od organizácie telefón, overí ho a v EÚ ho zverejní na stránke aplikácie
  ([Apple](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements)).
  O tom, aké číslo tam bude, rozhodne a vyplní ho Roman.
- **Kontakt pre App Review** (meno, e-mail a telefón) vidí len Apple, nezverejňuje sa; vyplní ho Roman.

## App Privacy (údaje o ochrane súkromia)

- **Do you or your third-party partners collect data from this app?** → **No, we do not collect data from this app.**
- Výsledok na stránke obchodu: „Data Not Collected“.
- Dôvod: aplikácia nemá sieť, účty, analytiku ani reklamy. Postup ostáva v zariadení a v iCloude používateľa (k nemu
  nemáme prístup, Apple to nepovažuje za zber vývojárom). Nahrávky z mikrofónu ostávajú v zariadení.
- Manifest súkromia je v `ios/App/App/PrivacyInfo.xcprivacy` (žiadne sledovanie, žiadne zbierané údaje, UserDefaults
  s dôvodom `CA92.1`).

## Vekové hodnotenie (nový dotazník)

Všetky odpovede **None / No**:

- násilie (aj kreslené), strach a hrôza, vulgárnosť, sexualita, nahota, alkohol, tabak a drogy, hazard, súťaže;
- lekárske informácie, zdravie;
- obsah od používateľov, komunikácia (chat), reklamy: nie;
- neobmedzený prístup na web: nie;
- rodičovské ovládanie: áno, rodičovské menu za úlohou pre dospelého (ak sa dotazník pýta na „In-App Controls“).

Očakávané hodnotenie: **4+**.

## Exportná zhoda

`ITSAppUsesNonExemptEncryption = NO` je v `Info.plist`, takže App Store Connect sa na šifrovanie nepýta a netreba
žiadne dokumenty. Aplikácia nepoužíva sieť ani šifrovanie.

## Schopnosti a oprávnenia

- **iCloud (Key-Value Storage):** zapnúť pre App ID `com.swigrid.metrotrip` (Xcode to pri automatickom podpisovaní
  spraví sám podľa `ios/App/App/App.entitlements`).
- **Mikrofón:** popis v angličtine, slovenčine a češtine (`Info.plist` a `*.lproj/InfoPlist.strings`).
- Žiadne iné oprávnenia (poloha, fotky, kontakty, notifikácie, sledovanie) ani režimy na pozadí.

## Zábery

V `store/screenshots/`:

- `iphone-6.3/`: 2622 × 1206 (iPhone s Dynamic Island, stredný displej), na šírku;
- `ipad-13/`: 2752 × 2064 (iPad 13"), na šírku.

Ak je rozhranie rovnaké, App Store Connect ich zmenší pre menšie zariadenia.
