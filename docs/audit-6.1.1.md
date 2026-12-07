# Mortplash 6.1.1 – gjennomgang 7. desember 2026

Gjennomgangen omfatter romadministrasjon, botsvar og stemmer, Realtime, trafikkstyring, tilgangsrettigheter, inaktivitet, spørsmål, minispill, highscore, oppstart og mobil-/TV-visning. Den offentlige databasen ble bare lest. Ingen aktive rom ble endret. Nettlesertestene bruker en isolert database og blokkerer eksterne spillforespørsler.

## Oppfølging i 6.1.2

Alle fem prioriterte punkter er implementert i oppfølgingsversjonen. De to utdaterte testene er oppdatert. Funnene og resultatene nedenfor beskriver uendret tilstanden ved gjennomgangen av 6.1.1; dette er en historisk rapport. `scripts/test-reliability.mjs`, `scripts/test-reliability-browser.mjs`, `scripts/test-request-timeout.mjs` og utvidet `scripts/test-room-sync.mjs` kontrollerer rettelsene.

## Prioriterte funn

| Prioritet | Funn | Bevis og konsekvens | Anbefalt retting |
| --- | --- | --- | --- |
| Høy | Rom kan ikke avbrytes under resultatvisning | `remix_api` returnerer 409 for både `results` og `mini_results` før den behandler `finish`. Reprodusert lokalt, også med resultatstart mer enn ti sekunder tilbake. Samme sperre finnes i produksjonsfunksjonen. Avbryting under skriving fungerer. | Behandle autorisert, eksplisitt avbryting før sperren for normal resultatfremdrift. Bevar bekreftelse, eierskap og at avbrutte spill ikke gir highscore. |
| Høy | Botsvar og botstemmer kan vente på 30-sekunderskontrollen | Botene blir klare etter omtrent 2,5–7,5 sekunder ved skriving og 2,2–5,7 sekunder ved stemming. `remix_tick` kjøres først ved et API-kall. En frisk Realtime-forbindelse gir 30 sekunders reservekontroll, og klienten planlegger bare fasefrister, ikke botfrister. Lokalt ble klare botoppgaver først utført ved neste statuskall. | Returner tidspunkt for neste nødvendige botfremdrift i autorisert status og planlegg et enkelt kall. Samordne oppdateringer; behold backoff, skjult-fane-pause og lav trafikk. |
| Middels | Nytt botsvar gir ikke alltid oppdateringssignal | Når en menneskelig spiller fortsatt skriver, kan botsvar legges inn uten faseendring eller Realtime-signal. Reprodusert med tre boter og ett menneske: nye svar, null utsendte signaler. Produksjonen mangler også trigger for `party_answers`; vanlige menneskehandlinger sender eksplisitt signal i API-et. | Send ett samordnet invalidasjonssignal når en botkjøring faktisk endrer svar eller stemmer. Send aldri svarinnhold i signalet. |
| Middels | Nettverkskall mangler egen tidsfrist | `gameApi` bruker `fetch` uten AbortSignal/tidsfrist. Statusleseren forhindrer samtidig overlapp. Et kall som ikke blir ferdig kan derfor blokkere nye forsøk lenge. Bekreftet i kildekode og med et lokalt hengende fetch-stub; ingen virkelig produksjonsstans ble fremprovosert. | Avbryt hengende lesekall etter en rimelig frist og bruk eksisterende backoff. Ikke send svar/stemmer om igjen blindt når utfallet er ukjent. |
| Lav | Vertsmenyen dekkes av oppstarten | Oppstart og tematrekning er fullskjermslag over TV-menylinjen. Dette er observert i strukturen/CSS, ikke testet som en fysisk brukerhandling på iPhone. | La bare den innloggede verten åpne en tydelig stopp-/administrasjonshandling under oppstarten; delte TV-lenker skal fortsatt være skrivebeskyttet. |

De tre første funnene forklarer brukerens observasjoner uten at botenes beregnede tenketid i seg selv er blitt langsommere. Faktisk ventetid avhenger av når andre spillere handler, antall åpne skjermer og tilkoblingsstatus; dette er ikke en måling av én bestemt liveøkt.

## Kontroller som bestod

Følgende ble faktisk kjørt mot denne arbeidskopien:

- `npm run check` – TypeScript.
- `test-room-sync.mjs` – begge tester: reservekontroll, samordning, skjult fane, minispill, backoff, ingen overlapp og opprydding.
- `test-traffic.mjs` – stille lobby, autorisert status, TV-prioritet, kompakte minispilloppdateringer, overtakelse og fristovergang.
- `test-inactivity.mjs` – polling forlenger ikke rom; menneskelig aktivitet teller; inaktive rom kan ikke gjenopptas etter 30 minutter.
- `test-host-permissions.mjs` – begrenset vert, beskyttet ordbank, eierskap og avvisning av forfalsket identitet.
- `test-flow-repair.mjs` – seks mennesker i Comeback; alle fem svar synlige; TV åpnes etter oppstart.
- `test-content-610.mjs` – språkpar, eksisterende innhold, gjentakbar import og rekkevidde for spørsmål.
- `test-unified-host-browser.mjs` – vert/TV, administrasjonsvindu, oppstart, reload, spillerisolasjon, begrenset vert og eldre TV-lenker.
- `test-result-viewport-browser.mjs` – norsk/engelsk, vert/spiller, langt svar, 12-delt seier, partnere, ingen stemmer, rundeoppsummering og simulerte visningsflater uten dokumentscrolling.
- `test-compact-player-browser.mjs` – skriving og trippelfinale med liten skjerm, liggende skjerm og tastaturstor visningshøyde; synlig send-knapp og ingen dokumentscrolling.
- `test-todo-db.mjs` – varierte minispillboter, poenggrenser, første vinner, highscore, utelukkelse av avbrutte spill og bevaring ved romrydding.
- `test-theme-rotation.mjs` – to komplette temasykluser og ingen gjentakelse ved syklusgrensen.
- `test-theme-spin.mjs` – synkronisert tema, 18 sekunders start, ingen oppgaver før avsløring og frisk skrivefrist.
- `test-music.mjs` – bestod ved kjøring med tilgjengelig Chromium-modul. Dette skriptet er nå et alias via `test-start-browser.mjs` til testen for samlet vertsvisning, så det er ikke et selvstendig bevis på faktisk lyd/fading.
- `audit-release-611.mjs` – reproduserer nåværende avbrytings-/botfeil og kontrolltilfellene. Skriptets vellykkede kjøring betyr at feilene ble reprodusert, ikke at de er rettet.

## Tester som ikke bestod

- `test-controller.mjs`: forventer fortsatt sletting basert på `finished_at` etter én time. Implementert regel er nå 30 minutter siden `last_activity_at`. Den gjeldende inaktivitetstesten bestod; den eldre testen må oppdateres og beholde kontrollen av den permanente ordbanken.
- `test-studio.mjs`: forventer at et oppstartet rom er i `vote`, men fixture er fortsatt i den senere innførte `theme_roll`-fasen. Testen må fullføre oppstarten før den fremskynder skrivingen.
- Første kjøring av `test-music.mjs` manglet standard Chromium-binær. Gjentatt kjøring med tilgjengelig Chromium-modul bestod som beskrevet ovenfor.

## Begrensninger og neste steg

- Ingen nye spillrettelser eller produksjonsmigreringer er utført i denne gjennomgangen.
- Fysisk Chrome på iPhone, ekte skjermtastatur og faktisk lydavspilling på brukerens enheter er ikke kontrollert. Simulerte nettleserstørrelser erstatter ikke dette.
- Produksjonslogger ble undersøkt for tilgjengelige kilder, men filtreringen ga ikke et verifiserbart Mortplash-spesifikt feiluttrekk. Rapporten påstår derfor ikke at produksjonen er feilfri eller at ingen serverfeil har forekommet.
- Anbefalt rekkefølge: avbryting → planlagt botfremdrift og signaler → nettverkstidsfrister → oppdater gamle tester og legg til en tidsnormal spilltest med frisk Realtime-forbindelse. Eksisterende tester fremskynder ofte frister og fanget derfor ikke botforsinkelsen.
- Duell-logo og små bildefragmenter fra forrige grafikkgjennomgang er fortsatt visuelle forbedringspunkter.
