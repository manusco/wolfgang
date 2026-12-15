export type Role = 'WOLF' | 'VILLAGER' | 'SEER' | 'WITCH' | 'HUNTER';

export type GameStatus = 'LOBBY' | 'NIGHT' | 'DAY' | 'HUNTER_REVENGE' | 'GAMEOVER';

export type GameMode = 'CLASSIC' | 'BLITZ_WOLF' | 'ONE_SHOT_SEER' | 'THE_ACCUSED' | 'SURVIVAL_SPRINT';

export type Player = {
  id: string;
  name: string;
  role: Role;
  isAlive: boolean;
  avatar: string;
};

export type PhaseRecord = {
  phase: 'DAY' | 'NIGHT';
  round: number;
  eliminated: string[];
  tied: boolean;
  tally?: Record<string, number>;
  juryTally?: Record<string, number>;
  speakerId?: string | null;
  hunterTargetId?: string;
};

export type SeerCheck = { round: number; targetId: string; wolf: boolean };

export type NightActions = {
  rematch?: Record<string, boolean>;
  defense?: { finalists: [string, string]; tally: Record<string, number> } | null;
  protectedOpening?: boolean;
  history?: PhaseRecord[];
  historyTrimmed?: boolean;
  checks?: Record<string, SeerCheck[]>;
  checksTrimmed?: Record<string, boolean>;
  ready?: Record<string, boolean>;
  readySince?: number;
  predictions?: Record<string, string>;
  recap?: Omit<PhaseRecord, 'round'> & { round?: number };
  wolfVotes: Record<string, string>; // voterId -> targetId
  witchHealUsed: boolean;
  witchPoisonUsed: boolean;
  witchSaved: boolean; // Did the witch save the victim tonight?
  witchPoisoned: string | null; // Did the witch poison someone tonight?
  seerCheck: string | null; // targetId
};

export type GameState = {
  id: string;
  hostId: string;
  status: GameStatus;
  mode: GameMode;
  phaseEndTime: number;
  players: Record<string, Player>;
  nightActions: NightActions;
  dayVotes: Record<string, string>; // voterId -> targetId
  hunterDeath: { hunterId: string; targetId: string | null; from?: 'DAY' | 'NIGHT' } | null;
  winner: 'VILLAGERS' | 'WEREWOLVES' | null;
  accusedPlayerId?: string; // For THE_ACCUSED mode
  dayCount: number; // Track number of days passed
};
