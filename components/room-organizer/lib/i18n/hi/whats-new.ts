import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: 'नया क्या है',
  version: 'संस्करण {version}',
  dismiss: '“नया क्या है” बंद करें',
  bringBack: 'व्यू विकल्प → सहायता से यह फिर दिखेगा।',
  showMe: 'दिखाएँ',
};
