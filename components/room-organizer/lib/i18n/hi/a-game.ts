import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: 'उपलब्धि हासिल हुई',
  challengeComplete: 'चुनौती पूरी हुई',
  queuedMore: ' · {count} और',
  dismiss: 'हटाएँ',
  achievementsTitle: 'उपलब्धियाँ',
  achievementsUnlocked: 'हासिल उपलब्धियाँ',
  challenges: 'चुनौतियाँ',
  challengesCompleted: 'पूरी हुई चुनौतियाँ',
  progressOf: '{total} में से {done}',
  unlocked: 'हासिल',
  locked: 'लॉक है',
  foldChecklist: 'चेकलिस्ट समेटें',
  showChecklist: 'चेकलिस्ट दिखाएँ',
  goalsMet: '{total} में से {met} लक्ष्य पूरे',
  challengeDone: 'हो गया!',
  goalsOf: '{name} के लक्ष्य',
  goalMet: ' (पूरा)',
  goalNotYet: ' (अभी नहीं)',
  outsideTerms: 'चुनौती की शर्तों से बाहर: {terms}। जब तक शर्तें पूरी नहीं होतीं, बैज नहीं मिलेगा।',
  stepsProgress: '{total} में से {count} पूरे',
  dismissGettingStarted: '“शुरुआत करें” हटाएँ',
  gettingStarted: 'शुरुआत करें',
  allDone: 'सब पूरा हो गया। घर का मज़ा लें!',
  stepDone: ' (पूरा)',
};
