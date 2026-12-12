import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'यह मंज़िल कमरे के नोट नहीं ले सकती: एक मंज़िल पर ज़्यादा से ज़्यादा {max} नोट रह सकते हैं।',
  houseNotesFull: 'यह घर कमरे के नोट नहीं ले सकता: एक घर में ज़्यादा से ज़्यादा {max} नोट रह सकते हैं।',
  storeyPinsFull: 'यह मंज़िल कमरे के पिन किए गए माप नहीं ले सकती: एक मंज़िल पर ज़्यादा से ज़्यादा {max} रह सकते हैं।',
};
