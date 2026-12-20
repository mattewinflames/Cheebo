# Registro di sviluppo — Cheebo

Cronologia delle modifiche, **dalla più recente alla più vecchia**.
Il contesto architetturale sta nel `README.md`; lo stato di avanzamento in `CHEEBO-RIPRENDI-QUI.md`.

## Come si scrive una voce

````
### #ID — Titolo breve all'infinito o al sostantivo
**Tipo:** fix | feature | refactor | doc · **Stato:** ✅ fatto | ⚠️ parziale
**File:** `percorso/file.ts`, `altro/file.tsx`
**Verifica:** tsc ✓ · test 14/14 ✓ · build ✓

Cosa cambia, in una o due frasi.

**Perché:** la ragione, non la descrizione del diff. Serve al te di fra sei mesi.
**Nota:** rischi, debiti, cose lasciate a metà. (facoltativo)
````

Regole: una voce per modifica coerente (non per file toccato). `#ID` rimanda a
`ISSUES.md`. Il "perché" è la parte che conta — il "cosa" si legge dal diff.

---

## Aperte / da fare

| ID | Priorità | Cosa |
|---|---|---|
| ~~**#14**~~ | ✅ Fatto | Integrare il checkout Stripe. → Backbone lato server in **#40** (Checkout ospitato + hold con scadenza + webhook), cutover client + incasso reale in **#41**. L'ordine online nasce ora solo dal webhook a pagamento confermato. Resta **#15** per la parte fiscale (POS-RT). |
| **#15** | 🔴 Legale | Collegare il POS virtuale (Stripe) al Registratore Telematico sul portale Fatture e Corrispettivi. Obbligo dal 01/01/2026, sanzioni 1.000–4.000 € + sospensione. Da fare all'attivazione di #14. |
| **#16** | 🟠 Modello | `CAP = 13` è una costante in `dispatch.ts`: renderla manopola per servizio, editabile da admin. Serve a dosare quanta piastra impegnare in anticipo rispetto al banco — oggi le prenotazioni possono impegnarla tutta. |
| **#17** | 🟡 Attesa dati | Rimozione ingredienti ("senza cipolla"): lista **per panino**, in attesa dal cliente. Campo per voce editabile da admin, poi UI su Prenotazioni **e** Cassa. Non tocca patty né prezzo. |
| **#18** | 🟡 Prodotto | Cassa: extra non gestiti nel percorso rapido (incidono sul totale, non sui patty). Confermare col cliente se servono. |
| ~~#19~~ | ✅ fatto | ~~Rimuovere `PrenotazioniOld.tsx`~~ — fatto con #32. Resta da valutare il code-splitting: bundle ~760 kB. |
| **#20** | 🔵 Materiali | Allineare demo HTML e PDF alla regola #8/#9 (mostrano ancora "tutti i panini sulla piastra"). |
| **#25** | 🟡 Debito | `xlsx` è fermo alla 0.18.5 su npm (pacchetto non più mantenuto lì) e `npm audit` segnala 2 CVE **high**. Non sfruttabili oggi: si attivano nel **parsing** di file, mentre Cheebo scrive soltanto. ⚠️ La valutazione cambia se un domani si aggiunge l'**importazione** di file Excel: in quel caso passare prima alla versione da `cdn.sheetjs.com` via `overrides`. ExcelJS valutato e scartato (97 pacchetti, 23 MB, comunque non pulito). |
| **#26** | 🔵 Prodotto | Riepilogo di giornata stampabile (HTML → PDF da browser) per l'archivio di fine serata, complementare all'export #23. Proposto, non realizzato. |
| ~~**#30**~~ | ✅ Fatto | Spostare la prenotazione lato server per garantire che i contatori della piastra crescano soltanto. → Endpoint server in **#40**; reso effettivo in **#41** quando il client ha smesso di scrivere e le regole si sono chiuse (sessions/orders → `isAdmin()`). Il cliente non tocca più i contatori. |
| ~~#31~~ | ✅ fatto | ~~Attivare l'enforcement di App Check~~ — fatto il 24/07, vedi #35. |
| **#36** | 🟡 Prodotto | Campi `ingredients` e `swaps` non presenti nell'editor admin: oggi si manutengono solo dal seed. Il cliente non può aggiungere un panino nuovo completo in autonomia. |
| **#37** | 🟡 Prodotto | Gli extra (jalapenos, pickles, bacon…) sono ancora una costante in `menu.ts`: sono l'ultimo pezzo del menù non gestibile dal pannello. |
| **#42** | 🟠 Robustezza | Rilascio degli hold self-healing: oggi dipende solo dal webhook `checkout.session.expired`. Aggiungere lo sweep degli scaduti in `create-booking` (o un cron Vercel) — richiede indice composito `holds(serviceKey, expiresAt)`. Serve anche a gestire il "pagato dopo il rilascio" (ricollocare lo slot nel webhook, campo `ricollocare` già predisposto) se un domani `HOLD_MINUTES` scende sotto i 30'. |
| **#43** | 🟡 Prodotto | Rimborsi: `charge.refunded` è accettato dal webhook ma ignorato. Decidere se marcare l'ordine come rimborsato e se/quando liberare lo slot (il cibo potrebbe essere già in produzione). |
| **#27** | 🟠 Processo | `git init`: il progetto non è sotto controllo di versione. Il registro racconta le modifiche, git le **conserva** — sono due cose diverse. Prerequisito perché la skill `registro` possa lavorare sul diff invece che sulla memoria di sessione. |

---

## 2026-11-17

### #82 — Importi con il punto delle migliaia
**Tipo:** UI · **Stato:** ✅ fatto
**File:** `src/lib/menu.ts` (`euro`, `migliaia`), `src/pages/AdminCassa.tsx` (asse del grafico), `src/lib/euro.test.ts` (nuovo)
**Verifica:** tsc app/api ✓ · 4 test nuovi ✓ · build ✓

`euro()` ora scrive 38.680,50€ invece di 38680,50€ (ovunque: sotto i 1.000 € nulla cambia, quindi sito clienti invariato); asse del grafico 1.500€. Raggruppamento fatto a mano perché Intl it-IT non raggruppa i numeri di 4 cifre. Scelte col cliente: niente spazio prima di €, centesimi mantenuti (coerenza con Incassi/export). Export CSV invariato (numeri senza separatore, per i fogli di calcolo); campi prezzo invariati (`fmtEuroInput`).

### #81 — Andamento incassi leggibile da telefono: una barra per settimana
**Tipo:** UI · **Stato:** ✅ fatto
**File:** `src/lib/analytics.ts` (`raggruppaSettimane`, `WeekPoint`), `src/pages/AdminCassa.tsx`, `src/lib/settimane.test.ts` (nuovo)
**Verifica:** tsc ✓ · test nuovo ✓ · build ✓ · banco di prova 400px e 1000px ✓

Segnalazione: da mobile, con "Da sempre", oltre 100 barre sottili illeggibili e ultime date sovrapposte ("8 dic"/"20 dic").
1. Su schermi ≤ 640px e periodi oltre 31 giorni il grafico raggruppa per settimana (lunedì–domenica; "· per settimana" accanto al titolo); il dettaglio mostra "settimana 9 nov – 15 nov · incasso · ordini · ordine medio". Su computer restano le barre giornaliere.
2. Ultima etichetta delle date allineata al bordo destro e nascosta se troppo vicina alla precedente.

### #80 — Statistiche: "Andamento incassi" con asse dei prezzi
**Tipo:** UI · **Stato:** ✅ fatto
**File:** `src/pages/AdminCassa.tsx` (`StatisticheSection`, blocco Trend)
**Verifica:** tsc app ✓ · build ✓ · banco di prova con dati finti, desktop e mobile, "Da sempre" e "7 giorni" ✓

Richiesta: grafico poco leggibile, serve un asse con i prezzi per vedere subito quali giorni superano una cifra (es. 500 €).
1. Asse a sinistra con linee guida a passi tondi (50/100/250/500/1000… scelti in base al massimo, 2–4 linee); le barre sono in scala sull'asse, non più sul massimo del periodo.
2. Il riquadro scuro che seguiva il mouse è sostituito da una riga sotto il grafico (giorno della settimana, data, incasso, ordini, ordine medio; "nessun ordine" nei giorni a zero). Funziona anche al tocco; si azzera cambiando periodo.
3. Media giornaliera provata nella bozza e scartata dal cliente (poco leggibile).

### #79 — Statistiche: filtro "Da sempre"
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/export.ts` (`fetchPrimoGiorno`), `src/pages/AdminCassa.tsx` (`StatisticheSection`)
**Verifica:** tsc app ✓ · build ✓

Superati i 90 giorni di servizio, nessun filtro pronto catturava più il totale. Nuovo pulsante "Da sempre" (tra "90 giorni" e "Personalizzato"): va dal giorno del primo ordine (una lettura, `orderBy("serviceKey") limit 1`) a oggi. Nessun confronto col periodo precedente (non esiste), quindi le frecce ↑/↓ sui KPI non compaiono.

### #78 — Comanda: categorie lette dal menu (fine dei panini nuovi sotto DRINKS); una sola sezione DRINKS
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `api/_lib/comandaCategorie.ts` (nuovo), `api/comanda-txt.ts` (`buildComandaTxt` puro), `src/lib/comanda.test.ts` (nuovo)
**Verifica:** tsc app ✓ · tsc api ✓ · 4 test nuovi (incluso lo scontrino reale del 16/12) ✓ · build ✓

Segnalazione: comanda ordine 4 del 16/12 con "LIL BRUCE DOPPIO" sotto DRINKS e due sezioni DRINKS. Succedeva a ogni voce nuova.
1. Causa: la sezione si decideva da un elenco di nomi scritto nel codice (Classic, Oklahoma, …); tutto il resto finiva in DRINKS.
2. Ora la comanda legge il menu (tipo della voce: smash, burger, side, salsa, dolce, drink; special → SPECIAL) e abbina la riga alla voce col nome più lungo che ne combacia l'inizio (accenti ignorati). L'elenco di nomi resta solo come ripiego per voci non più nel menu; un formato (singolo/doppio/triplo) in fondo indica comunque un panino.
3. DRINKS una volta sola, in fondo: bibite ordinate a parte + bibite dei menu, sommate per nome.

### #77 — Badge "1000° ordine" (solo admin)
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/orders.ts` (`contaOrdiniOnline`, `ennesimoPerPagamento`, `trovaOrdineOnline`, `esisteOrdine`), `src/lib/settings.ts` (`millesimoOrderId`, `clearMillesimo`), `src/pages/AdminCassa.tsx` (`MillesimoBadge`, Ordini, Incassi), `src/lib/millesimo.test.ts` (nuovo)
**Verifica:** tsc app ✓ · tsc api ✓ · 4 test nuovi ✓ · build ✓

Richiesta del locale: riconoscere il millesimo ordine online. Scelta grafica: solo il badge accanto al nome (proposta A).
1. Contano gli ordini arrivati dal sito come nel totale delle Statistiche (tutti tranne `channel: "banco"`, importo > 0), in ordine di arrivo (`createdAt`); gli annullati vengono eliminati e non contano. Niente sul sito clienti.
2. Costi contenuti: due conteggi aggregati (`getCountFromServer`, tutti − banco) all'apertura degli Ordini e a ogni nuovo ordine online del servizio; solo al traguardo si leggono gli ordini una volta e l'id del millesimo si salva in `settings/app.millesimoOrderId` (solo l'id: il documento è pubblico).
3. Se l'ordine salvato viene eliminato, l'id si toglie e il millesimo si ricalcola.
4. Badge ambra con coppa "1000° ordine" accanto al nome in Ordini e in Incassi.

### #76 — Patty di base e formati ordinabili per ogni panino
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/menu.ts` (`basePatty`, `upgrades`, `availableFormats`, `resolveFormat`, `formatSurcharge`), `src/lib/booking.ts`, `src/pages/AdminCassa.tsx` (`FormatiEditor`, popup cassa, riga menu), `src/pages/Prenotazioni.tsx`, `src/lib/formati.test.ts` (nuovo)
**Verifica:** tsc app ✓ · tsc api ✓ · 7 test nuovi ✓ · build ✓ · banco di prova: modulo admin (mobile) e salvataggio ✓

Richiesta: nuovo panino fisso con 2 patty di base; la piastra deve contarli e il locale deve poter scegliere se un panino può essere doppio/triplo.
1. **Patty di base** (1–3, default 1) per tutti i panini non special: fissa il formato a listino (2 → Doppio), che costa il prezzo indicato. La piastra conta i patty del formato scelto (base 2 → 2, triplo → 3).
2. **Spunte "Ordinabile anche come" Doppio / Triplo** su tutti i panini (anche Burgers). Il formato già compreso nella base è spuntato e bloccato ("di base"). Supplementi standard sui formati superiori: doppio +2 €, triplo +4 € (anche partendo da 2 patty, deciso col cliente).
3. **Voci esistenti**: senza `upgrades` vale la regola storica (smash: tutti i formati; Burgers e `singleFormatOnly`: solo base); aprendole in admin le spunte riflettono questa situazione e al salvataggio diventano esplicite.
4. **Server**: `resolveFormat` accetta solo i formati consentiti, altrimenti forza il formato base (prezzo e patty ricalcolati lato server).
5. Sito e cassa mostrano solo i formati ordinabili; l'etichetta in comanda riporta il formato solo se il panino ne ha più di uno. Gli special restano col proprio "Patty per pezzo".

### #75 — Menu admin: voci trascinabili (anche tra Smashburgers e Burgers); fix campi numerici dello special
**Tipo:** feature + fix · **Stato:** ✅ fatto
**File:** `src/lib/menuOrder.ts` (nuovo, + test), `src/lib/menuStore.ts` (`saveMenuOrder`), `src/pages/AdminCassa.tsx` (`MenuSection`, `MenuRow`, `IntInput`, `SpecialEditor`)
**Verifica:** tsc app ✓ · tsc api ✓ · 5 test nuovi ✓ · build ✓ · banco di prova con menu finto: trascinamento con mouse e al tocco ✓, campo patty ✓

1. **Trascinamento**: i puntini a sinistra di ogni voce ora funzionano (pointer events, mouse e dito). Si rilascia prima di una voce o in fondo alla sezione; linea blu sul punto di arrivo, sezioni non compatibili attenuate, scorrimento automatico ai bordi. Tra sezioni si spostano solo i panini (Smashburgers ↔ Burgers, stessi campi); side, salse, dolci e drink si riordinano nella loro sezione. Salvataggio in un unico batch (`order` rinumerato a passi di 10, `type` se cambia categoria). L'ordine vale anche sul sito cliente.
2. **Bug "diventa 5"**: i campi Pezzi per sessione / Patty per pezzo correggevano il valore a ogni tasto, quindi non si potevano svuotare: con "1" nel campo, digitando "2" si otteneva "12" → riportato al massimo 5 (stesso effetto a 200 sui pezzi). Nuovo `IntInput`: testo libero, si può svuotare, oltre il massimo vale l'ultima cifra digitata, correzione all'uscita dal campo. Usato anche per la scorta limitata.

### #74 — Condizioni d'uso e di garanzia, caselle obbligatorie prima del pagamento
**Tipo:** feature (legale) · **Stato:** ✅ fatto (testi da far rivedere a un legale)
**File:** `src/lib/legal.ts` (nuovo), `src/pages/Condizioni.tsx` (nuovo), `src/main.tsx`, `src/pages/Prenotazioni.tsx`, `src/lib/booking.ts`, `api/create-booking.ts`, `api/_lib/holds.ts`, `api/nexi-webhook.ts`, `api/stripe-webhook.ts`
**Verifica:** tsc app ✓ · tsc api ✓ · build ✓ · controllo visivo mobile di /condizioni-uso, /condizioni-garanzia e footer ✓

Segnalazione: sul sito mancavano condizioni d'uso, condizioni di garanzia e banner cookie (cookie rimandati: sostituzione reCAPTCHA con Cloudflare Turnstile).
1. **Due pagine**: `/condizioni-uso` (chi siamo, oggetto, uso del sito, conclusione del contratto, prezzi, pagamento, ritiro, allergeni, dati, foro) e `/condizioni-garanzia` (annullamento cliente con rimborso fino a `ANNULLAMENTO_MINUTI` = 30 min prima dell'apertura del servizio, mancato ritiro senza rimborso, recesso escluso art. 59 c.1 lett. c-d Cod. Consumo, annullamento del Locale con rimborso totale incluso costo servizio, garanzia di conformità artt. 128 ss. e reclami). `/condizioni` porta alle condizioni d'uso.
2. **Dati del venditore** in `src/lib/legal.ts` (CHEEBO S.R.L., P.IVA/CF 17821961004, REA RM-1744240, PEC, email); punto di ritiro e telefono da `VITE_LOCALE_ADDRESS` / `VITE_LOCALE_PHONE`. Se manca un dato obbligatorio le pagine mostrano "Bozza".
3. **Conferma ordine**: la vecchia casella unica diventa due caselle obbligatorie (condizioni d'uso, condizioni di garanzia) con link in nuova scheda.
4. **Prova dell'accettazione**: la versione (`CONDIZIONI_VERSIONE`) viaggia nella richiesta, finisce nell'hold e i webhook la copiano nell'ordine (`condizioni`). Cambiando i testi, aggiornare la data.
5. **Footer**: link alle condizioni, ragione sociale e P.IVA (art. 35 DPR 633/72).

### #73 — Anomalie ordini: fuso del server, pausa, Burger tripli, pagamenti tardivi
**Tipo:** fix · **Stato:** ✅ fatto (audit da lanciare)
**File:** `src/lib/schedule.ts`, `src/lib/menu.ts`, `src/lib/booking.ts`, `api/create-booking.ts`, `api/_lib/holds.ts`, `api/nexi-webhook.ts`, `api/stripe-webhook.ts`, `src/pages/Prenotazioni.tsx`, `src/pages/AdminCassa.tsx`, `scripts/audit-ordini.mjs`, test `anomalie-nov`
**Verifica:** tsc app ✓ · tsc api ✓ · 8 test nuovi ✓ (anche con TZ=UTC come Vercel) · build ✓

Segnalazione del locale: ordini "Chicken triplo" e ordini fatti alle 19:52 con ritiro alle 19:40/19:50.
1. **Fuso del server**: Vercel gira in UTC e `minWindowNow` usava `getHours()` → alle 19:52 di Roma il server credeva fossero le 18:52, prima dell'apertura: tutte le fasce risultavano future e "primo disponibile" assegnava fasce già passate. Ora `romeNow()` (Intl, Europe/Rome) in `create-booking`.
2. **Pausa "solo fuori orario"**: la verificava solo la pagina, una volta all'apertura. Ora regola condivisa `isOnlyClosedPause` applicata anche dal server (409 "pausa fuori orario"); la pagina ricalcola orari, sessioni e pausa ogni minuto e dice a che ora si riapre.
3. **Burger in più formati**: il selettore Singolo/Doppio/Triplo compariva per tutti i panini. Ora `hasFormats()` (solo smash e non `singleFormatOnly`): selettore nascosto su sito e cassa, il server forza "singolo".
4. **Pagamenti tardivi**: hold liberati a 15 min contro 30 di durata → chi pagava dopo otteneva un ordine `ricollocare` non contato sulla piastra (aggravato dall'autoguarigione della #69). Ora `STALE_MINUTES = HOLD_MINUTES + 5` e i webhook rioccupano celle e special (`reoccupyPatch`).
5. **Audit**: `scripts/audit-ordini.mjs` (sola lettura; `--fix` solo per hold bloccati e piastre da oggi in poi).

## 2026-11-08

### #72 — Archivio special
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/pages/AdminCassa.tsx`
**Verifica:** tsc ✓ · build ✓ · controllo visivo ✓

Uno special disattivato e senza sessioni future è "archiviato" (`isArchivedSpecial`): esce dalle sezioni del menu e finisce nell'**Archivio special** in fondo, chiuso per default. Da lì: "Ripubblica" (riapre il form attivo, si scelgono le sessioni), Modifica, "+ Aggiungi uno special passato" (per special mai salvati, es. Chili Cheese Dog). Nel form di uno special attivo c'è "Archivia" (doppio clic di conferma). Gli archiviati restano nelle statistiche special.

**Perché:** archiviare gli special disattivandoli dentro le sezioni avrebbe riempito il menu di voci spente.

### #71 — Special: patty per pezzo, periodi lunghi, statistiche dedicate
**Tipo:** feature + fix · **Stato:** ✅ fatto (⚠️ deploy regole + script di correzione da lanciare)
**File:** `src/lib/menu.ts`, `src/lib/schedule.ts`, `src/lib/analytics.ts`, `src/lib/orders.ts`, `src/pages/AdminCassa.tsx`, `api/nexi-webhook.ts`, `api/stripe-webhook.ts`, `firestore.rules`, `tests/rules.test.mjs`, `scripts/fix-special-patty.mjs`, test `menu`, `schedule-range`, `specials-stats`
**Verifica:** tsc app ✓ · tsc api ✓ · 11 test nuovi ✓ (4 fallimenti preesistenti su overflow invariati) · build ✓ · controllo visivo desktop/mobile ✓ · ⚠️ rules test non rieseguito (emulatore)

- **Patty per pezzo** (`special.patty`, default 1): un pezzo di special occupa N patty se la voce è da piastra. Unica funzione `specialPatty` per sito, cassa e server. Gli ordini già presi non cambiano da soli → `scripts/fix-special-patty.mjs` (anteprima / `--apply`, idempotente) aggiunge i patty mancanti a ordini e registro delle sessioni da oggi.
- **Sessioni special**: "Aggiungi un periodo" (dal/al + Pranzo/Cena, segue gli orari del locale), griglia dei prossimi giorni, elenco leggibile con rimozione singola, sessioni passate tolte al salvataggio. Ordine cronologico Pranzo→Cena (`compareServiceKeys`).
- **Statistiche**: importi sulle barre (fino a 10 giorni) ed etichette dei giorni; nuova sezione **Special** con il più venduto (pari merito gestito), servizi, media per servizio, servizio migliore, incasso stimato al prezzo attuale.
- **Ordini**: salvano `specials` (id → pezzi) dai webhook e dalla cassa (con ripiego se le regole non sono aggiornate). Lo storico precedente si riconosce dall'etichetta (= nome dello special).

**Perché:** Big Bruce ha due patty ma la piastra ne contava uno (sottostima fino a 50 patty a servizio); lo special dura tutto novembre e la selezione era limitata a 7 giorni; richiesta di una classifica degli special.
**Nota:** a fine periodo lo special va disattivato, non eliminato, per restare nelle statistiche degli ordini vecchi.

## 2026-11-03

### #70 — Gerarchia admin: schede raggruppate, Disponibilità, Impostazioni
**Tipo:** refactor UI · **Stato:** ✅ fatto
**File:** `src/pages/AdminCassa.tsx`
**Verifica:** tsc app ✓ · tsc api ✓ · build ✓ · controllo visivo desktop/mobile ✓ · provato in locale e approvato dal cliente

Schede raggruppate per uso: Cassa · Ordini | Menu · Disponibilità | Incassi · Statistiche | Impostazioni (in fondo). "Opzioni" si divide in **Disponibilità** — riepilogo "adesso" + quattro livelli dal più ampio al più specifico (blocca tutto → ogni settimana → date precise → un servizio) — e **Impostazioni** (modalità cassa, costo servizio). Nuovo bollino "Online: aperte/sospese/in pausa" in intestazione, da ogni scheda, che agisce su `bookingBlocked` con conferma. Tabella settimanale di "fuori orario" richiudibile.

**Perché:** le opzioni erano in fila nell'ordine in cui erano state costruite; l'interruttore d'emergenza stava sepolto tra la configurazione una tantum e per sapere se il sito prendeva ordini bisognava leggere quattro schede.
**Nota:** nessuna logica cambiata: stessi campi di `settings/app`, stesse scritture. Prossimi passi possibili: lucchetto per fascia nel pannello piastra; avviso su "fuori orario" quando si attiva la modalità cassa; divisione del file per sezioni.

## 2026-10-31

### #69 — Patty fantasma: pagamenti abbandonati e merge del registro
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `api/create-booking.ts`, `api/reconcile-session.ts`, `api/_lib/holds.ts`, `api/release-stale-holds.ts`, `api/nexi-webhook.ts`, `api/stripe-webhook.ts`, `src/lib/dispatch.ts`, `src/pages/AdminCassa.tsx`
**Verifica:** tsc app ✓ · tsc api ✓ · test core invariati + 1 nuovo ✓ · build ✓

Due cause di patty fantasma. (1) Il cron `release-stale-holds` gira su GitHub Actions, che nei fatti lo esegue ogni 3–6 ore invece che ogni 5 minuti: i pagamenti abbandonati tenevano la piastra per ore. Ora `create-booking` libera gli hold in attesa da oltre `STALE_MINUTES` della stessa sessione, nella sua transazione, prima di pianificare; il Riconcilia li conta come abbandonati e li rilascia. (2) I rilasci (cron, webhook Nexi e Stripe) scrivevano il registro con `merge` e mappa sparsa: una finestra tornata a 0 non veniva scritta e restava col valore vecchio. Ora usano `ledgerToMapDense`.

**Perché:** il Riconcilia della #68 contava gli hold abbandonati come "pagamento in corso" e dichiarava allineata una piastra con 4 patty fantasma (31/10, Cena 19:30–19:40: 13 segnati, 9 reali).
**Nota:** il workflow GitHub resta come rete di sicurezza per le sessioni in cui non arrivano altre prenotazioni.

### #68 — Riconcilia piastra: dal pannello piastra, con anteprima e calcolo corretto
**Tipo:** fix + feature · **Stato:** ✅ fatto (⚠️ precisione piena dopo il deploy delle regole)
**File:** `api/reconcile-session.ts`, `src/lib/orders.ts`, `firestore.rules`, `tests/rules.test.mjs`, `src/pages/AdminCassa.tsx`
**Verifica:** tsc app ✓ · tsc api ✓ · test core invariati (4 fallimenti preesistenti su overflow, non toccati) · build ✓ · ⚠️ `tests/rules.test.mjs` non rieseguito (emulatore)

Il pulsante non chiede più di digitare il codice servizio: sta nel pannello "Occupazione piastra" (scheda Ordini) e agisce sul servizio selezionato. Prima mostra un'anteprima (`dryRun`) — "la piastra segna X patty, gli ordini ne occupano Y, fasce che cambiano" — poi applica. Il registro ora si ricostruisce da **ordini (online + banco) + hold in attesa**, in transazione.

**Perché:** la versione precedente ricostruiva dai soli hold pagati: azzerava i patty degli ordini al banco e dei pagamenti in corso → overbooking se usata durante il servizio. Inoltre la riscrittura non era transazionale.
**Nota:** gli ordini al banco ora salvano `cells`. Serve `firebase deploy --only firestore:rules`: finché le regole live sono le vecchie, la cassa ripiega automaticamente sulla scrittura senza `cells` (nessun blocco) e il Riconcilia conta quei patty nella fascia di ritiro, segnalandoli come "stimati".

### #67 — Orari di ritiro bloccati per servizio
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/dispatch.ts`, `src/lib/dispatch.test.ts`, `src/lib/settings.ts`, `api/create-booking.ts`, `src/pages/Prenotazioni.tsx`, `src/pages/AdminCassa.tsx`
**Verifica:** tsc app ✓ · tsc api ✓ · 7 test nuovi ✓ · build ✓

Opzioni → "Orari di ritiro bloccati": si sceglie giorno+servizio e si toccano gli orari da chiudere all'online. Salvati in `settings/app.blockedSlots[serviceKey]` (indici finestra). Il sito li mostra barrati, "primo disponibile" li salta, `create-booking` li rifiuta (autorità server). Le patty online non vengono cotte in quelle finestre. Il banco li ignora. Nel pannello piastra le fasce bloccate hanno il badge "NO ONLINE".

**Perché:** richiesta del cliente: nei momenti di congestione prevista tra ritiri e acquisti al banco, le prenotazioni online non devono finire in quegli orari.
**Nota:** nessuna modifica alle regole (settings è già scrivibile dall'admin). Le chiavi di servizi passati vengono eliminate al primo salvataggio successivo.

## 2026-09-05

### #66 — BUG CRITICO: fallback silenzioso planAt → planFirst causa overflow piastra
**Tipo:** bug identificato · **Stato:** ⚠️ non ancora fixato
**File:** `api/create-booking.ts`
**Verifica:** non verificato — bug identificato dall'analisi del codice e dall'osservazione della piastra admin (20:10–20:20 a 23 patty su CAP 13)

Riga incriminata:
```typescript
if (!plan.ok) plan = planFirst(led, resolved.patties, service, minW);
```
Quando il cliente sceglie un orario specifico (`mode === "at"`) e `planAt` fallisce perché la finestra è piena, il codice fa un fallback silenzioso a `planFirst` — che riparte **da zero** invece che dalla finestra successiva. Il cliente non viene avvisato, l'ordine finisce in una finestra diversa da quella scelta, e nell'admin tutti gli ordini appaiono impilati nella stessa finestra.

**Perché:** il fallback era pensato come safety net ma non comunica l'orario reale assegnato al cliente né scala correttamente.
**Nota:** Fix concordata (Opzione B): mantenere il fallback ma passare `targetWindow + 1` come `minW` a `planFirst`, restituire `assignedReadyMin` nel response, mostrare avviso al cliente in `Prenotazioni.tsx` se l'orario è cambiato. Da implementare nella prossima sessione.

---

### #65 — Dashboard statistiche (analytics.ts)
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/analytics.ts` (nuovo), `src/pages/AdminCassa.tsx`
**Verifica:** tsc ✓ · testato manualmente in locale

Nuova scheda "Stats" nell'admin con:
- Preset periodo: Oggi / 7g / 30g / 90g / Personalizzato
- 4 KPI con confronto periodo precedente (↑/↓ %): Ordini, Incasso, Ordine medio, % con menù
- Andamento incassi giornaliero con tooltip interattivo
- Panini top 8 con barre proporzionali
- Orario di ritiro con ora di punta e fascia più intensa
- Box tabbato Extra / Salse / Bibite
- Grafico per giorno della settimana con barre doppie (periodo corrente vs precedente) + delta %
- Preferenze menù (fritte vs patate dolci) con barra bicolore
- Parser strutturato degli `items` basato sul formato esatto di `cartLabel()` in `analytics.ts`
- 2 query Firestore per render (periodo corrente + precedente), `useMemo` su `computeAnalytics`

**Perché:** il cliente voleva visibilità sulle performance del locale senza esportare CSV ogni volta.
**Nota:** clienti abituali non implementabile — `name` è stringa libera, nessun ID univoco cliente.

---

### #64 — Incassi: range date condiviso tra lista ordini e ExportPanel
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/pages/AdminCassa.tsx`
**Verifica:** tsc ✓ · testato manualmente in locale

La sezione Incassi ora è controllata da un selettore DAL/AL condiviso tra lista ordini e ExportPanel. Default: oggi. Aggiunta colonna "Servizio" nella lista quando il range copre più giorni. Bottone "Torna a oggi" per reset rapido. Rimosso il SessionPicker dalla sezione Incassi. I campi DAL/AL dell'ExportPanel sono stati trasformati in props (`from`, `to`, `onFromChange`, `onToChange`) per condividere lo stato.

**Perché:** era impossibile vedere gli incassi di giorni passati senza esportare un file.

---

## 2026-08-10

### #49 — Fix badge "ORA" fantasma + fasce piastra espandibili
**Tipo:** fix + UX · **Stato:** ✅ fatto (da verificare con `npm run build` prima del push)
**File:** `src/pages/AdminCassa.tsx`
**Verifica:** ⚠️ build non rieseguito qui (sandbox azzerata); riferimenti coerenti (`dateKey` importato da schedule, già esportato)

Due cose nell'Occupazione piastra (scheda Ordini):
- **Bug "ORA":** il badge della finestra corrente compariva su *qualsiasi* giorno alla stessa ora, non solo oggi. `curWi` era calcolato solo dall'orario (`nowMin` vs orari del servizio), senza guardare la data. Ora è vincolato a `isToday` (`sessionKey.slice(0,10) === dateKey(oggi)`): se il servizio selezionato non è di oggi, nessuna finestra è "ORA" (e sparisce anche la Stat "finestra corrente", giustamente).
- **Solo i primi orari:** la lista mostrava poche fasce (`shownBase` = min 5 o fino a 2 oltre l'ultima occupata). Aggiunto un toggle "Mostra tutte le N fasce / Comprimi" (`pianoEspanso`) per vedere l'intero servizio.

**Perché:** "è la finestra corrente?" è una domanda su data **e** ora, non solo ora — confrontare l'orario senza la data faceva sembrare "adesso" ogni giorno. E per un servizio lungo (es. cena) vedere solo le prime fasce nascondeva metà piastra.

---

## 2026-08-10

### #48 — Fix: gli special scaduti "retrocedevano" a panino normale
**Tipo:** fix · **Stato:** ✅ fatto (fix a due righe; da verificare con `npm run build` prima del push)
**File:** `src/pages/Prenotazioni.tsx`
**Verifica:** ⚠️ build non rieseguito in questa sessione (sandbox azzerata); `isSpecialActive` resta usato (nessun import orfano)

Uno special, finiti i giorni di validità, ricompariva nel menù come panino
normale. Causa: la lista dei panini normali escludeva gli special con
`!isSpecialActive(m, sessionKey)` — che è vero anche per uno special *scaduto*
(non più attivo), facendolo rientrare tra gli smash/burger ordinari. Corretto
filtrando su `!m.special` (esclude qualsiasi special, attivo o no): uno special
attivo va nella sua card, uno scaduto/non ancora iniziato non compare da nessuna
parte, i panini veri restano sempre visibili.

**Perché:** `isSpecialActive` risponde "è attivo ORA?", mentre per decidere se un
item è un panino normale serve "è uno special?" — due domande diverse. Il filtro
di categoria va sulla natura dell'item (`m.special`), non sul suo stato temporale.

---

## 2026-08-03

### #47 — Chiusure: blocco immediato + giorni di chiusura (Fase 1)
**Tipo:** feature · **Stato:** ✅ fatto (verifica tecnica; test regole non rieseguibili qui; #3 orari editabili rimandato)
**File:** `src/lib/settings.ts`, `src/lib/schedule.ts`, `api/create-booking.ts`, `src/pages/Prenotazioni.tsx`, `src/pages/AdminCassa.tsx`, `firestore.rules`, `tests/rules.test.mjs`
**Verifica:** tsc app ✓ · tsc api ✓ · test 60/60 ✓ · build ✓ · nessun leak ✓ · ⚠️ `tests/rules.test.mjs` non rieseguito (emulatore)

Due controlli sulle chiusure, entrambi come "eccezioni" sopra il calendario fisso `SCHEDULE`, senza toccare il motore. In `settings/app` due campi nuovi: `bookingBlocked` (interruttore d'emergenza: sospende subito tutte le nuove prenotazioni) e `closedDays` (date `YYYY-MM-DD` di chiusura programmata). `upcomingSessions` accetta ora `opts { blocked, closedDays }` e filtra di conseguenza (sola UX); il **blocco vero è nel server**: `create-booking` legge `settings/app` via Admin SDK e rifiuta con 409 se le prenotazioni sono sospese o il giorno è chiuso. In **Opzioni**: toggle "Blocca prenotazioni" + gestore chiusure (singolo giorno **o** periodo dal/al, che viene espanso in giorni singoli in `closedDays`; l'elenco è mostrato raggruppato per giorni consecutivi). Il sito cliente, se non ci sono sessioni prenotabili, mostra "prenotazioni non disponibili". Regole: `settings` passa a **lettura pubblica** (il cliente deve sapere se può prenotare), scrittura sempre admin — `dateKey` esportato da `schedule.ts`.

**Perché:** finora si poteva prenotare in qualsiasi giorno, senza modo di segnalare ferie/festivi o un imprevisto. Blocca solo le NUOVE prenotazioni; le già pagate restano e si gestiscono a mano (rimborso da dashboard Stripe) — la gestione automatica è fuori scope (lega a #43).
**Nota:** allineati a `.js` gli import ESM in `create-booking.ts` e `schedule.ts` (coerenza col fix di risoluzione moduli già in produzione). Rimane la **Fase 2 (#3)**: rendere gli orari settimanali (`SCHEDULE`) modificabili e persistenti — refactor del motore che tocca anche il server e le `serviceKey`, da fare a parte con i suoi test.

## 2026-07-28

### #46 — Schermata di conferma: gerarchia + sezione ritiro con Maps
**Tipo:** UX · **Stato:** ✅ fatto (verifica tecnica; resa visiva da confermare a schermo)
**File:** `src/pages/EsitoPagamento.tsx`, `src/lib/firebase.ts`, `.env.example`
**Verifica:** tsc app ✓ · build ✓ · nessun leak ✓

Ridisegnato lo stato "confermato": orario e codice non più impilati e stretti ma in due tessere affiancate con più aria; ordine in una card etichettata; nuova **card ritiro** con indirizzo, microcopy che lega orario+codice+azione ("presentati in cassa alle … e mostra il codice …") e bottone **Come arrivare** che apre Google Maps. Indirizzo e link Maps parametrizzati in `firebase.ts` (`LOCALE_ADDRESS`, `LOCALE_MAPS_URL`, con env `VITE_LOCALE_ADDRESS`/`VITE_LOCALE_MAPS_URL`; il link, se non dato, si costruisce dall'indirizzo).

**Perché:** la vecchia schermata era congestionata e non comunicava l'azione successiva (andare a ritirare). Ora la gerarchia è più leggibile e c'è una chiamata all'azione fisica. Indirizzo/Maps in costanti del locale per coerenza con lo scheletro riconfigurabile.

## 2026-07-27

### #45 — Opzioni utente + flag "Modalità cassa"
**Tipo:** feature · **Stato:** ✅ fatto (verifica tecnica; persistenza richiede il deploy delle regole)
**File:** `src/lib/settings.ts` (nuovo), `src/pages/AdminCassa.tsx`, `firestore.rules`, `tests/rules.test.mjs`
**Verifica:** tsc app ✓ · tsc api ✓ · test 60/60 ✓ · build ✓ · nessun leak ✓ · ⚠️ test regole non rieseguiti (emulatore) · ⚠️ scrittura opzioni operativa solo dopo `firebase deploy --only firestore:rules`

Prima pietra dell'area admin riconfigurabile. Nuovo modulo `settings` che legge/scrive `settings/app` su Firestore (`subscribeSettings` con fallback ai default se il doc manca o la lettura è negata; `saveSettings` con merge). In `AdminCassa` una nuova scheda **Opzioni** (sempre visibile) ospita `OpzioniSection`, contenitore per gli interruttori futuri; la prima opzione è **Modalità cassa**: quando è OFF la scheda **Cassa** sparisce dalla nav e, se eri lì, vieni spostato su Ordini; il resto (Ordini/Incassi/Menu) resta sempre. Regole: `settings` leggibile/scrivibile solo da `isAdmin()`.

**Perché:** la cassa (POS al banco) potrebbe non essere sempre utilizzabile; il flag permette di accenderla/spegnerla senza rimuovere codice. Il default `cassaEnabled: true` non cambia il comportamento odierno. Persistenza su Firestore (non per-browser) perché è una scelta dell'attività, valida su tutti i dispositivi — e base per la futura versione multi-realtà.
**Nota:** in locale la scrittura delle opzioni richiede le regole aggiornate pubblicate (`settings`), altrimenti `saveSettings` fallisce e la sezione mostra l'avviso. La lettura, se negata, ricade sui default senza rompere nulla.

## 2026-07-27

### #44 — Rifiniture: telefono rimosso, special accorpati
**Tipo:** fix + UX · **Stato:** ✅ fatto (verifica tecnica; resa visiva degli special da confermare a schermo)
**File:** `src/pages/Prenotazioni.tsx`, `src/lib/booking.ts`, `api/create-booking.ts`
**Verifica:** tsc app ✓ · tsc api ✓ · test 60/60 ✓ · build ✓ · nessun residuo `phone` nel client ✓

Due sistemazioni post go-live locale:
- **Telefono rimosso.** Era il vero motivo per cui "non si andava avanti": pur essendo marcato facoltativo lato client per il pagamento online, l'endpoint `create-booking` lo rifiutava sotto le 8 cifre (400 "telefono non valido"). Con il pagamento in loco disattivato il campo è obsoleto: tolto dal form, dal gate `ready`, dai payload; reso opzionale in `BookingReq` e nell'endpoint (l'hold salva `phone: ""`). Il ramo loco (fallback cassa) passa `""`.
- **Special accorpati.** Quando gli special attivi sono più d'uno, non più N riquadri ambra separati ma un unico riquadro con la stessa evidenza (header ambra + righe divise da una linea). Estratto `SpecialBody` (corpo condiviso) e aggiunto `SpecialsGroup`. Con un solo special resta la card singola di prima.

**Perché:** il telefono non serve più a nulla (nessun incasso in loco) e bloccava il checkout; l'accorpamento evita il "muro di riquadri" quando ci sono più special nella stessa sessione.

## 2026-07-27

### #41 — Stripe Pass 2: cutover client, pagina di esito, lockdown regole
**Tipo:** feature · **Stato:** ⚠️ parziale (codice completo e verificato; test regole non rieseguibili qui, deploy regole da coordinare)
**File:** `src/pages/Prenotazioni.tsx` (commit → startCheckout + redirect), `src/pages/EsitoPagamento.tsx` (nuovo), `src/main.tsx` (rotte `/pagamento/ok`·`/annullato`), `src/lib/orders.ts` (`startCheckout`), `src/lib/menu.ts` (tipo `CartReq` + `req` su `CartLine`), `src/lib/booking.ts` (`CartReqLine = CartReq & { qty }`), `firestore.rules` (sessions/orders → `isAdmin()`, `holds` server-only), `tests/rules.test.mjs` (riscritto), `vercel.json` (nuovo, rewrite SPA)
**Verifica:** tsc app ✓ · tsc api ✓ · test 60/60 core ✓ · build ✓ · nessun leak server nel bundle ✓ · ⚠️ `tests/rules.test.mjs` NON rieseguito (manca emulatore + Java) · flusso live redirect/pagamento da provare con le chiavi

Il cliente non prenota più con una transazione lato client: `commit()` invia la sola configurazione del carrello (mai i prezzi) a `/api/create-booking` e reindirizza a Stripe. Ogni riga del carrello porta ora un `req` (tipo `CartReq` in `menu.ts`) che il server usa per ricalcolare i prezzi. Dopo il pagamento, `EsitoPagamento` interroga `/api/order-status` finché il webhook conferma, poi mostra codice di ritiro e link WhatsApp. Le regole si chiudono: sessions/orders scrivibili solo da admin (la cassa), `holds` server-only.

**Perché:** completa #14 (incasso reale) e #30 (contatori non più abbassabili dal client), portando a effetto il backbone #40. Un solo tipo di configurazione (`CartReq`) condiviso client/server evita divergenze fra sito e cassa.
**Nota:** ⚠️ le regole vanno pubblicate SOLO insieme a questo client (o dopo): pubblicarle con la vecchia build online rompe le prenotazioni. `tests/rules.test.mjs` è aggiornato ma va rieseguito con l'emulatore. In locale `vercel dev` non inietta `.env.local` nelle funzioni: caricare le env in sessione prima di lanciarlo. Restano aperti: self-healing hold (#42), rimborsi (#43), e soprattutto POS-RT (#15), il vero bloccante legale per la produzione.

## 2026-07-25

### #40 — Stripe (backbone lato server): prenotazione server-side, hold con scadenza, webhook fonte di verità
**Tipo:** feature · **Stato:** ⚠️ parziale (backbone; manca il cutover client — vedi #41)
**File:** `api/create-booking.ts`, `api/stripe-webhook.ts`, `api/order-status.ts`, `api/_lib/{admin,stripe,holds}.ts`, `api/tsconfig.json`, `src/lib/booking.ts` (+ `booking.test.ts`), `src/lib/schedule.ts` (`serviceFromKey`), `src/lib/dispatch.ts` (`ledgerFromMap`/`ledgerToMap`), `src/lib/orders.ts` (usa gli helper condivisi), `.env.example`, `package.json`
**Verifica:** tsc app ✓ · tsc api ✓ (contro stripe 22 · firebase-admin 14 · @vercel/node 5) · test 60/60 (core puro: +17 in `booking.test.ts`) ✓ · build ✓ · nessun leak di `firebase-admin`/secret nel bundle client ✓
**⚠️ NON eseguibile in sandbox:** transazioni Admin SDK, chiamate Stripe reali, verifica della firma del webhook sul runtime Vercel. Da provare con `stripe listen` una volta impostate le chiavi.

Scelte del cliente: **Checkout ospitato** (redirect) + **prenota-e-tieni con scadenza**. Flusso: `POST /api/create-booking` ricalcola il carrello dal menù reale (`resolveCart`, mai il prezzo dal client), in una transazione Admin occupa piastra+stock e scrive un `hold` con `expiresAt`, poi apre la sessione Stripe e torna l'URL. Il webhook è la sola fonte di verità: `checkout.session.completed` crea l'ordine reale e assegna il codice di ritiro (non prima, così gli abbandoni non bruciano numeri); `checkout.session.expired` rilascia lo slot. Gli `hold` stanno in una collezione server-only (il default-deny già la nega ai client). `orders` e il banco restano identici.

**Perché:** è l'assetto che #14 chiedeva ("una scadenza che rilasci lo slot", "conferma dal webhook, mai dal client") e chiude tecnicamente anche #30 (la prenotazione pubblica non passa più dal client, che quindi non può più abbassare un contatore). `HOLD_MINUTES=30` è allineato alla scadenza minima della sessione Stripe per non incappare nel "pagato dopo il rilascio".
**Nota:** additivo e non-bloccante — **non tocca `firestore.rules`**. Il cutover client + il lockdown delle regole (sessions/orders → `isAdmin()`) vanno insieme in **#41**, o si rompono le prenotazioni live. Il body raw del webhook è da confermare col runtime Vercel. Vedi #41 (Pass 2), #42 (self-healing hold), #43 (rimborsi).


**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/menu.ts`, `src/lib/menu.test.ts`, `src/pages/Prenotazioni.tsx`, `src/pages/AdminCassa.tsx`
**Verifica:** tsc ✓ · test 43/43 (suite menu+dispatch) ✓ · build ✓ · ⚠️ `export.test.ts` non caricata in questo ambiente (vedi nota) · interfaccia mai renderizzata qui

Lo special non passa più dal configuratore dei panini. Nuovo helper
`specialCartLine(item)` in `menu.ts`: riga a prezzo fisso (`solo`), etichetta =
solo il nome, chiave dedicata `id|special`, `specialId` valorizzato; occupa la
piastra solo se `griddle`. Sul sito la `SpecialCard` è ora uno stepper +/− con
tetto ai pezzi rimasti (niente `BurgerCard`). In cassa lo special si batte con un
tocco (`addSpecial`, niente popup), col residuo mostrato e il tasto disabilitato
quando è esaurito o non previsto nella sessione.

**Perché:** richiesta del cliente — lo special è una proposta unica, non un
panino da comporre: né formato, né menu, né extra o sostituzioni. Selezionarlo e
sceglierne la quantità è tutto. Tenerlo nel configuratore imponeva scelte prive
di senso e apriva a varianti che il cliente non vuole gestire.
**Nota:** l'infrastruttura special sottostante (`SpecialConfig`, decremento stock
in transazione in `orders.ts`, `stockOk` nelle regole, config special
nell'editor) è stata implementata **a monte e non è nel registro**: va
ricostruita una voce dedicata (backfill). `cartLineOf` conserva ancora il ramo
`specialId` come rete di sicurezza — oggi percorso morto (nessuno special passa
più di lì), innocuo. Il prezzo `menu` di uno special resta scritto su Firestore
anche a 0 (`saveItem` è in merge) ma è ignorato a runtime.

### #39 — Editor menu: al salvataggio si dice cosa manca, invece di bloccare il tasto
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/pages/AdminCassa.tsx`
**Verifica:** tsc ✓ · test 43/43 (suite menu+dispatch) ✓ · build ✓

Il tasto "Salva" non è più disabilitato al buio. Nuovo `mancanzeVoce(item)`
calcola i campi mancanti; al clic, se manca qualcosa lo elenca in chiaro
("Per salvare manca ancora: …") e non salva, altrimenti salva. Vale per ogni
tipo di voce. Per gli special il prezzo menu **non** è richiesto (fuori menù,
#38), mentre lo è **almeno una sessione**: così uno special che non comparirebbe
mai non passa in silenzio.

**Perché:** richiesta del cliente. Un tasto grigio senza spiegazione costringe a
indovinare quale campo manca; e con gli special (dove il prezzo menu non serve) la
vecchia regola `solo>0 && menu>0` avrebbe impedito il salvataggio pure a ragione.
Meglio dire cosa serve.
**Nota:** legata a #38 per la regola del prezzo menu facoltativo sugli special.

## 2026-07-24

### #35 — App Check attivo con enforcement su Firestore
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/firebase.ts`, `src/vite-env.d.ts`, `.env.example`
**Verifica:** tsc ✓ · test 42/42 ✓ · build verificata **in entrambe le configurazioni** (con e senza chiave) · **enforcement attivo e confermato in console**

reCAPTCHA v3 registrato, chiave del sito in `VITE_APPCHECK_SITE_KEY`, supporto al
debug token per lo sviluppo (`VITE_APPCHECK_DEBUG=true`). TTL token: 1 giorno.
Enforcement su Cloud Firestore acceso il 24/07.

**Perché:** le regole dicono *cosa* si può scrivere, App Check *chi* può provarci.
Senza, uno script che rispetti le regole alla lettera potrebbe generare mille
prenotazioni formalmente valide e saturare la piastra: le regole non hanno modo
di distinguerlo da mille clienti veri.
**Nota:** ⚠️ **con l'enforcement acceso `seed`, `reset` e `verifica-regole` non
funzionano**: girano da Node, senza token. Vanno lanciati spegnendo
temporaneamente l'enforcement. Sul progetto di produzione: fare tutto il setup
prima e accendere per ultimo.
Il debug token è **per browser e per dispositivo**: il telefono (test via tunnel)
ne richiede uno proprio. In produzione il dominio va aggiunto ai domini
autorizzati di reCAPTCHA, altrimenti il sito non ottiene attestazioni.
Verificato ispezionando il bundle che l'assegnazione del debug token sia
eliminata in build: l'unica occorrenza residua è una lettura interna dell'SDK.

### #34 — Sostituzioni: pane e formaggio vegano
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/menu.ts`, `src/pages/Prenotazioni.tsx`, `src/pages/AdminCassa.tsx`, `scripts/seed.mjs`, `src/lib/menu.test.ts`
**Verifica:** tsc ✓ · test 42/42 ✓ · build ✓ · **interfaccia mai renderizzata**

Nuova sezione "Sostituzioni" fra ingredienti ed extra, in entrambe le schermate.
Pane vegano su tutti e 7 i panini, formaggio vegano su Classic, Oklahoma e Crispy.
Entrambe senza sovrapprezzo (confermato dal cliente).

**Perché:** sostituire non è aggiungere. Messe fra gli extra, sul Classic si
sarebbe avuto "American cheese" fra i togliibili e "formaggio vegano" fra le
aggiunte, lasciando all'utente il compito di capire che sono la stessa fetta.
La sequenza ora è leggibile: togli → sostituisci → aggiungi → bevi.
**Nota:** il formaggio vegano è limitato ai tre panini che hanno formaggio non
vegano (lo Smash veg ha già il veg cheddar; Chicken, Pulled Pork e Burgerveg non
hanno formaggio) — interpretazione da confermare col cliente. Il campo `price`
esiste ed è vuoto: se un domani decidessero di farlo pagare basta valorizzarlo
nel seed, senza toccare codice (c'è un test che lo copre).

### #33 — Menù reale: ingredienti per panino e nuovo listino bibite
**Tipo:** feature · **Stato:** ⚠️ seed non ancora eseguito
**File:** `scripts/seed.mjs`
**Verifica:** sintassi ✓ · coerenza ingredienti/descrizioni verificata 7/7 · sovrapprezzi verificati contro il listino · **`npm.cmd run seed` NON ancora lanciato**

Ingredienti togliibili espliciti su tutti i panini (elenco fornito dal cliente il
23/07). Listino bibite rifatto: 10 voci, con `menuSurcharge` esplicito. Le voci
generiche superate ("Soft drink", "Birra", "Acqua") vengono disattivate, non
cancellate: gli ordini storici le referenziano.

**Perché:** fino a qui gli ingredienti erano dedotti dalla descrizione — utile
come ripiego, ma impreciso (sullo Smash veg compariva "Patty plant based" fra i
togliibili). Ora la regola è esplicita: **ciò che non è elencato non è
togliibile** (patty, pollo, maiale, tofu e la salsa BBQ del Pulled Pork).
**Nota:** unica bibita con sovrapprezzo nel menu è la birra artigianale a **+3**,
come da menù stampato ("panino + patatine fritte + soft drink (birra artigianale
+3)") e non +2,50 come darebbe la differenza aritmetica: è il caso per cui esiste
`menuSurcharge` esplicito.
⚠️ Bug mio, corretto dopo la segnalazione: la birra artigianale era finita nella
lista delle voci da disattivare e spariva dai drink. Aggiunta una verifica
incrociata fra voci scritte e voci disattivate.
Il campo `ingredients` **non è nell'editor admin**: il cliente non può ancora
manutenerlo da solo (vedi #36).

### #32 — Bibita del menu a scelta e rimozione ingredienti
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/menu.ts`, `src/pages/Prenotazioni.tsx`, `src/pages/AdminCassa.tsx`, `src/lib/menu.test.ts`, `scripts/seed.mjs`
**Verifica:** tsc ✓ · test 36/36 ✓ · build ✓

Sostituito il check sulla birra con la scelta fra tutte le bibite attive,
ordinate per sovrapprezzo. Aggiunta la rimozione degli ingredienti. Introdotto il
tipo `PaninoConfig` con `cartKey`/`cartLabel`/`cartPrice` centralizzati in
`menu.ts`. Gerarchia della scheda riordinata: formato e tipo adiacenti, poi la
composizione, la bibita in fondo.

**Perché:** prima Prenotazioni e Cassa costruivano chiave, etichetta e prezzo
ognuna per conto suo — con bibite e rimozioni si sarebbero disallineate di certo.
Inoltre col vecchio toggle la cassa poteva battere **solo "solo panino"**: i menu
al banco erano impossibili.
**Nota:** rimosso `src/pages/PrenotazioniOld.tsx` (chiude #19), era codice morto.
Le rimozioni non incidono su patty né prezzo. Il sovrapprezzo bibita ha un
fallback automatico (differenza dai 2,50 compresi), così una bibita aggiunta dal
pannello funziona senza configurazione.

## 2026-07-22

### #29 — App Check predisposto (spento finché non configurato)
**Tipo:** feature · **Stato:** ⚠️ da attivare in console
**File:** `src/lib/firebase.ts`, `src/vite-env.d.ts`, `.env.example`
**Verifica:** tsc ✓ · test 22/22 ✓ · build ✓ · **mai attivato**

`initializeAppCheck` con reCAPTCHA v3, condizionato a `VITE_APPCHECK_SITE_KEY`:
senza chiave resta inerte, così lo sviluppo in locale non si blocca.

**Perché:** le regole dicono *cosa* si può scrivere, App Check *chi* può provarci.
La creazione ordini è aperta per necessità: senza App Check un bot può saturare
la piastra con ordini finti.
**Nota:** in console l'enforcement va acceso **dopo** aver verificato che il
traffico legittimo passi, altrimenti il sito smette di funzionare all'istante.

### #28 — Regole Firestore irrobustite e verificate
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `firestore.rules`, `firebase.json` (nuovo), `firestore.indexes.json` (nuovo),
`scripts/verifica-regole.mjs` (nuovo), `tests/rules.test.mjs` (nuovo),
`vite.config.ts`, `vitest.rules.config.ts` (nuovo), `package.json`
**Verifica:** **29/29 sul progetto di test reale** (`npm.cmd run verifica-regole`) · tsc ✓ · test 22/22 ✓ · build ✓

`sessions` non è più scrivibile senza vincoli: forma esatta, indici finestra
ammessi, valori entro la capacità, finestra di servizio immutabile e `seq` che
avanza di **esattamente 1**. Gli ordini sono validati campo per campo, con
`status` obbligatoriamente `nuovo` e `createdAt` pari all'ora del server.

**Perché:** `allow write: if true` su `sessions` significava che chiunque, con la
sola configurazione pubblica presente nel bundle, poteva riempire tutte le
finestre (il locale smette di ricevere prenotazioni senza capire perché) o
azzerarle (overbooking in pieno servizio).
**Nota:** ⚠️ le regole non sanno iterare una mappa, quindi **non impediscono che
un contatore venga abbassato** — una scrittura alla volta, perché `seq` deve
avanzare. Chiusura definitiva: prenotazione lato server (serverless su Vercel
con Admin SDK, **non richiede il piano Blaze**). Vedi #30.
⚠️ Le regole validano `pay` e `total` ma **non impediscono al client di
dichiararsi "pagato online"**: oggi è il comportamento dell'app. Un caso di test
etichettato *[da invertire con Stripe]* lo presidia — con #14 dovrà passare da
"deve" a "non deve".
I test con emulatore (`tests/rules.test.mjs`) esistono ma **non sono eseguibili
su questa macchina**: firebase-tools richiede Java 11+ e qui c'è la 8, usata per
lavoro e da non toccare. Da qui si usa `verifica-regole`, che gira contro il
progetto di test reale e in più prova le regole *pubblicate* invece di simularle.

### #24 — Script di pulizia dell'ambiente
**Tipo:** feature · **Stato:** ⚠️ mai eseguito su Firestore
**File:** `scripts/reset.mjs` (nuovo), `scripts/pulisci-ordini.mjs` (nuovo), `package.json`
**Verifica:** sintassi ✓ (`node --check`) · logica del filtro data provata con dati simulati · **mai lanciato su Firestore reale**

Due comandi: `npm.cmd run reset` cancella tutto senza chiedere nulla (ambiente di test),
`npm.cmd run pulisci-ordini` è la versione prudente, con simulazione di default e filtro
`--prima-di=YYYY-MM-DD`. Entrambi cancellano ordini **e** documenti `sessions`.

**Perché:** l'export ha fatto emergere ordini di prova di giorni prima, che sporcavano i dati
e occupavano slot. Cancellare i soli ordini lasciando il registro della piastra avrebbe
lasciato le finestre occupate da ordini inesistenti: per questo si azzerano entrambi.
**Nota:** cancellazione a blocchi da 450 (Firestore si ferma a 500 operazioni per batch).
Login come admin via `SEED_EMAIL`/`SEED_PASSWORD`: le regole richiedono l'autenticazione per
cancellare ordini. ⚠️ Puntano al progetto reale: quando il locale sarà operativo, `reset`
diventa pericoloso.

### #23 — Export del riepilogo gestionale (CSV / XLSX)
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/export.ts` (nuovo), `src/lib/export.test.ts` (nuovo), `src/pages/AdminCassa.tsx`, `package.json`
**Verifica:** tsc ✓ · test 22/22 ✓ · build ✓ · **interfaccia mai renderizzata** (richiede login Firebase)

Pannello in fondo alla scheda Incassi: intervallo di date e scelta del formato.
XLSX con due fogli (Dettaglio + Riepilogo per servizio, importi come numeri sommabili),
CSV con separatore `;`, decimali con la virgola e BOM per Excel italiano.
Colonne: Data, Servizio, Codice, Canale, Metodo, Articoli, Totale.

**Perché:** dal 2026 i controlli incrociano i pagamenti elettronici con i corrispettivi
trasmessi, e i disallineamenti sul metodo di pagamento sono sanzionabili. Cheebo conosce
il `tender` di ogni ordine, quindi l'export diventa lo strumento per verificare la sera
stessa che la chiusura dell'RT corrisponda a quanto incassato.
**Nota:** la colonna patty è stata **deliberatamente esclusa** su richiesta: è una metrica
di cucina, rumore in un documento contabile (resta nelle viste admin). Un test blocca
l'intestazione esatta. Nessun dato personale del cliente nell'export, con test dedicato.
Query di range su un solo campo, sfruttando il `serviceKey` che inizia con la data ISO:
nessun indice composito (cfr. #7). `xlsx` caricato con import dinamico → chunk separato da
429 kB (143 kB gzip) scaricato solo da chi esporta in Excel (verificato in build). Vedi #25.

### #22 — Accesso da mobile per i test: host e tunnel
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `vite.config.ts`
**Verifica:** build ✓ · **confermato sul campo**: test WhatsApp completato da telefono

Aggiunto `server: { host: true, allowedHosts: true }`.

**Perché:** il PC di sviluppo è una macchina aziendale gestita (Windows Enterprise) con
firewall Trend Micro non modificabile: le connessioni in ingresso dal telefono vanno in
`ERR_CONNECTION_TIMED_OUT` e la rete locale non è utilizzabile. I test da mobile passano
quindi da un tunnel (`npx.cmd localtunnel --port 5173`), ma Vite rifiutava l'host `.loca.lt`.
**Nota:** `allowedHosts: true` accetta qualunque host: va bene per il dev server, **non** va
portato in produzione. Su questa macchina i comandi funzionano solo come `npm.cmd`/`npx.cmd`
(PowerShell blocca gli shim `.ps1`).

### #21 — Registro di sviluppo, CLAUDE.md e skill
**Tipo:** doc · **Stato:** ✅ fatto
**File:** `docs/REGISTRO-SVILUPPO.md` (nuovo), `CLAUDE.md` (nuovo), `.claude/skills/registro/SKILL.md` (nuovo)
**Verifica:** non applicabile (documentazione)

Registro delle modifiche con ID, motivazione e stato delle verifiche; `CLAUDE.md` con
convenzioni di progetto e trappole già pagate; skill `registro` che automatizza
l'aggiornamento di registro e documento di ripresa.

**Perché:** il "cosa" si legge dal diff, il "perché" si perde. Il registro cattura anche i
nessi che un diff non vede (es. #4 è una regressione causata da #2) e i rischi lasciati
aperti (#10).
**Nota:** il progetto **non ha ancora un repo git**. Senza, il registro è compilato a mano e
nessuno verifica che corrisponda al codice: `git init` resta il passo zero consigliato.

## 2026-07-16

### #13 — Incassi: "Cassa" al posto di "In loco", con badge unificato
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/pages/AdminCassa.tsx`
**Verifica:** tsc ✓ · test 14/14 ✓ · build ✓

La card diventa "Incassato in cassa" (era "Da incassare in loco") e il badge di riga
mostra "Cassa · Contanti" / "Cassa · Carta". Icona dinamica: banconota per i contanti,
carta per la carta, scontrino se il metodo non è noto. Estratto `PagamentoBadge`,
condiviso tra Ordini e Incassi. Colonna Pagamento 158 → 182 px.

**Perché:** "Da incassare" indicava un pagamento in sospeso, ma un ordine battuto in
cassa è già incassato in quel momento. I due badge erano duplicati inline e stavano
divergendo. La larghezza è stata misurata, non stimata: il badge occupa 152 px e
lasciava 3 px per lato.
**Nota:** `pay: "loco"` resta invariato nei dati — cambiate solo le etichette, nessuna
migrazione necessaria.

### #12 — Cassa: menù contestuale del panino
**Tipo:** feature · **Stato:** ⚠️ parziale (extra non gestiti)
**File:** `src/pages/AdminCassa.tsx`
**Verifica:** tsc ✓ · test 14/14 ✓ · build ✓

Toccando un panino si apre un popup: patty per hamburger, tipo (solo panino / menu),
birra al posto del drink. Default Singolo · Solo panino, quindi l'ordine tipico resta
a due tocchi. Sostituisce il selettore formato globale.

**Perché:** col toggle globale la cassa poteva battere **solo "solo panino"** — al banco
i menu erano impossibili. Non era solo una riorganizzazione: sbloccava un caso d'uso
mancante.
**Nota:** chiave di riga `id|formato|tipo|birra|varianti`, ultimo segmento vuoto e
riservato alle rimozioni ingredienti (#17).

### #11 — Prototipo cassa: admin parallelo con modalità registratore
**Tipo:** feature · **Stato:** ⚠️ prototipo, non fiscale
**File:** `src/pages/AdminCassa.tsx` (nuovo), `src/lib/orders.ts`
**Verifica:** tsc ✓ · test 14/14 ✓ · build ✓

Nuova scheda "Cassa" per battere gli ordini al banco: griglia di inserimento rapido,
scontrino laterale, anteprima dal vivo dell'orario di ritiro, contanti/carta, codice
di ritiro. Aggiunti `channel` ("prenotazione" | "banco") e `tender` agli ordini.
Il banco passa dalla stessa `submitBooking`, quindi dallo **stesso registro piastra**.

**Perché:** il banco è l'afflusso principale ma era invisibile al sistema: il registro
rifletteva solo le prenotazioni e gli orari promessi erano ottimistici. Facendo passare
anche il banco, il registro diventa lo stato reale della piastra.
**Nota:** NON emette documenti commerciali né trasmette corrispettivi — lo strato fiscale
va delegato all'RT del locale o a un erogatore accreditato. `Admin.tsx` resta intatto
come versione parallela.

### #10 — Disattivato il pagamento in loco sul sito cliente
**Tipo:** feature · **Stato:** ⚠️ rischio aperto
**File:** `src/lib/orders.ts`, `src/pages/Prenotazioni.tsx`
**Verifica:** tsc ✓ · test 14/14 ✓ · build ✓

Introdotto `PAY_ENABLED: readonly PayMethod[] = ["online"]` come unico interruttore.
Resta solo "Paga ora", preselezionato. `"loco"` resta nel tipo per gli ordini storici.

**Perché:** richiesta del cliente.
**Nota:** ⚠️ **il checkout non esiste ancora.** `commit()` non fa alcun redirect: ogni
ordine viene marcato "Pagato online" senza incassare nulla, e Admin lo conta negli
incassi. Non mettere davanti a clienti veri finché Stripe non è collegato. Punto
d'innesto marcato con un commento in `commit()`. Per riattivare il contante: rimettere
`"loco"` nell'array.

### #9 — Flag "da piastra" editabile per singola voce
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/menu.ts`, `src/pages/Admin.tsx`, `scripts/seed.mjs`, `src/lib/menu.test.ts`
**Verifica:** tsc ✓ · test 14/14 ✓ · build ✓

Aggiunto il campo `griddle` a `MenuItem` e lo switch "Da piastra (smash)" nell'editor
menù. Default acceso in sezione Smashburgers, spento in Burgers.

**Perché:** un hamburger temporaneo deve poter essere marcato da piastra senza un deploy.
La regola era una lista fissa nel codice.
**Nota:** retrocompatibile — le voci senza il campo ricadono su `GRIDDLE_IDS`
(classic/oklahoma/crispy), quindi nessuna migrazione dati necessaria.

### #8 — Solo Classic, Oklahoma e Crispy occupano la piastra
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/lib/menu.ts`, `src/pages/Prenotazioni.tsx`, `src/pages/Admin.tsx`, `src/lib/menu.test.ts` (nuovo)
**Verifica:** tsc ✓ · test 14/14 ✓ · build ✓

`griddlePatty(item, formato)` restituisce i patty solo per i tre panini da piastra,
0 per tutto il resto. Rimossi i guard `patties === 0`, che trattavano un ordine senza
piastra come "niente da mostrare" facendolo risultare a piastra piena. La vista
occupazione piastra in admin filtra `patty > 0`.

**Perché:** regola di dominio corretta dal cliente: gli altri panini sono ordinabili
senza limiti.

### #7 — Ordini a volte non visibili nella scheda admin
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `src/lib/orders.ts`, `src/pages/Admin.tsx`
**Verifica:** tsc ✓ · test 11/11 ✓ · build ✓

`subscribeOrders` usava `where(serviceKey) + orderBy(createdAt)`, che **richiede un
indice composito**: se l'indice non è pronto la query fallisce, e senza gestore d'errore
falliva in silenzio lasciando la lista vuota. Ora query a campo singolo + ordinamento
lato client (fallback su `code`), `onError` su entrambe le sottoscrizioni e banner rosso
in admin.

**Perché:** segnalato come "a volte l'ordine non arriva a schermo", associato a "primo
disponibile". La scrittura è però identica nei due percorsi: la correlazione era casuale,
il problema era in lettura.
**Nota:** l'indice composito `orders(serviceKey, createdAt)` non serve più. Le regole
richiedono admin autenticato: se la sessione scade, ora il banner lo dice.

### #6 — Avvisi React Router v7 in console
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `src/main.tsx`
**Verifica:** tsc ✓ · build ✓

Attivati i future flag: `v7_relativeSplatPath` nelle opzioni di `createBrowserRouter`,
`v7_startTransition` come prop di `<RouterProvider>`.

**Perché:** silenziare l'avviso e anticipare il comportamento di v7.
**Nota:** in react-router 6.30.4 i due flag stanno in punti diversi. Metterli entrambi
sul router fa passare Vite ma non `tsc`.

### #5 — Cestino rosso sul panino già ordinato
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/pages/Prenotazioni.tsx`

Riaprendo un panino già a carrello compare il pill "già N nell'ordine" e un cestino
rosso nel footer, con "Aggiungi" ristretto.

**Perché:** richiesta cliente.
**Nota:** riaprendo, il configuratore riparte dai default, quindi il cestino colpisce la
variante esatta se combacia, altrimenti l'unica presente. Con più varianti dello stesso
panino la gestione fine resta nel riepilogo carrello.

### #4 — Font non-Inter dentro i pannelli
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `src/pages/Prenotazioni.tsx`

Aggiunta la regola globale `body{font-family:'Inter',…}`.

**Perché:** **regressione introdotta da #2.** Il font era impostato inline solo sul `div`
radice; spostando i pannelli in un portal su `document.body` sono usciti da quel nodo e
sono ricaduti sul font di default del browser.

### #3 — Impossibile togliere un articolo dal carrello
**Tipo:** feature · **Stato:** ✅ fatto
**File:** `src/pages/Prenotazioni.tsx`

Pannello "Il tuo ordine" apribile dal cestino nella barra: quantità modificabili e, a
quantità 1, il "−" diventa cestino ed elimina la riga.

**Perché:** un panino aggiunto per errore non era più rimovibile.

### #2 — Header e footer "in rilievo" sopra il velo
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `src/pages/Prenotazioni.tsx`

Velo e pannello spostati su `document.body` via `createPortal`, più blocco dello scroll
di sfondo.

**Perché:** velo e pannello erano dentro un wrapper con `position:relative; z-index:1`,
che crea uno stacking context: restavano intrappolati a livello 1 mentre header (z-5) e
barra (z-40) stavano fuori, quindi sopra il velo. Alzare lo z-index non bastava.
**Nota:** ha causato #4.

### #1 — Versione di lucide-react inesistente
**Tipo:** fix · **Stato:** ✅ fatto
**File:** `package.json`

`"lucide-react": "^1.20.0"` → `"0.383.0"`.

**Perché:** lucide non ha mai avuto una 1.x: install e build fallivano.

---

## Materiali non-codice (2026-07-16)

| Artefatto | Note |
|---|---|
| `cheebo-demo-mobile.html` | Demo standalone del percorso cliente, senza build né Firebase. Menù mock: **non allineata** alla regola #8/#9. |
| `Cheebo-Presentazione.pdf` | 9 pagine. Narrazione su WhatsApp (non telefonate). Il diagramma di pag. 4 riflette la regola vecchia ("tutti i panini") → da aggiornare dopo #8. La nota "la capacità si imposta sul tuo locale" sarà vera solo dopo #16. |

---

## Storico precedente

Il lavoro anteriore a questo registro è riassunto in `CHEEBO-RIPRENDI-QUI.md`
(fasi 1–3, motore di smistamento, seed del menù, bot WhatsApp).
