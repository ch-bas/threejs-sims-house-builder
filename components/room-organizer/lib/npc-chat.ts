/**
 * Two walkers who stop near each other have a chat (hooks/use-npcs.ts): they
 * turn face to face, and one talks while the other listens, taking turns.
 * Pure and allocation-free past `startChat`, with randomness injected, so
 * the turn-taking is tested here; the walk plays `talk` for the speaker and
 * `listen` for the other, and moves the speaker's mouth (lib/face-motion).
 */

/** Two walkers this close (m, centre to centre) or closer can chat. */
export const CHAT_RANGE = 2.2;
/** Nearer than this they stand too close to chat face to face. */
export const CHAT_MIN_GAP = 0.6;
/** The chance that a walker stopping near a free one starts a chat. */
export const CHAT_CHANCE = 0.4;
/** How long a chat lasts, in seconds. */
export const CHAT_SECONDS = [8, 16] as const;
/** How long one turn of talking lasts, in seconds. */
export const TURN_SECONDS = [1.8, 4.5] as const;
/** At least this many turns before a chat may run out … */
export const MIN_TURNS = 2;

/** One chat: the two walkers' places in it are 0 and 1. */
export interface Chat {
  /** Who talks now: 0 or 1. */
  speaker: 0 | 1;
  /** Seconds left in this turn. */
  turnLeft: number;
  /** Seconds left in the chat. */
  left: number;
  /** Turns taken so far, the first one included. */
  turns: number;
}

function between(random: () => number, range: readonly [number, number]): number {
  return range[0] + random() * (range[1] - range[0]);
}

/** Whether two walkers `gap` metres apart can chat. */
export function inChatRange(gap: number): boolean {
  return gap >= CHAT_MIN_GAP && gap <= CHAT_RANGE;
}

/** A new chat: who opens it and for how long, by three random draws. */
export function startChat(random: () => number): Chat {
  return {
    speaker: random() < 0.5 ? 0 : 1,
    turnLeft: between(random, TURN_SECONDS),
    left: between(random, CHAT_SECONDS),
    turns: 1,
  };
}

/**
 * The chat `seconds` on: a turn that ran out passes to the other walker
 * (nobody talks twice in a row). True when the speaker changed. A chat
 * that has run out (`chatOver`) changes no more.
 */
export function stepChat(chat: Chat, seconds: number, random: () => number): boolean {
  if (chatOver(chat)) return false;
  chat.left -= seconds;
  chat.turnLeft -= seconds;
  if (chat.turnLeft > 0 || chatOver(chat)) return false;
  chat.speaker = chat.speaker === 0 ? 1 : 0;
  chat.turnLeft = between(random, TURN_SECONDS);
  chat.turns += 1;
  return true;
}

/** Whether a chat has run its course: its time is up and both have had their say. */
export function chatOver(chat: Readonly<Chat>): boolean {
  return chat.left <= 0 && chat.turns >= MIN_TURNS;
}

/** The heading (Three's rotation.y; figures face +z) from (x, z) to (toX, toZ): to face someone. */
export function headingTo(x: number, z: number, toX: number, toZ: number): number {
  return Math.atan2(toX - x, toZ - z);
}
