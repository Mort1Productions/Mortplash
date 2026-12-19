export type Player = { id: string; slot: number; avatarId?: number; nickname: string; isBot?: boolean; isPremium?:boolean; isAutoBot?:boolean; isVip?:boolean; catPoints?:number; miniPoints?:number; resultGain?:number; score: number };
export type Task = { id:string; index:number; prompt:string; answerCount:number; submitted:boolean; lines:string[]|null;secret?:string|null };
export type Answer = { lines?:string[]; id: string; text: string; isOwn: boolean; matchupId?: string; playerId?: string; slot?: number; avatarId?: number; nickname?: string; isBot?: boolean; isPremium?:boolean; partnerName?:string;partnerId?:string; secret?:string; votes?: number };
export type Matchup = { id: string; index: number; count: number; size: number; isContestant: boolean; canVote: boolean };
export type MatchupSummary = { id: string; index: number; size: number; prompt: string; skipped: boolean };
export type State = {
  quiz?:{ordinal:number;options:string[];selected:number|null;duration:number;correct?:number;explanation?:string;counts?:number[];kind?:'normal'|'mystery'|'closest'|'underdog'|'gamble';doubleAvailable?:boolean;doubleUsed?:boolean;streak?:number;streakEnabled?:boolean;underdogEligible?:boolean;wager?:number|null;wagerMax?:number;wagersReady?:number;gambleCategory?:string;guess?:number|null;target?:number;guesses?:{name:string;guess:number;points:number}[];isCorrect?:boolean};
  nextBotAt?:number|null;
  syncDriver?:boolean;
  highscores?: {nickname:string;avatarId:number;score:number;rounds:number;players:number;achievedAt:number}[];
  mini?:{kind:'panser'|'cat'|'hand'|'milk'|'shorts';start:number;seed:number;cap:number;winner:string|null;scores:{id:string;points:number;step:number;streak:number}[]};
  room: { classicThemeRound?:2|null;kidsMode?:boolean;gameMode?:'classic'|'quiz';quizMods?:string[];aborted?:boolean; theme?:string; remixMode?:boolean;roundKind?:string; code: string; phase: string; round: number; maxRounds: number; deadline: number | null; opensAt?: number | null; prompt: string | null; matchupMode?: boolean; questionLanguage?: 'en' | 'nb'; resultsStartedAt?: number | null; resultsRevealUntil?: number | null; partyMode?:boolean; finalRound?:boolean; writeSeconds?:number; votePoints?:number; flowMode?:boolean; resultKind?:'question'|'round'|null; questionNumber?:number; questionCount?:number; questionOrdinal?:number };
  me: { canSetup?:boolean;canShortlist?:boolean;votesCast?:number;votesRequired?:number;chosenAnswers?:string[];id: string; slot: number; avatarId?: number; nickname: string; answer: string | null; vote: string | null; matchupId?: string; canAnswer?:boolean; canPet?:boolean; catPoints?:number; tasks?:Task[]; minigame?:'panser'|'cat'|'hand'|'milk'|'shorts' } | null;
  players: Player[]; answers: Answer[]; isHost: boolean; serverTime: number;
  matchup?: Matchup | null; matchups?: MatchupSummary[]; roundWinners?: Player[]; canStart?:boolean;
  stats: { players: number; bots?: number; manualBots?:number; autoBots?:number; writers?:number; humans?: number; answers: number; votes: number; eligibleVoters?: number; matchups?: number; pairs?: number; trios?: number };
};
