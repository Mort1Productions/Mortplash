# Mortplash – Oppgavebank

## Til senere

- [ ] TV-visning: Rundeteller og spillerantall overlapper hverandre i topplinjen. Observert på resultatvisningen med «Rundevinner» (Harry Potter, runde 1/3), i skjermbildet meldt 30. november 2026. Undersøk plassering og responsiv skalering, og sørg for at begge vises tydelig hver for seg. Oppgaven er utsatt til senere.
- [ ] Mortbots i minispill: Botene oppleves alltid like gode. Legg inn et tilfeldig element i prestasjonene, med variasjon mellom botene og fra runde til runde. Meldt 30. november 2026; skal gjøres senere.
- [ ] Større ansikter på TV-resultatskjermen: Avatarene er for små i svarkortene. La ansiktene fylle området på høyre side av kortene, vendt inn mot spørsmålene til venstre. Bevar proporsjonene og sørg for at teksten fortsatt har god plass og er lesbar. Meldt med skjermbilde 30. november 2026; skal gjøres senere.
- [ ] Highscore på sluttskjermen: Vis «Topp 3 gjennom tidene» rett under «Sluttresultat» på TV, med de tre beste spillerne på tvers av avsluttede spill. Vis plassering, navn, avatar og poeng. Rekorder må lagres varig uavhengig av automatisk sletting av rom. Før implementering avklares om Mortbots skal telle, hvordan samme spiller identifiseres mellom spill, og hvordan ulike spillerantall og rundeoppsett sammenlignes. Meldt med skjermbilde 30. november 2026; til senere.
- [ ] Automatisk fremdrift under spillet: Det dukker opp en «Kjør»-knapp underveis. Undersøk hvilken fase og overgang som krever trykket, og la spillet gå videre automatisk når fasens vilkår eller tidsfrist er oppfylt, uten manuell «Kjør» etter spillstart. Meldt 30. november 2026; skal gjøres senere.

## Venter på bekreftelse på fysisk enhet

- [ ] Mobilscrolling i Chrome på iOS: retting implementert i v5.3.0. Spillerens romvisning låses nå også i lobbyen, og hele kontrollflaten følger den synlige visningsflaten ved nettleserfelt og tastaturforskyvning. Simulerte høyder, forskyvninger, stående/liggende visning og trippelfinalen er testet uten dokument-scrolling. Gjenstår: bekreftelse på en faktisk iPhone med Chrome og ekte skjermtastatur; denne enheten er ikke tilgjengelig i testmiljøet.

## Utført i v5.4.1

- [x] Egen kompakt resultatvisning på mobil for både host og spiller, med synlig svar, poeng og nedtelling innenfor nettleserens synlige høyde. Poengtavlen beholdes i rundeoppsummeringen. Fysisk Chrome på iOS er fortsatt ikke bekreftet.

## Utført i v5.3.0–v5.3.1

- [x] Sentrering i introen: teppene møtes ved midten uten overlapp, og produksjonslogoen er sentrert etter synlig motiv. Teksten under logoen forskyver ikke lenger motivet. Kontrollert på mobil, liggende skjerm og TV.
- [x] Mort1/Mortplash-logoen er sentrert i lobbyen på spiller- og host-visningen, med menyen i en egen sidekolonne.
- [x] Logoansiktet har grønne øyne og vanlig uttrykk som standard. Et kort tannsmil vises som animasjon, omtrent som blinkingen. Blinkebildet er oppdatert til det samme ansiktet, med samsvarende dimensjoner og gjennomsiktig bakgrunn.
