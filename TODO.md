# Mortplash – Oppgavebank

## Learn – 7.7.0 implementation

- [x] Start with simple, Norwegian-language second-grade arithmetic practice, generated from reviewed rules, with accuracy-first repetition and individual difficulty. Keep Classic and Quiz unchanged.
- [x] Start each Learn profile with a single basic existing poo avatar. Unlock more expressive existing avatars permanently by accumulating correct answers; show a small personal progress bar towards the next avatar, a short reveal celebration and a collection with clear locked/unlocked states. Proposed early thresholds: 0, 5, 15, 30, 50, 75 and 100 correct answers; tune later thresholds after real play. Incorrect answers never remove progress. No achievements, paid unlocks, public rankings or speed requirements in the initial version.
- [x] Use a parent-created, persistent Learn player profile: a unique player name within the family (e.g. John) and a simple memorable password. Authenticate to the same stable profile ID from any device, restoring correct-answer totals, difficulty/mastery, unlocked avatars and selected avatar. Keep credentials separate from host/admin accounts; use server-side password hashing, rate-limited sign-in, and a parent-only password reset. Do not require email, date of birth or real name. Count each accepted correct answer only once, including after reconnect or refresh. Restrict unlock rules to Learn; existing Classic/Quiz avatar choices remain untouched. Prioritize a small family-first release.

## Next release – replay and connection recovery (2026-12-19)

- [ ] Play Again: add a host-only action on the finished-game screen to return the same room and participants to a fresh lobby without rejoining. Retain room code, player identities, avatars and lobby settings; reset scores, answers, votes, round state and timers. Preserve completed-game records, access restrictions and capacity rules; start the next game only when the host confirms. Test Classic and Quiz, bots, disconnected players and repeated rematches.
- [ ] Connection recovery: transparently rejoin the same player/host session after a temporary network failure, page refresh or mobile background/resume. Restore authoritative room state, phase, scores and existing answer/vote status without duplicate players or submissions; show a compact reconnecting indicator and an actionable message if the room ended or the session expired. Reuse existing Realtime/watchdog/backoff and deadline behavior; test disconnects during lobby, questions, voting, rewards and transitions without increasing normal request load or replaying stale audio.

## Next release – Mortbot lobby parity (2026-12-19)

- [ ] Keep the lobby roster/count equal to actual human players plus manually selected Mortbots (including odd totals); do not create or show an automatic balancing bot during lobby changes. At Classic game start only, add the existing automatic balancing Mortbot server-side if the total is odd and the room has capacity. Quiz accepts odd and even totals without automatic balancing. Preserve existing start/minimum-player rules, current active games, bot permissions, Family Friendly behavior and max 12 participants; test odd/even totals, mode switches, joins/leaves, start, and reload. No implementation or deployment yet.

## Capacity – 7.5.9 (2026-12-15)

- [x] Deploy global 10-game limit, one Mort1-reserved slot, preserve three games per host. Reject new games rather than interrupt existing rooms.
- [x] Mort1-only capacity and abandoned-room management API; rollback-only production verification passed.
- [ ] Publish and verify server capacity panel, connection estimate, warning and inactive-room control on mobile and desktop (source implemented).
- [ ] Connect actual Supabase monthly usage metrics and verify Cloudflare analytics bindings; distinguish estimates from measured usage.
- [ ] Run controlled 50–100 concurrent-client load test outside active production play, measure latency, request volume and Realtime reliability.

## Administrasjon og kapasitet – 7.5.6 (delvis fullført) (2026-12-14)

- [x] Skill Admin Controls fra spillvisningen: erstatt innebygd full host-komponent med et lett administrasjonspanel, uten spillavvikling eller ekstra romsynkronisering. Vanlig host/TV og spillerflater beholder spillfunksjonene.
- [ ] Behold aktiv romoversikt og autorisert romadministrasjon, bruker-/Premium-administrasjon, ordbank/spørsmålsadministrasjon, spillstatistikk og versjonsinformasjon. Respekter eksisterende Mort1- og Quiz-tilgangsregler; ikke gi delt TV-lenke administratortilgang.
- [ ] Cloudflare-kapasitet: vis faktisk kontoomfattende daglig Worker-forbruk, gjenstående kvote/prosent og neste nullstilling i Mort1-administrasjon. Verifiser gjeldende Free-kvote og hvilke forespørsler som teller; marker forsinkede/ufullstendige målinger og tidspunkt for siste oppdatering. Les kun når panelet er åpent, høyst hvert tiende minutt, med cache og feiltilstand. Serverbeskyttet read-only Analytics-token (aldri i klienten/repo); ingen ekstra spillpolling eller betalt oppgradering uten godkjenning.
- [ ] Test at åpning/lukking av admin ikke starter eller dupliserer spill, lyd eller romsynkronisering, at vanlig host/TV-flyt fortsatt fungerer, og at tilgang/kvotevisning er korrekt på PC og mobil. Automatiserte kilde-/API-tester lagt til; full nettlesertest gjenstår.

## Implementert – Quiz: tydeligere svaravsløring (nettlesertest gjenstår) (2026-12-14)

- [x] Rett CSS-reglene som stopper animasjonen på riktig svar i resultatfasen. Bruk et levende, tydelig grønt sjakkbrettmønster som beveger seg kontinuerlig mens riktig svar vises, med mer uttrykksfull grønn glød, stort hakemerke og kort feiringseffekt. Feil svar forblir dempet og statiske. Behold lesbarhet, mobil/TV-layout, eksisterende poeng- og lydtiming, redusert bevegelse og pause i skjulte faner. Ingen ekstra nettverkskall. Verifiser faktisk animasjon i nettleser på mobil- og TV-størrelse, ikke bare CSS-kildetekst.

## Implementert i v6.1.2 – etter gjennomgang

- [x] Eierens bekreftede avbryting fungerer også under runde-/minispillresultater; vanlig resultatpause og highscore-beskyttelse beholdes.
- [x] Botfremdrift planlegges ved neste botgruppe, også med frisk Realtime.
- [x] Ett tomt oppdateringssignal per botgruppe som endrer svar/stemmer; ingen signaler ved uendret status.
- [x] Hengende API-kall og responsinnhold har 15 sekunders tidsfrist; ingen automatisk gjentaking av svar/stemmer.
- [x] Eierens avbrytknapp er tilgjengelig over oppstart og tematrekning; delt TV-lenke har ingen slik tilgang.
- [x] Controller-/studio-tester oppdatert til gjeldende regler; nye tester dekker de bekreftede feilene.

Opprinnelig bevis og avgrensning: `docs/audit-6.1.1.md`.

## Utført i v6.1.1

- [x] Temalogoer klippes eksplisitt til eget motiv; nabologoer vises ikke i hjulets brede felt.
- [x] Blank stil og animerte høylys dekker også vertsinnlogging, romoppretting og romlisten.
- [x] Rundelogoer vurdert: Duell skiller seg mest ut med mørke menneskesilhuetter. Ny illustrasjon og rydding av små bildefragmenter er forslag, ikke utførte grafikkendringer.

## Utført i v6.1.0

- [x] Blankere og mer animerte menyer, med redusert bevegelse og skjult-fane-pause.
- [x] Ti nye animerte bæsj-avatarer, 28 totalt, fortsatt åtte tilfeldige valg.
- [x] Tretti nye spørsmål per tema og i vanlig bank, 660 nye par på norsk/engelsk. Hele temabanken kan nå trekkes; eksisterende innhold beholdes.

## Implementert i v5.9.0 – klarsignal 2026-12-06

- [x] Stopp lobbyens feedback-loop og aktivitet-only broadcasts.
- [x] Gjenbruk autorisert handlingsrespons og slå sammen eldre ventende oppdateringer.
- [x] Minispill: TV-prioritert koordinator med 4,5 sekunders serverlease; telefoner kan overta. Koordinator sjekker hvert 2. sekund; følgere har 5 sekunders reserve. Reelle scoreendringer gir rask invalidasjon og kompakt autorisert lesing.
- [x] Behold lokal nedtelling/animasjon, servervalidering av score, sikkerhetsoppdatering, deadlines, reconnect, skjult-fane-pause og backoff.
- [x] Versjoner lyd-URL etter filinnhold, cache media og gjenbruk dekodet lyd.
- [x] Tematrekning: kontinuerlig hjulposisjon fjerner bakoverhopp ved fartsendring; lander på servervalgt tema.
- [x] Avatarer: kortere 2,4–3,15 sekunders sløyfer, ulike bevegelser og tre frames.
- [x] Isolerte tester og skriptet spillmåling; sammenligningen bruker fremskyndede frister og er ikke faktureringstall.
- [ ] Etterkontroll av reell, tidsnormal spilløkt med samme enheter/spillere/boter for faktisk totaltrafikk og overgangsforsinkelse. Fysisk Chrome/iOS gjenstår også.

## Utført i v5.5.0

- [x] TV-visning: Rundeteller og spillerantall har separate plasser i normal layout og overlapper ikke. Kontrollert på norsk og engelsk i 720p/1080p.
- [x] Mortbots i minispill: Ny tilfeldig ferdighet og forsøksplan for hver bot og hvert minispill. Treffer, bom, tempo og poeng varierer. Hyppig polling gir ikke flere poeng, og første bot til 300 avslutter på riktig tidspunkt.
- [x] Større ansikter: TV-svarkort har store portretter på høyre side, vendt inn mot teksten. Proporsjoner og plass til svar er bevart; kompakt mobilvisning beholdes.
- [x] Highscore: «Topp 3 gjennom tidene» under sluttresultatet, med navn, avatar og poeng. Beste serverberegnede enkeltspill per menneskelig nettleserprofil, med antall runder/spillere oppgitt. Botresultater og manuelt avbrutte spill teller ikke. Rekordene lagres uavhengig av romrydding og samles fra denne oppdateringen.
- [x] Automatisk fremdrift: Den valgfrie «KJØR!»-knappen kom fra rundeintroen, som allerede gikk videre etter tre sekunder. Knappen er fjernet, og automatisk start forklares. Eksisterende automatiske spilloverganger er regresjonstestet.

## Venter på bekreftelse på fysisk enhet

- [ ] Mobilscrolling i Chrome på iOS: retting implementert i v5.3.0. Spillerens romvisning låses nå også i lobbyen, og hele kontrollflaten følger den synlige visningsflaten ved nettleserfelt og tastaturforskyvning. Simulerte høyder, forskyvninger, stående/liggende visning og trippelfinalen er testet uten dokument-scrolling. Gjenstår: bekreftelse på en faktisk iPhone med Chrome og ekte skjermtastatur; denne enheten er ikke tilgjengelig i testmiljøet.

## Utført i v5.4.1

- [x] Egen kompakt resultatvisning på mobil for både host og spiller, med synlig svar, poeng og nedtelling innenfor nettleserens synlige høyde. Poengtavlen beholdes i rundeoppsummeringen. Fysisk Chrome på iOS er fortsatt ikke bekreftet.

## Utført i v5.3.0–v5.3.1

- [x] Sentrering i introen: teppene møtes ved midten uten overlapp, og produksjonslogoen er sentrert etter synlig motiv. Teksten under logoen forskyver ikke lenger motivet. Kontrollert på mobil, liggende skjerm og TV.
- [x] Mort1/Mortplash-logoen er sentrert i lobbyen på spiller- og host-visningen, med menyen i en egen sidekolonne.
- [x] Logoansiktet har grønne øyne og vanlig uttrykk som standard. Et kort tannsmil vises som animasjon, omtrent som blinkingen. Blinkebildet er oppdatert til det samme ansiktet, med samsvarende dimensjoner og gjennomsiktig bakgrunn.

## Gjenstår etter 7.5.6
- [ ] Konfigurer og verifiser Cloudflare Analytics-hemmelighet; ikke vis oppdiktede tall.
- [ ] Sikker API for administrasjon av brukere/Premium og full Quiz-spørsmålsbank; eksisterende ord-/spørsmålsforslag og romadministrasjon er sentralisert. Ingen endring av felles database før separat verifikasjon.
- [ ] Full nettleser- og fysisk enhetstest av administrasjon og kontinuerlig sjakkbrettanimasjon.
- [ ] Tredje spillmodus avventer beslutning. Behold ?-plassholder.

## 7.5.8 follow-up
- [ ] Restore missing Cloudflare runtime bindings in dashboard and verify actual usage. keep_vars and missing-binding names prepared.
- [ ] Verify intro only once on main menu; direct host/player/TV/admin routes, normal host audio and browser/device tests.
