import { describe, expect, it } from 'vitest';
import { CHAT_MIN_GAP, CHAT_RANGE, CHAT_SECONDS, MIN_TURNS, TURN_SECONDS, chatOver, headingTo, inChatRange, startChat, stepChat } from './npc-chat';

/** A repeatable random: a little LCG. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe('chats (#1195)', () => {
  it('needs the two near enough, not on top of each other', () => {
    expect(inChatRange(CHAT_MIN_GAP - 0.01)).toBe(false);
    expect(inChatRange(1.2)).toBe(true);
    expect(inChatRange(CHAT_RANGE + 0.01)).toBe(false);
  });

  it('takes turns: nobody talks twice in a row, each turn within its bounds', () => {
    for (let seed = 1; seed < 40; seed++) {
      const random = seeded(seed);
      const chat = startChat(random);
      expect(chat.left).toBeGreaterThanOrEqual(CHAT_SECONDS[0]);
      expect(chat.left).toBeLessThanOrEqual(CHAT_SECONDS[1]);
      let speaker = chat.speaker;
      let turnTime = 0;
      let elapsed = 0;
      const dt = 1 / 30;
      while (!chatOver(chat) && elapsed < 60) {
        elapsed += dt;
        turnTime += dt;
        if (stepChat(chat, dt, random)) {
          expect(chat.speaker).not.toBe(speaker);
          expect(turnTime).toBeGreaterThanOrEqual(TURN_SECONDS[0] - dt);
          expect(turnTime).toBeLessThanOrEqual(TURN_SECONDS[1] + dt);
          speaker = chat.speaker;
          turnTime = 0;
        }
      }
      expect(chatOver(chat)).toBe(true);
      expect(chat.turns).toBeGreaterThanOrEqual(MIN_TURNS);
      // Both had their say.
      expect(elapsed).toBeLessThan(CHAT_SECONDS[1] + TURN_SECONDS[1] * MIN_TURNS + 1);
    }
  });

  it('both get a say even in a chat that runs out during the first turn', () => {
    const chat = { speaker: 0 as const, turnLeft: 5, left: 1, turns: 1 };
    const random = () => 0.5;
    expect(stepChat(chat, 2, random)).toBe(false);
    expect(chatOver(chat)).toBe(false);
    expect(stepChat(chat, 3.1, random)).toBe(true);
    expect(chat.speaker).toBe(1);
    expect(chatOver(chat)).toBe(true);
    // Over: nothing changes any more.
    expect(stepChat(chat, 10, random)).toBe(false);
    expect(chat.speaker).toBe(1);
  });

  it('faces the other walker', () => {
    expect(headingTo(0, 0, 0, 1)).toBeCloseTo(0);
    expect(headingTo(0, 0, 1, 0)).toBeCloseTo(Math.PI / 2);
    expect(headingTo(0, 0, -1, 0)).toBeCloseTo(-Math.PI / 2);
  });
});
