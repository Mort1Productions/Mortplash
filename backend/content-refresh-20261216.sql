-- General-audience content refresh. Apply after all existing migrations.
-- No row IDs, user content, credentials, graphics, mini-game logic or completed games changed.
begin;
-- Do not mutate live game schedules or cached room content.
do $guard$ begin
 if exists(select 1 from mortplash_private.rooms where phase<>'finished') then
  raise exception 'Finish or close all rooms before applying the content refresh';
 end if;
end $guard$;
-- Match the exact approved word-bank entries by source/category/language/status and digest.
-- Preserve IDs, row counts, moderation status and all ownership metadata.
with replacements(source,category,language,status,digest,body) as (values
('builtin','phrase','en','accepted','d9c35dcf5250861f542dbac38b7765e6','a detective''s moustache'),
('builtin','phrase','en','dismissed','8976c79f3435d0af62e048b17ce3132e','a runaway teapot'),
('builtin','phrase','en','dismissed','2a787355099faa548fdfc0584ecf0066','a sleepy comet'),
('builtin','phrase','en','dismissed','3f2aa1bde5dfa6196fb96c9d182bfa92','a paper crown'),
('builtin','phrase','en','accepted','6f98813d8df0a3dcbcff63c309b8ed6e','a grumpy turnip'),
('builtin','phrase','en','accepted','7f558a00d1eae0ddb733e6310628c2ad','a sleepy walrus'),
('builtin','phrase','en','accepted','06c9f9578b7b246aa2bd4dfdcd8fc389','bumblebee slippers'),
('builtin','phrase','en','accepted','59472fca39006a9bf627ffebc0d986e3','Where is my invisible sandwich?'),
('builtin','phrase','en','accepted','06e1a10e27f4780a085f95594d87dd93','a runaway mitten'),
('builtin','phrase','en','accepted','07fa49b7a2142ddf070aa0477d7e6c50','a rusty shopping cart'),
('builtin','phrase','en','accepted','8d13ef231a7e076a244d3cd374170092','the Pancake Patrol'),
('builtin','phrase','en','accepted','674cba521a0445ef3168b298509bf88e','a confused penguin'),
('builtin','phrase','en','accepted','ecfe7e87e5803416d2c985f61c515de8','sparkling gravy'),
('builtin','phrase','en','accepted','7c963e5fbc3331097d7879643322f620','inflatable trousers'),
('builtin','phrase','en','accepted','ff66846e1ee98d8da6895d024163ed10','emergency marshmallows'),
('builtin','phrase','en','accepted','9135e0f2c3d8aa1cdcf8c4a8e5ede36a','a wobbly jelly'),
('builtin','phrase','en','accepted','7c1a576fbad6999c9ae6baac5ed914aa','disco mode'),
('builtin','phrase','en','accepted','8ac14b005353ef8c193297dff73c1efb','a helmet for a banana'),
('builtin','phrase','nb','accepted','d9c35dcf5250861f542dbac38b7765e6','detektivens bart'),
('builtin','phrase','nb','dismissed','2a787355099faa548fdfc0584ecf0066','en søvnig komet'),
('builtin','phrase','nb','dismissed','3f2aa1bde5dfa6196fb96c9d182bfa92','en papirkrone'),
('builtin','phrase','nb','dismissed','3d314060a27c91db33ca3c3ea1f553d4','en musikalsk skje'),
('builtin','phrase','nb','accepted','6f98813d8df0a3dcbcff63c309b8ed6e','en gretten kålrot'),
('builtin','phrase','nb','accepted','7f558a00d1eae0ddb733e6310628c2ad','en trøtt hvalross'),
('builtin','phrase','nb','accepted','5e1d16c79d05d5198559d041c580f5af','en dramatisk hybelkanin'),
('builtin','phrase','nb','accepted','61ef3c29d0d00c05017bbc8ced9e474c','mistenkelige seigmenn'),
('builtin','phrase','nb','accepted','06c9f9578b7b246aa2bd4dfdcd8fc389','humletøfler'),
('builtin','phrase','nb','accepted','59472fca39006a9bf627ffebc0d986e3','Hvor er den usynlige brødskiva mi?'),
('builtin','phrase','nb','accepted','06e1a10e27f4780a085f95594d87dd93','en rømt vott'),
('builtin','phrase','nb','accepted','8d13ef231a7e076a244d3cd374170092','Pannekakepatruljen'),
('builtin','phrase','nb','accepted','4fb3b9298c00d0d766c1d6e1bac3a012','er denne på?'),
('builtin','phrase','nb','accepted','674cba521a0445ef3168b298509bf88e','en forvirret pingvin'),
('builtin','phrase','nb','accepted','ecfe7e87e5803416d2c985f61c515de8','sprudlende brun saus'),
('builtin','phrase','nb','accepted','7c963e5fbc3331097d7879643322f620','oppblåsbare bukser'),
('builtin','phrase','nb','accepted','ff66846e1ee98d8da6895d024163ed10','beredskapsmarshmallows'),
('builtin','phrase','nb','accepted','9135e0f2c3d8aa1cdcf8c4a8e5ede36a','en skjelvende gelé'),
('builtin','phrase','nb','accepted','7c1a576fbad6999c9ae6baac5ed914aa','diskomodus'),
('builtin','phrase','nb','accepted','8ac14b005353ef8c193297dff73c1efb','en hjelm til en banan'),
('chatgpt','phrase','nb','accepted','c1d5804d79343d705a3ef48302d62aa3','En bart med egen advokat.'),
('chatgpt','phrase','nb','accepted','3f00bf9d1edec1db20d59add327fbc31','Den hvisker værmeldingen.'),
('chatgpt','phrase','nb','accepted','97d775dd166033fc210e07338c80807e','Femti oppblåsbare hatter.'),
('chatgpt','phrase','nb','accepted','c35532e3724e19dae50fc2e87e7b4aa7','En konvolutt full av konfetti under sofaen.'),
('chatgpt','phrase','nb','accepted','b2c4d2b0dc9ca8640be7cc2bf8f8b2c1','En sokk med førerkort.'),
('chatgpt','phrase','nb','accepted','6f6501419251609176bcf6a257bfcf37','passordet er potetsalat.'),
('chatgpt','phrase','nb','accepted','fa8a7a2cb5eb5b2bedf7b8ec2615b0c7','En pingvin tok feil buss.'),
('chatgpt','phrase','nb','accepted','82832d7319806be54efcff2a234d4057','Sprudlende saus og null opplæring.'),
('chatgpt','phrase','nb','dismissed','2e9e9e95f698f9f6d8093b4e8ac15703','En teskje med doktorgrad.'),
('chatgpt','phrase','nb','accepted','020faca074224d545cd4c6434379ddad','Tre seigmenn i smoking.'),
('chatgpt','question','nb','accepted','500f034e141c5b9475fe5acd6bab9abd','Den hemmelige ingrediensen i verdens rareste suppe:'),
('user','noun','nb','accepted','ddab2d51140e34d526295f6af45f0ce1','Månebase'),
('user','noun','nb','accepted','51ed65b3af4a49f915d83be6cafb2998','Kaktuskonge'),
('user','noun','nb','accepted','a40046a5c38b76e59697b4631c189345','Puddingpirat'),
('user','noun','nb','accepted','2575a9ed0d99379086ce1883cc116ca9','Sjøku'),
('user','noun','nb','accepted','2fd2629caacf84b19885d472981725e7','Kråkebaron'),
('user','noun','nb','accepted','819865627d1b1cf24b9e24940eafd6bb','Ballongmester'),
('user','noun','nb','accepted','b575ef20a24b7834e4b694c3789c04c1','Tøffelkaptein'),
('user','noun','nb','dismissed','a1541851c14b7f6769acbe757b3bd218','Mandagskaos'),
('user','noun','nb','accepted','8a94078e6f8fdb35b09f930dbe6f6498','Diskosaus'),
('user','noun','nb','accepted','ae9aed352fad5744a4167c883af2ca40','Gummigaffel'),
('user','noun','nb','accepted','a2b80794de938382911d8efed4d3527a','Vaffelhjerne'),
('user','noun','nb','accepted','3696cbdd63f0ce4e816acf226e669e06','Muffinminister'),
('user','noun','nb','accepted','51311d7e831d06f19f0b78fd7803f30a','tutefløyte'),
('user','phrase','nb','dismissed','4d568a6c81c74396830e5bf67abe5b0c','Å nei, en trekkspillalarm ...'),
('user','phrase','nb','accepted','84e38fc101bec5004343865142924581','Det var den forvirrede pingvinen'),
('user','phrase','nb','accepted','0bb2568894928e4f25f488cc7a3d23cf','Send meg til månen i en pappeske'),
('user','phrase','nb','dismissed','a23c010541d507973ea365ef1a0d9c59','Du er på julebord og en robotstøvsuger ber deg om en dans. Hva gjør du?'),
('user','phrase','nb','dismissed','ead87f7dfc3ef9385d10316437990c65','Du våkner opp med en medalje i hånden og en melon på hodet. Hva skjedde i går?'),
('user','phrase','nb','accepted','2d954a03aa4fff2733d46f77353b05ee','fnisegeit'),
('user','phrase','nb','dismissed','a5a8eebbaf25d26ba2d7131670f71678','I would, but my calendar says nap.'),
('user','question','nb','accepted','ba823a03c227fd4b1d81318319680773','Du kommer til legen med glitter i øret. Hva er forklaringen?'),
('user','question','nb','accepted','a23c010541d507973ea365ef1a0d9c59','Du er på julebord og en robotstøvsuger ber deg om en dans. Hva gjør du?'),
('user','question','nb','accepted','1d10f538a6cc8727295ffcc3d2f5e45d','Du kommer på jobb og resepsjonisten møter deg med ...'),
('user','question','nb','accepted','1f216df921c46bdc2d245e19cb544302','Du står på bussen og en fremmed erklærer seg som konduktør. Hva gjør du?'),
('user','question','nb','accepted','ead87f7dfc3ef9385d10316437990c65','Du våkner opp med en medalje i hånden og en melon på hodet. Hva skjedde i går?'),
('user','question','nb','accepted','82401abe32c1016aa1f836248b5fa138','For en gratis pizza er jeg villig til å ...'),
('user','question','nb','accepted','fc4a8b39c31f7a8b838604be64f35f11','En helt vanlig oppgave du fortjener en medalje for:'),
('user','question','nb','accepted','c166f99eb4eb0d3ba8afc07761864fc4','Hvor mange puter er for mange puter?'),
('user','question','nb','accepted','ad951bfdd9100a6ac1ad49619cd105dd','Hvordan får du jobb som profesjonell sofakritiker?'),
('user','question','nb','accepted','2cfe322408cad5150c607a9be40106d5','Den mest upraktiske måten å sitte på i et møte:'),
('user','question','nb','accepted','8cd9aab22c2b2a0ae6c693e4a530828b','Hva tenker du når noen banker på en låst heisdør?'),
('user','question','nb','accepted','50105a5591374aa01942f14eddb8c81c','En ingrediens som ødelegger enhver taco:'),
('user','question','nb','accepted','54f73b2d6b2780f97247af5dab0029e3','To historiske personer som aldri burde dele en hybel:'),
('user','verb','nb','dismissed','e41f647b650c664e28c9f0e927b5a887','Hulahoppe'),
('user','verb','nb','accepted','4b88193d1952bf6a8637b2748cd3be9f','Karamellisere'),
('user','verb','nb','accepted','c51271e2e42bcdcca94faa2a479cebc7','Tankesurfe')
)
update mortplash_private.remix_words w set content=r.body
from replacements r
where w.source=r.source and w.category=r.category and w.language=r.language
 and w.status=r.status and md5(w.content)=r.digest;
-- Preserve the existing theme, artwork, array lengths, and prompt ordering.
with replacements(lang,old_prompt,new_prompt) as (values
('en','The most embarrassing secret about the Mortplash studio:','The most ridiculous feature of a luxury umbrella:'),
('en','A terrible new slogan for the Mortplash studio:','A terrible slogan for a shop selling nothing:'),
('en','A completely unnecessary upgrade to the Mortplash studio:','An unnecessary upgrade to a garden gnome:'),
('en','A disastrous review of the Mortplash studio:','A disastrous review of a haunted laundromat:'),
('en','A very bad excuse involving the Mortplash studio:','A very bad excuse for bringing a llama to a meeting:'),
('en','Something you never want to find beside the Mortplash studio:','Something you never want to find inside a vending machine:'),
('en','An advertisement for the Mortplash studio that should never have aired:','An advert for a waterproof newspaper that should never have aired:'),
('en','A new rule that ruins the fun of the Mortplash studio:','A new rule that ruins a pillow fight:'),
('en','A warning label that should come with the Mortplash studio:','A warning label for a suspiciously cheerful cactus:'),
('en','The worst gift for someone who loves the Mortplash studio:','The worst gift for a professional cloud watcher:'),
('en','A surprise on the receipt for the Mortplash studio:','A surprise on the receipt for a very ordinary sandwich:'),
('en','An unexpected use for the Mortplash studio:','An unexpected use for a broken traffic cone:'),
('en','Something that instantly makes the Mortplash studio worse:','Something that immediately makes a museum tour worse:'),
('en','The real reason the Mortplash studio is banned at work:','The real reason inflatable shoes are banned at work:'),
('en','A bad documentary title about the Mortplash studio:','A bad documentary title about the world''s slowest elevator:'),
('en','A message about the Mortplash studio that ruins Friday:','A message from a vending machine that ruins Friday:'),
('en','A scandal that could only involve the Mortplash studio:','A scandal that could only involve a trophy made of cheese:'),
('en','Something missing from the instructions for the Mortplash studio:','Something missing from the instructions for a pocket-sized submarine:'),
('en','A suspicious business specializing in the Mortplash studio:','A suspicious business specializing in invisible furniture:'),
('en','An unlikely world record involving the Mortplash studio:','An unlikely world record involving a single rubber band:'),
('en','Mort1 launches an app that translates moustache language. The first error message:','A wizard launches an app for translating bird noises. The first error message:'),
('en','Mort1 launches an app that translates moustache language. The angriest one-star review:','A wizard launches an app for translating bird noises. The angriest one-star review:'),
('en','Mort1 launches an app that translates moustache language. What the microscopic fine print says:','A wizard launches an app for translating bird noises. What the microscopic fine print says:'),
('en','The Mortbots meet to discuss why humans write such strange things. The first item on the agenda:','A committee of garden gnomes meets to discuss a missing rake. The first item on the agenda:'),
('en','The Mortbots meet to discuss why humans write such strange things. The sentence that immediately ends the meeting:','A committee of garden gnomes meets to discuss a missing rake. The sentence that immediately ends the meeting:'),
('en','The Mortbots meet to discuss why humans write such strange things. An unconvincing excuse to leave early:','A committee of garden gnomes meets to discuss a missing rake. An unconvincing excuse to leave early:'),
('en','The Sofa Cat hires a personal cushion assistant. A qualification that guarantees rejection:','A penguin hires a professional umbrella holder. A qualification that guarantees rejection:'),
('en','The Sofa Cat hires a personal cushion assistant. The most suspicious employee benefit:','A penguin hires a professional umbrella holder. The most suspicious employee benefit:'),
('en','The Sofa Cat hires a personal cushion assistant. A red flag in the job advert:','A penguin hires a professional umbrella holder. A red flag in the job advert:'),
('en','An advert tries to sell red milk to the whole world. A slogan the ad agency should be fired for:','An advert tries to sell glow-in-the-dark soup to the whole world. A slogan the ad agency should be fired for:'),
('en','An advert tries to sell red milk to the whole world. The warning they would rather hide:','An advert tries to sell glow-in-the-dark soup to the whole world. The warning they would rather hide:'),
('en','An advert tries to sell red milk to the whole world. An influencer’s disastrous opening line:','An advert tries to sell glow-in-the-dark soup to the whole world. An influencer''s disastrous opening line:'),
('en','Mort1 Productions hosts a premiere party on the sofa. The worst opening to the welcome speech:','A very serious museum hosts a premiere party for a rubber duck. The worst opening to the welcome speech:'),
('en','Mort1 Productions hosts a premiere party on the sofa. What everyone is trying to hide from the guests:','A very serious museum hosts a premiere party for a rubber duck. What everyone is trying to hide from the guests:'),
('en','Mort1 Productions hosts a premiere party on the sofa. A guest will never be invited again because:','A very serious museum hosts a premiere party for a rubber duck. A guest will never be invited again because:'),
('en','Mortplash stages a finale with half its glitter budget. The cheapest and worst replacement:','A luxury cruise ship cuts its entertainment budget in half. The cheapest and worst replacement:'),
('en','Mortplash stages a finale with half its glitter budget. Management’s unconvincing explanation:','A luxury cruise ship cuts its entertainment budget in half. Management''s unconvincing explanation:'),
('en','Mortplash stages a finale with half its glitter budget. The last thing they should have cut:','A luxury cruise ship cuts its entertainment budget in half. The last thing they should have cut:'),
('en','An inspector checks Ole’s moustache before the broadcast. The inspector’s only comment:','An inspector checks a suitcase full of tiny hats. The inspector''s only comment:'),
('en','An inspector checks Ole’s moustache before the broadcast. What someone is hiding behind their back:','An inspector checks a suitcase full of tiny hats. What someone is hiding behind their back:'),
('en','An inspector checks Ole’s moustache before the broadcast. A lie intended to make everything seem safe:','An inspector checks a suitcase full of tiny hats. A lie intended to make everything seem safe:'),
('en','Morten’s left hand starts its own group chat. The message that should have been sent privately:','A runaway shopping cart starts its own group chat. The message that should have been sent privately:'),
('en','Morten’s left hand starts its own group chat. A disastrous explanation for a message sent to the wrong chat:','A runaway shopping cart starts its own group chat. A disastrous explanation for a message sent to the wrong chat:'),
('en','Morten’s left hand starts its own group chat. The real reason everyone has muted the chat:','A runaway shopping cart starts its own group chat. The real reason everyone has muted the chat:'),
('en','A Mortbot teaches a course in losing with style. The first lesson missing from the handbook:','A sleepy walrus teaches a course in looking busy. The first lesson missing from the handbook:'),
('en','A Mortbot teaches a course in losing with style. The final instruction before everything goes wrong:','A sleepy walrus teaches a course in looking busy. The final instruction before everything goes wrong:'),
('en','A Mortbot teaches a course in losing with style. A terrible question for the final quiz:','A sleepy walrus teaches a course in looking busy. A terrible question for the final quiz:'),
('en','Mortplash introduces a new rule for short shorts. A completely unreasonable exception to the rule:','A bowling alley introduces new rules for inflatable trousers. A completely unreasonable exception to the rule:'),
('en','Mortplash introduces a new rule for short shorts. A ridiculous consequence for breaking the rule:','A bowling alley introduces new rules for inflatable trousers. A ridiculous consequence for breaking the rule:'),
('en','Mortplash introduces a new rule for short shorts. The deeply unhelpful sign at the entrance:','A bowling alley introduces new rules for inflatable trousers. The deeply unhelpful sign at the entrance:'),
('nb','Den mest pinlige hemmeligheten om en Mortbot:','Den mest latterlige funksjonen på en luksusparaply:'),
('nb','Et elendig nytt slagord for Sploshy:','Et elendig slagord for en butikk som selger ingenting:'),
('nb','En fullstendig unødvendig oppgradering til barten til Ole:','En helt unødvendig oppgradering av en hagenisse:'),
('nb','En katastrofal anmeldelse av rød melk:','En katastrofal anmeldelse av et hjemsøkt vaskeri:'),
('nb','En svært dårlig unnskyldning som involverer Mortens venstre hånd:','En svært dårlig unnskyldning for å ta med en lama på møte:'),
('nb','En ting du aldri vil finne sammen med Renzo:','En ting du aldri vil finne inne i en salgsautomat:'),
('nb','En reklame for sploshmallows som aldri burde vært sendt:','En reklame for en vanntett avis som aldri burde vært sendt:'),
('nb','En ny regel som ødelegger moroa med en humlepung:','En ny regel som ødelegger en putekrig:'),
('nb','Et fareskilt som burde fulgt med Renzo:','Et fareskilt for en mistenkelig munter kaktus:'),
('nb','Den verste gaven til noen som elsker Haribo sploshybears:','Den verste gaven til en profesjonell skyobservatør:'),
('nb','En overraskende ting på kvitteringen for en Mortbot:','En overraskelse på kvitteringen for en helt vanlig brødskive:'),
('nb','Et uventet bruksområde for Sploshy:','Et uventet bruksområde for en ødelagt trafikkjegle:'),
('nb','En ting som umiddelbart gjør barten til Ole mye verre:','En ting som umiddelbart gjør en museumsomvisning verre:'),
('nb','Den ekte grunnen til at rød melk er forbudt på jobb:','Den ekte grunnen til at oppblåsbare sko er forbudt på jobb:'),
('nb','En dårlig tittel på en dokumentar om Mortens venstre hånd:','En dårlig dokumentartittel om verdens tregeste heis:'),
('nb','En melding om Renzo som ødelegger fredagen:','En melding fra en salgsautomat som ødelegger fredagen:'),
('nb','En skandale som bare kunne handlet om sploshmallows:','En skandale som bare kunne involvert et trofé av ost:'),
('nb','En ting som mangler i bruksanvisningen til en humlepung:','En ting som mangler i bruksanvisningen til en lommeubåt:'),
('nb','En tvilsom bedrift med Renzo som spesialitet:','En tvilsom bedrift som spesialiserer seg på usynlige møbler:'),
('nb','En usannsynlig verdensrekord som involverer Haribo sploshybears:','En usannsynlig verdensrekord med én gummistrikk:'),
('nb','Mort1 lanserer en app som oversetter bartespråk. Den første feilmeldingen:','En trollmann lanserer en app som oversetter fuglelyder. Den første feilmeldingen:'),
('nb','Mort1 lanserer en app som oversetter bartespråk. Den sinteste anmeldelsen på én stjerne:','En trollmann lanserer en app som oversetter fuglelyder. Den sinteste anmeldelsen på én stjerne:'),
('nb','Mort1 lanserer en app som oversetter bartespråk. Det som står med mikroskopisk skrift:','En trollmann lanserer en app som oversetter fuglelyder. Det som står med mikroskopisk skrift:'),
('nb','Mortbotene har møte om hvorfor menneskene skriver så rart. Det første punktet på agendaen:','En komité med hagenisser møtes for å diskutere en forsvunnet rive. Det første punktet på agendaen:'),
('nb','Mortbotene har møte om hvorfor menneskene skriver så rart. Setningen som får møtet avsluttet umiddelbart:','En komité med hagenisser møtes for å diskutere en forsvunnet rive. Setningen som får møtet avsluttet umiddelbart:'),
('nb','Mortbotene har møte om hvorfor menneskene skriver så rart. En gjennomskuelig unnskyldning for å gå tidlig:','En komité med hagenisser møtes for å diskutere en forsvunnet rive. En gjennomskuelig unnskyldning for å gå tidlig:'),
('nb','Sofakatten søker en personlig puteassistent. En kvalifikasjon som garantert gir avslag:','En pingvin søker en profesjonell paraplyholder. En kvalifikasjon som garantert gir avslag:'),
('nb','Sofakatten søker en personlig puteassistent. Det mest mistenkelige personalgodet:','En pingvin søker en profesjonell paraplyholder. Det mest mistenkelige personalgodet:'),
('nb','Sofakatten søker en personlig puteassistent. Et rødt flagg i stillingsannonsen:','En pingvin søker en profesjonell paraplyholder. Et rødt flagg i stillingsannonsen:'),
('nb','En reklame skal selge rød melk til hele verden. Et slagord reklamebyrået bør få sparken for:','En reklame skal selge selvlysende suppe til hele verden. Et slagord reklamebyrået bør få sparken for:'),
('nb','En reklame skal selge rød melk til hele verden. Advarselen de helst vil skjule:','En reklame skal selge selvlysende suppe til hele verden. Advarselen de helst vil skjule:'),
('nb','En reklame skal selge rød melk til hele verden. En influensers katastrofale åpningsreplikk:','En reklame skal selge selvlysende suppe til hele verden. En influensers katastrofale åpningsreplikk:'),
('nb','Mort1 Productions arrangerer premierefest på sofaen. Den verste åpningen på velkomsttalen:','Et svært seriøst museum arrangerer premierefest for en badeand. Den verste åpningen på velkomsttalen:'),
('nb','Mort1 Productions arrangerer premierefest på sofaen. Det alle prøver å skjule for gjestene:','Et svært seriøst museum arrangerer premierefest for en badeand. Det alle prøver å skjule for gjestene:'),
('nb','Mort1 Productions arrangerer premierefest på sofaen. En gjest som aldri blir invitert igjen, fordi:','Et svært seriøst museum arrangerer premierefest for en badeand. En gjest som aldri blir invitert igjen, fordi:'),
('nb','Mortplash må lage en finale med halvert glitterbudsjett. Det billigste og dårligste alternativet:','Et luksuscruiseskip halverer underholdningsbudsjettet. Det billigste og dårligste alternativet:'),
('nb','Mortplash må lage en finale med halvert glitterbudsjett. Ledelsens lite troverdige forklaring:','Et luksuscruiseskip halverer underholdningsbudsjettet. Ledelsens lite troverdige forklaring:'),
('nb','Mortplash må lage en finale med halvert glitterbudsjett. Det siste man burde ha spart penger på:','Et luksuscruiseskip halverer underholdningsbudsjettet. Det siste man burde ha spart penger på:'),
('nb','En kontrollør inspiserer barten til Ole før sending. Kontrollørens eneste kommentar:','En kontrollør inspiserer en koffert full av bitte små hatter. Kontrollørens eneste kommentar:'),
('nb','En kontrollør inspiserer barten til Ole før sending. Det noen gjemmer bak ryggen:','En kontrollør inspiserer en koffert full av bitte små hatter. Det noen gjemmer bak ryggen:'),
('nb','En kontrollør inspiserer barten til Ole før sending. En løgn som skal få alt til å virke trygt:','En kontrollør inspiserer en koffert full av bitte små hatter. En løgn som skal få alt til å virke trygt:'),
('nb','Mortens venstre hånd oppretter sin egen gruppechat. Meldingen som burde vært sendt privat:','En rømt handlevogn oppretter sin egen gruppechat. Meldingen som burde vært sendt privat:'),
('nb','Mortens venstre hånd oppretter sin egen gruppechat. En katastrofal forklaring på en feilsendt melding:','En rømt handlevogn oppretter sin egen gruppechat. En katastrofal forklaring på en feilsendt melding:'),
('nb','Mortens venstre hånd oppretter sin egen gruppechat. Den egentlige grunnen til at alle har dempet chatten:','En rømt handlevogn oppretter sin egen gruppechat. Den egentlige grunnen til at alle har dempet chatten:'),
('nb','En Mortbot holder kurs i å tape med stil. Den første leksjonen som mangler i håndboka:','En trøtt hvalross holder kurs i å se travel ut. Den første leksjonen som mangler i håndboka:'),
('nb','En Mortbot holder kurs i å tape med stil. Den siste instruksjonen før alt går galt:','En trøtt hvalross holder kurs i å se travel ut. Den siste instruksjonen før alt går galt:'),
('nb','En Mortbot holder kurs i å tape med stil. Et svært dårlig kontrollspørsmål på slutten:','En trøtt hvalross holder kurs i å se travel ut. Et svært dårlig kontrollspørsmål på slutten:'),
('nb','Mortplash innfører en ny regel for short shorts. Et helt urimelig unntak fra regelen:','En bowlinghall innfører nye regler for oppblåsbare bukser. Et helt urimelig unntak fra regelen:'),
('nb','Mortplash innfører en ny regel for short shorts. En latterlig konsekvens av å bryte regelen:','En bowlinghall innfører nye regler for oppblåsbare bukser. En latterlig konsekvens av å bryte regelen:'),
('nb','Mortplash innfører en ny regel for short shorts. Det lite betryggende skiltet ved inngangen:','En bowlinghall innfører nye regler for oppblåsbare bukser. Det lite betryggende skiltet ved inngangen:')
), rebuilt as (
 select t.id,l.key,jsonb_agg(coalesce(r.new_prompt,p.prompt) order by p.ord) prompts
 from mortplash_private.themes t cross join lateral jsonb_each(t.prompts) l
 cross join lateral jsonb_array_elements_text(l.value) with ordinality p(prompt,ord)
 left join replacements r on r.lang=l.key and r.old_prompt=p.prompt
 where t.id='t19' group by t.id,l.key
), packed as (select id,jsonb_object_agg(key,prompts) prompts from rebuilt group by id)
update mortplash_private.themes t set prompts=p.prompts from packed p where t.id=p.id;
-- Rewrite active routines without changing any scoring, prompt IDs or selection algorithms.
do $patch$
declare d text; original text; signature text;
begin
 foreach signature in array array[
 'mortplash_private.bot_answer(text)',
 'mortplash_private.seed_word_catalog_original(text)',
 'mortplash_private.seed_word_catalog(text)',
 'mortplash_private.remix_begin(text,integer)',
 'mortplash_private.party_prompt(integer,text,boolean)',
 'mortplash_private.classic_matchup_api(jsonb,text)'
 ] loop
 d:=pg_get_functiondef(signature::regprocedure); original:=d;
 if signature='mortplash_private.bot_answer(text)' then
 d:=replace(d,'array[''renzo'',''sploshy'',''opel corsa'',''barten til Ole'',''Mortens venstre hånd'',''I can haz cheezburger?'',''Polish Fudge Pilots'',''Chubba'',''Chubb'',''humlepung'',''Susanne-style'',''sploshmallows'',''short shorts'',''verneforhud'',''rød melk'',''haribo sploshybears'',''pregante?'',''fillefrans'']','(case when _language=''en'' then array[''a confused penguin'',''a wobbly jelly'',''emergency marshmallows'',''suspicious gummy bears'',''a detective''''s moustache'',''a runaway mitten'',''sparkling gravy'',''inflatable trousers'',''a rusty shopping cart'',''bumblebee slippers'',''a grumpy turnip'',''a sleepy walrus'',''the Pancake Patrol'',''disco mode'',''a helmet for a banana'',''is this thing on?'',''a dramatic dust bunny'',''Where is my invisible sandwich?''] else array[''en forvirret pingvin'',''en skjelvende gelé'',''beredskapsmarshmallows'',''mistenkelige seigmenn'',''detektivens bart'',''en rømt vott'',''sprudlende brun saus'',''oppblåsbare bukser'',''en rusten handlevogn'',''humletøfler'',''en gretten kålrot'',''en trøtt hvalross'',''Pannekakepatruljen'',''diskomodus'',''en hjelm til en banan'',''er denne på?'',''en dramatisk hybelkanin'',''Hvor er den usynlige brødskiva mi?''] end)');
 elsif signature='mortplash_private.seed_word_catalog_original(text)' then
 d:=replace(d,'array[''renzo'',''sploshy'',''opel corsa'',''barten til Ole'',''Mortens venstre hånd'',''I can haz cheezburger?'',''Polish Fudge Pilots'',''Chubba'',''Chubb'',''humlepung'',''Susanne-style'',''sploshmallows'',''short shorts'',''verneforhud'',''rød melk'',''haribo sploshybears'',''pregante?'',''fillefrans'']','(case when lang=''en'' then array[''a confused penguin'',''a wobbly jelly'',''emergency marshmallows'',''suspicious gummy bears'',''a detective''''s moustache'',''a runaway mitten'',''sparkling gravy'',''inflatable trousers'',''a rusty shopping cart'',''bumblebee slippers'',''a grumpy turnip'',''a sleepy walrus'',''the Pancake Patrol'',''disco mode'',''a helmet for a banana'',''is this thing on?'',''a dramatic dust bunny'',''Where is my invisible sandwich?''] else array[''en forvirret pingvin'',''en skjelvende gelé'',''beredskapsmarshmallows'',''mistenkelige seigmenn'',''detektivens bart'',''en rømt vott'',''sprudlende brun saus'',''oppblåsbare bukser'',''en rusten handlevogn'',''humletøfler'',''en gretten kålrot'',''en trøtt hvalross'',''Pannekakepatruljen'',''diskomodus'',''en hjelm til en banan'',''er denne på?'',''en dramatisk hybelkanin'',''Hvor er den usynlige brødskiva mi?''] end)');
 elsif signature='mortplash_private.seed_word_catalog(text)' then
 d:=replace(d,'Barten til Ole.','En bart med egen advokat.');
 d:=replace(d,'Den hvisker sploshy.','Den hvisker værmeldingen.');
 d:=replace(d,'Femti short shorts.','Femti oppblåsbare hatter.');
 d:=replace(d,'Humlepung under sofaen.','En konvolutt full av konfetti under sofaen.');
 d:=replace(d,'Mortens venstre hånd.','En sokk med førerkort.');
 d:=replace(d,'pregante123.','passordet er potetsalat.');
 d:=replace(d,'Renzo glemte gangen.','En pingvin tok feil buss.');
 d:=replace(d,'Rød melk og manglende tilsyn.','Sprudlende saus og null opplæring.');
 d:=replace(d,'Tre haribo sploshybears.','Tre seigmenn i smoking.');
 d:=replace(d,'Den hemmelige ingrediensen i Mortplash:','Den hemmelige ingrediensen i verdens rareste suppe:');
 elsif signature='mortplash_private.remix_begin(text,integer)' then
 d:=replace(d,'(array[''renzo'',''sploshy'',''humlepung'',''Chubba''])[1+floor(random()*4)::integer]','(case when r.question_language=''en'' then array[''penguin'',''jelly'',''slippers'',''walrus''] else array[''pingvin'',''gelé'',''tøfler'',''hvalross''] end)[1+floor(random()*4)::integer]');
 d:=replace(d,'coalesce(word,''sploshy'')','coalesce(word,case when r.question_language=''en'' then ''jelly'' else ''gelé'' end)');
 elsif signature='mortplash_private.party_prompt(integer,text,boolean)' then
 d:=replace(d,'Tre skjulte funksjoner i en gammel Opel Corsa','Tre skjulte funksjoner i en gammel handlevogn');
 d:=replace(d,'Three secret features of an old Opel Corsa','Three secret features of an old shopping cart');
 d:=replace(d,'En overraskende funksjon i en Opel Corsa','En overraskende funksjon i en handlevogn');
 d:=replace(d,'A surprising feature in an Opel Corsa','A surprising feature in a shopping cart');
 elsif signature='mortplash_private.classic_matchup_api(jsonb,text)' then
 -- Keep the existing premium flag and five-percent bonus. Use a neutral star marker instead.
 d:=replace(d,'🍆','⭐');
 end if;
 if d<>original then execute d; end if;
 if signature in ('mortplash_private.bot_answer(text)','mortplash_private.seed_word_catalog_original(text)','mortplash_private.remix_begin(text,integer)','mortplash_private.party_prompt(integer,text,boolean)','mortplash_private.classic_matchup_api(jsonb,text)') and d=original then
  -- Repeatable: already-updated function definitions must contain their new markers.
  if (signature like '%bot_answer%' and position('confused penguin' in d)=0)
  or (signature like '%seed_word_catalog_original%' and position('confused penguin' in d)=0)
  or (signature like '%remix_begin%' and position('penguin' in d)=0)
  or (signature like '%party_prompt%' and position('old shopping cart' in d)=0)
  or (signature like '%classic_matchup_api%' and position('⭐' in d)=0) then
   raise exception 'Unexpected function body: %',signature;
  end if;
 end if;
 end loop;
end $patch$;
notify pgrst,'reload schema';
commit;
