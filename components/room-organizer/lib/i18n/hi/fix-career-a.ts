import { fill, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: 'वापस आर्किटेक्ट स्तर {level} पर। फिर से खोलने के लिए स्तर {next} तक पहुँचें: {list}।',
  otherClientsPrice: 'दूसरे ग्राहक ({amount})',
  otherClientsHelp: 'ग्राहकों का एक नया समूह मुफ़्त है; उसके बाद हर बार आपकी करियर कमाई से {amount} लगते हैं।',
  rerollTooPoor: 'दूसरे ग्राहकों के लिए {amount} लगते हैं, और आपकी करियर कमाई {money} है।',
  ateStandingPerDay: (p: MessageParams) => fill('रोज़ {count} बार खड़े-खड़े खाना खाया गया', p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(
      Number(p.count) === 1
        ? '{resident} को रोज़ एक बार सीढ़ियाँ चढ़नी पड़ीं, जिनसे वे बचते हैं'
        : '{resident} को रोज़ {count} बार सीढ़ियाँ चढ़नी पड़ीं, जिनसे वे बचते हैं',
      p
    ),
};
