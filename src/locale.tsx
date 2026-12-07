import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type UiLanguage = 'nb' | 'en';
type Locale = { language: UiLanguage; setLanguage:(language:UiLanguage)=>void; t:(norwegian:string,english:string)=>string };
const LocaleContext=createContext<Locale>({language:'nb',setLanguage:()=>{},t:no=>no});
export function LocaleProvider({children}:{children:ReactNode}) {
  const [language,setLanguage]=useState<UiLanguage>(()=>{try{return localStorage.getItem('mortplash-ui-language')==='en'?'en':'nb';}catch{return 'nb';}});
  useEffect(()=>{document.documentElement.lang=language;try{localStorage.setItem('mortplash-ui-language',language);}catch{}},[language]);
  return <LocaleContext.Provider value={{language,setLanguage,t:(no,en)=>language==='nb'?no:en}}>{children}</LocaleContext.Provider>;
}
export const useLocale=()=>useContext(LocaleContext);
export function LanguageSwitch(){const {language,setLanguage}=useLocale();return <select className="ui-language" aria-label="Språk / Language" value={language} onChange={e=>setLanguage(e.target.value as UiLanguage)}><option value="nb">Norsk</option><option value="en">English</option></select>;}

const errors:Record<string,string>={
 'Choose a nickname, category, language and a suggestion of up to 80 characters.':'Velg et navn, kategori, språk og et forslag på opptil 80 tegn.',
 'Too many suggestions. Try again in ten minutes.':'For mange forslag. Prøv igjen om ti minutter.',
 'You can have at most three active games. Finish or delete a game first.':'Du kan ha maks tre aktive spill. Avslutt eller slett et spill først.',
 'Only the owner can delete this game.':'Bare verten som opprettet spillet kan slette det.',
 'Finish the game before deleting it.':'Avslutt spillet før du sletter det.',

 'You cannot vote in this matchup.':'Du kan ikke stemme i dette oppgjøret.',
 'Choose another player’s answer.':'Velg svaret til en annen spiller.',
 'Your votes are already in.':'Stemmene dine er allerede sendt.',
 'Choose a different favourite.':'Velg en annen favoritt.',
 'Join as a player to suggest a word.':'Bli med som spiller for å foreslå ord.',
 'Choose a category, language and a word or phrase of up to 80 characters.':'Velg kategori, språk og et forslag på opptil 80 tegn.',
 'The suggestion box is full for now.':'Forslagsboksen er full akkurat nå.',
 'That suggestion is already in the box.':'Forslaget ligger allerede i boksen.',
 'Only the host can change the theme.':'Bare verten kan endre tema.',
 'The theme can only be changed in the lobby.':'Tema kan bare endres i lobbyen.',
 'Invalid theme.':'Ugyldig tema.',
 'Only the host can edit the word bank.':'Bare verten kan endre ordbanken.',
 'Invalid word list.':'Ordlisten er ugyldig.',
 'Invalid selection.':'Valget er ugyldig.',
 'Edit one suggestion at a time.':'Rediger ett forslag om gangen.',
 'Invalid settings.':'Innstillingene er ugyldige.',
 'Invalid special round.':'Spesialrunden er ugyldig.',
 'This setup is not available.':'Denne oppgaven er ikke tilgjengelig nå.',
 'Write up to 180 characters.':'Skriv opptil 180 tegn.',
 'Already submitted.':'Allerede sendt.',
 'Only the comeback player picks the finalists.':'Bare comeback-spilleren velger finalistene.',
 'Pick two different answers.':'Velg to forskjellige svar.',
 'The minigame has ended.':'Minispillet er ferdig.',
 'Wait for the next attempt.':'Vent på neste forsøk.',
 'Refresh your game clock.':'Oppdater spillet for å synkronisere tiden.',
 'Get ready! The race starts after the countdown.':'Gjør deg klar! Spillet starter etter nedtellingen.',
 'Invalid pour.':'Prøv å helle på nytt.',
 'Minigames now have their own shared break.':'Minispillene har nå en egen felles pause.',

  'Invalid task.':'Oppgaven er ugyldig. Oppdater spillet.',
  'That is not your task.':'Dette er ikke din oppgave.',
  'Enter every answer.':'Fyll ut alle svarfeltene.',
  'Enter every answer within the character limit.':'Fyll ut alle svarfeltene innenfor tegngrensen.',
  'Finish your answers or vote before playing.':'Send svarene eller stemmen din før du spiller minispillet.',

  'Only the first human player or host can start.':'Bare spilllederen eller verten kan starte.',
  'The game has already started.':'Spillet har allerede startet.',
  'The game advances automatically.':'Spillet går videre automatisk.',
  'The cat is resting. Answer first and wait for writing time.':'Katten hviler. Svar først, og kos med katten mens andre skriver.',

  'Round results are shown for at least 10 seconds.':'Runderesultatet vises i minst 10 sekunder.',
  'The connection timed out. Please try again.':'Tilkoblingen tok for lang tid. Prøv igjen.',
  'Could not connect.':'Kunne ikke koble til.',
  'Please try again shortly.':'Prøv igjen om litt.',
  'Pick an avatar before joining.':'Velg en figur før du blir med.',
  'Your browser needs to allow local storage to join.':'Nettleseren må tillate lokal lagring for at du skal kunne bli med.',
  'Your browser needs to allow session storage for host login.':'Nettleseren må tillate øktlagring for vertsinnlogging.',
  'Incorrect username or password.':'Feil brukernavn eller passord.',
  'Please log in as host first.':'Logg inn som vert først.',
  'Please join the room first.':'Bli med i rommet først.',
  'That nickname is taken. Try another.':'Kallenavnet er opptatt. Velg et annet.',
  "Choose a nickname with 2–18 letters, numbers, spaces, or . _ ' -":"Velg et kallenavn med 2–18 bokstaver, tall, mellomrom eller . _ ' -",
  'Enter the four-letter room code.':'Skriv inn romkoden på fire bokstaver.',
  'Room not found. Check the code and try again.':'Fant ikke rommet. Kontroller romkoden.',
  'This room has expired. Ask the host to create a new one.':'Rommet har utløpt. Be verten opprette et nytt.',
  'The game has started. Join when the host creates a new room.':'Spillet har startet. Vent til verten oppretter et nytt rom.',
  'The room is full. There is room for 12 players.':'Rommet er fullt. Det er plass til 12 spillere.',
  'Finish an open game before creating more rooms.':'Avslutt et åpent spill før du oppretter flere rom.',
  'Choose one of the ten avatars.':'Velg en av de ti figurene.',
  'Avatars can be changed in the lobby.':'Du kan bytte figur i lobbyen.',
  'Join as a player to choose an avatar.':'Bli med som spiller for å velge figur.',
  'Choose English or Norsk (Bokmål) for the questions.':'Velg norsk eller engelsk.',
  'Question language can only be changed in the lobby.':'Språket kan bare endres i lobbyen.',
  'You need at least four players so every matchup has voters.':'Du trenger minst fire spillere. Mortbots teller også.',
  'The round has changed. Refresh the game and try again.':'Runden er endret. Prøv igjen.',
  'The round has already changed. Refreshing the game.':'Runden er allerede endret.',
  'That matchup has ended. Refresh the game and try again.':'Oppgjøret er avsluttet. Prøv igjen.',
  'That question has ended. Refresh the game and try again.':'Spørsmålet er avsluttet. Prøv igjen.',
  'The writing round has ended.':'Tiden for å svare er ute.',
  'Voting has ended.':'Avstemningen er avsluttet.',
  'Time is up. Wait for the next round.':'Tiden er ute. Vent på neste runde.',
  'Write an answer between 1 and 180 characters.':'Skriv et svar på 1–180 tegn.',
  'Your answer was already submitted.':'Svaret ditt er allerede sendt.',
  'Your vote was already submitted.':'Stemmen din er allerede sendt.',
  'Only players outside this matchup can vote.':'Bare spillere utenfor oppgjøret kan stemme.',
  'You cannot vote for your own answer.':'Du kan ikke stemme på ditt eget svar.',
  'That answer does not belong to this round.':'Svaret hører ikke til dette oppgjøret.',
  'Could not reach the game. Please try again shortly.':'Kunne ikke koble til spillet. Prøv igjen om litt.',
  'The game is getting ready. Please try again shortly.':'Spillet er ikke klart ennå. Prøv igjen om litt.',
  'Too many login attempts. Wait ten minutes and try again.':'For mange innloggingsforsøk. Vent i ti minutter.',
  'This TV link is invalid. Ask the host to share a new TV link.':'TV-lenken er ugyldig. Be verten dele en ny.',
  'Could not create the TV link. Try again.':'Kunne ikke opprette TV-lenken. Prøv igjen.',
  'Could not create the TV link.':'Kunne ikke opprette TV-lenken.',
  'Copy the TV link from the field below.':'Kopier TV-lenken fra feltet nedenfor.',
  'Choose between 0 and 12 bots.':'Velg mellom 0 og 12 Mortbots.',
  'Bots can only be changed in the lobby.':'Mortbots kan bare endres i lobbyen.',
  'There is not enough room for that many bots.':'Det er ikke plass til så mange Mortbots.',
};
export function translateError(message:string,language:UiLanguage){
 const no='Husk det hemmelige ordet: ',en='Include your secret word: ';
 if(message.startsWith(no)||message.startsWith(en))return (language==='nb'?no:en)+message.slice(message.startsWith(no)?no.length:en.length);
 return language==='en'?message.replace(/\bBots\b|\bbots\b/g,'Mortbots').replace(/\bbot\b/g,'Mortbot'):errors[message]??'Noe gikk galt. Prøv igjen.';
}
