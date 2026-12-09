# GMK oktatói portrégeneráló

Cím: https://gerilla2027.douplademo.com/kepgenerator/ · a jelszót Attilától kérd

Feltöltesz egy fotót, a Gemini (Nano Banana) képmodell sötét öltönybe és fehér ingbe (férfi) vagy fekete blézerbe és fehér blúzba (nő) öltözteti, világosszürke stúdióháttér elé. A böngésző ezután levágja a hátteret, és letölthetővé teszi:

| Fájl | Méret | Mire |
|---|---|---|
| `nev.webp`, `nev.png` | 800×1000, átlátszó | fő oktatói kép |
| `nev-sq.webp`, `nev-sq.png` | 360×360, átlátszó | kártyák |
| `nev-szurke.jpg`, `nev-szurke-sq.jpg` | 800×1000 és 360×360, szürke háttér | ha a kivágás a haj körül nem szép |

## Költség
- Generálás: kb. 0,039 USD (≈ 13 Ft) képenként a `gemini-2.5-flash-image` modellel.
- Háttér eltávolítása: 0 Ft, a felhasználó gépén fut (MODNet, transformers.js).
- Cloudflare Worker: ingyenes csomag (napi 100 000 kérés). A Worker nem bontja ki a képadatot, így az ingyenes CPU-keretbe is belefér.

## Beállítás (egyszeri, kb. 10 perc)

1. **Gemini API-kulcs:** https://aistudio.google.com/apikey → Create API key. A képgeneráláshoz fizetős (billing) projekt kell. Érdemes a Google Cloud Billingben költségriasztást (budget alert) is beállítani, pl. havi 10 USD-ra.
2. **Cloudflare Worker:** https://dash.cloudflare.com → Workers & Pages → Create → Create Worker → név: `gmk-portre` → Deploy → Edit code. A `worker.js` teljes tartalmát másold be, majd Deploy.
3. **Változók:** a Worker → Settings → Variables and Secrets:
   - `GEMINI_API_KEY` – típus: Secret – az 1. pont kulcsa
   - `PASSWORD` – típus: Secret – az eszköz jelszava
   - (nem kötelező) `MODEL` – Text – pl. `gemini-3-pro-image-preview` (Nano Banana Pro, jobb, de kb. 0,134 USD/kép)
4. **Bekötés:** másold ki a Worker címét (pl. `https://gmk-portre.valami.workers.dev`), és írd be a `config.js` `workerUrl` mezőjébe. Commit, push, és 1–2 perc múlva él.

Az API-kulcs csak a Workerben van. A jelszót a Worker is ellenőrzi, és csak a gerilla2027.douplademo.com oldalról fogad kérést, így a kulcsot más nem tudja elkölteni.

## Megjegyzések
- A `gemini-2.5-flash-image` modellt a Google 2027 tavaszán kivezeti. Ha megszűnik, a `MODEL` változóban kell újabbra cserélni, a kódhoz nem kell nyúlni.
- A generált arc a modell munkája. Kiadás előtt mindig nézze meg valaki, aki ismeri az oktatót, és kérjék el az oktató hozzájárulását.
