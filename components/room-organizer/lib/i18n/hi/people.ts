import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: 'व्यक्ति',
  bodyGroup: 'यह व्यक्ति कौन है',
  female: 'महिला, गुलाबी ब्लाउज़',
  male: 'पुरुष, धारीदार पोलो',
  female2: 'महिला, भूरा टॉप',
  male2: 'पुरुष, स्लेटी हुडी',
  female3: 'महिला, काला सूट',
  male3: 'पुरुष, ट्वीड जैकेट',
  female4: 'महिला, मैरून जैकेट',
  male4: 'पुरुष, काली टी-शर्ट',
  pose: 'मुद्रा',
  poseGroup: 'इस व्यक्ति की मुद्रा',
  poseStanding: 'खड़े होना',
  poseLooking: 'इधर-उधर देखना',
  poseTalking: 'बात करना',
  poseListening: 'सुनना',
  posePhone: 'फ़ोन पर',
  poseWaving: 'हाथ हिलाना',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'यह व्यक्ति कैसे बैठा है',
  poseSitting: 'बैठे होना',
  poseTexting: 'मैसेज लिखना',
};
