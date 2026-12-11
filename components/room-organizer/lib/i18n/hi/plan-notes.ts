import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');

export const planNotes: Translation<typeof en> = {
  title: 'नक्शे पर नोट',
  intro: '2D नक्शे पर छोटे नोट। ये नक्शे के साथ प्रिंट और एक्सपोर्ट होते हैं।',
  addNotes: 'नोट जोड़ें',
  stopAdding: 'नोट जोड़ना बंद करें',
  showNotes: 'नोट दिखाएँ',
  none: 'इस मंज़िल पर अभी कोई नोट नहीं है।',
  editNote: 'नोट बदलें: {text}',
  deleteNote: 'नोट हटाएँ: {text}',
  chipPointer: 'नोट जोड़ने के लिए नक्शे पर क्लिक करें, या किसी नोट को खिसकाने के लिए उसे खींचें',
  chipTouch: 'नोट जोड़ने के लिए नक्शे पर टैप करें, या किसी नोट को खिसकाने के लिए उसे खींचें',
  newNote: 'नया नोट',
  editTitle: 'नोट बदलें',
  textLabel: 'नोट का पाठ',
  placeholder: 'उदाहरण: सॉकेट की ऊँचाई जाँचें',
  save: 'सहेजें',
  cancel: 'रद्द करें',
  delete: 'हटाएँ',
  full: 'इस मंज़िल पर पहले से {max} नोट हैं। नया जोड़ने के लिए एक हटाएँ।',
  houseFull: 'इस घर में पहले से {max} नोट हैं। नया जोड़ने के लिए एक हटाएँ।',
  outside: 'नोट दीवारों के अंदर ही रखे जा सकते हैं।',
  added: 'नोट जोड़ा गया।',
  saved: 'नोट सहेजा गया।',
  moved: 'नोट खिसकाया गया।',
  deleted: 'नोट हटाया गया।',
  stepNote: (p) => `नक्शे का नोट बदलना${on(p)}`,
};
