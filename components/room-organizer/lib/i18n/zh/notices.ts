import type { MessageParams, Translation } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  screenshotFailed: '无法导出截图——图像编码失败。',
  glbFailed: 'GLB 导出失败。',
  shareFileButton: '分享文件',
  downloadFileButton: '下载文件',
  shareFileName: '以文件形式分享房屋',
  downloadFileName: '以文件形式下载房屋',
  houseFileSent: '房屋文件已发送。',
  tooLargeShareFile: '这个布局太大，分享链接装不下。请改为以文件形式分享。',
  tooLargeDownloadFile: '这个布局太大，分享链接装不下。请下载为文件，再发送该文件。',
  linkSent: '分享链接已发送。',
  linkSentPlanLeftOut: '分享链接已发送。为了让链接简短，未包含平面图图片；文件中会保留它。',
  linkCopied: '分享链接已复制到剪贴板。',
  linkCopiedPlanLeftOut: '分享链接已复制到剪贴板。为了让链接简短，未包含平面图图片；文件中会保留它。',
  copyLink: '复制此分享链接：',
  shareAction: '分享',
  shareActionName: '分享此链接',
  importFailedBecause: '导入失败：{reason}',
  importFailed: '布局导入失败。请检查文件格式。',

  replaceTitle: '要用{incoming}替换当前的房屋吗？',
  templateLabel: '“{name}”模板',
  sellBackNote: '开启严格预算时，家具按 {rate}% 卖回。',
  sellBackNoteOff: '严格预算关闭时，关闭前已有的家具仍按 {rate}% 卖回，损失记下，重新开启后计入。',
  replaceTitleNamed: '要用“{name}”替换当前的房屋吗？',
  replaceTitleNamedFrom: '要用{time} 的“{name}”替换当前的房屋吗？',
  replaceTitleRestorePoint: '要用{time} 的恢复点替换当前的房屋吗？',
  replaceTitleRecovered: '要用恢复的副本替换当前的房屋吗？',
  replaceTitleImported: '要用导入的“{name}”替换当前的房屋吗？',
  replaceTitleTemplate: '要用“{template}”模板替换当前的房屋吗？',
  replaceTitleChallenge: '要用“{challenge}”挑战替换当前的房屋吗？',
  replaceBody: '撤销可以恢复它，它也会保留在“管理 → 已保存布局 → 历史”中。{note}',
  replaceBodyOpening: '已保存的房屋仍在打开中。它会保留在“管理 → 已保存布局 → 历史”中。{note}',
  replaceConfirm: '替换',

  templateSoldBack: '被替换的家具已按 {rate}% 卖回：损失 {amount}。',
  templateBookedLater: '被替换的家具已按 {rate}% 卖回：{amount} 已记下，严格预算重新开启后计入。',
  challengeFundsNote: '挑战自带资金 {funds}，并开启严格预算；这栋房屋的资金会随房屋一起恢复。',

  sharedHouseName: '分享的房屋',
  keptTourCopy: '已保存“{name}”的副本：今后会保存在此浏览器中。',
  keptTourCopyAside: '已保存“{name}”的副本：今后会保存在此浏览器中。之前的房屋作为恢复的副本保留在“管理 → 已保存布局 → 历史”中。',

  openingHouseKept: '已保存的房屋当时仍在打开中，所以它的副本保留在“管理 → 已保存布局 → 历史”中。',
  editsWhileOpening: '已保存的房屋已打开完毕，加载期间所做的更改没有保留。',
  noRoomToKeepYours:
    '没有空间先保留你自己房屋的副本，所以没有做任何更改。请在“管理 → 存储与备份”中释放空间（“建造自己的房屋”会打开你的房屋），然后再次打开链接。',
  copyNotSavedQuota: '存储空间已满：副本无法保存，所以没有做任何更改。请在“管理 → 存储与备份”中释放空间，然后再次打开链接。',
  copyNotSavedBlocked: '此浏览器禁止网站存储，所以无法在这里保留副本。没有做任何更改。',
  copyNotSavedUnknown: '副本无法保存，所以没有做任何更改。请稍后再试。',
  copyNotSavedNewer:
    '更新版本的编辑器保存过你的房屋，所以这一份没有替换它。出现提示时（或在保存状态下）选择“仍然保存到这里”，然后再次保存副本。',
  savedHouseUnreadable: '已保存的房屋无法打开，所以副本保留在“管理 → 已保存布局 → 历史”中。',
  openedWithoutPlan: '房屋已打开，但没有平面图。{reason}',
  sharedHouseCrashed: '分享的房屋出错，无法显示，所以已打开你自己的房屋。',
  sharedLinkTooLarge: '这个分享链接远大于任何房屋，所以没有打开。你自己的房屋没有变化。',
  shareFailedOwnUnchanged: '{reason}你自己的房屋没有变化。',

  updateNewer: '新版本已就绪',
  updateStale: '此标签页使用的是旧版本',
  updateReload: '重新加载',
  updateActionName: '重新加载以打开新版本',
  updateNotSaved: '最近的更改还没有保存，所以页面没有重新加载。请检查保存状态，然后再试一次。',
  updateNewerSaved: '另一个标签页保存了更新版本的房屋，所以页面没有重新加载。请选择“仍然保存到这里”，或先重新加载那个标签页。',
  updateStuck: '新版本没有启动，所以没有做任何更改。请稍后再点“重新加载”。',
  updateNotNow: '请先完成手头的操作，再重新加载以更新。',

  arMakerNotLoaded: '无法加载 AR 模型生成器。请检查网络连接后重试。',
  arModelFailed: '无法生成这栋房屋的 AR 模型。',

  photoFailed: '无法保存照片——图像编码失败。',
  albumFullTitle: '相册为每栋房屋保留 {cap} 张照片',
  albumFullBody: (p: MessageParams): string =>
    Number(p.count) === 1 ? '保留这张照片会删除最早的一张。' : `保留这张照片会删除最早的 ${p.count} 张。`,
  albumFullConfirm: '保留并删除',
  albumFullKeepsFirst: '这栋房屋的第一张照片始终保留，用于“之前 / 之后”。',

  setStorageFull: '无法保存套装——浏览器存储空间已满。',
  setSaved: '已将“{name}”保存到“家具套装”。',

  roomCopied: '已复制“{name}”：“粘贴房间”可以把它放到任意楼层。',

  backupFailed: '无法写入备份文件。没有记录为已备份。',
  backupLeftOut: (p: MessageParams): string =>
    `有 ${p.count} 个已保存的布局无法读取，未包含在备份中。${Number(p.count) === 1 ? '它' : '它们'}仍保留在此浏览器中。`,
  backUp: '备份',
  backUpName: '将所有房屋备份到一个文件',

  fileStillOpening: '还有一个文件正在打开。',
  fileUnreadable: '无法读取该文件。',

  engineFailed: '3D 引擎加载失败。',
  noWebgl: '当前环境不支持 WebGL。请开启硬件加速，或换用其他浏览器。',
  rendererFailed: 'WebGL 渲染器初始化失败。',

  overBudgetPurchase: '这笔 {price} 的购买会超出 {budget} 的预算。仍然放置吗？',
  overBudgetRun: '这 {count} 件共 {price}，会超出 {budget} 的预算。仍然铺设吗？',
  placeAnyway: '仍然放置',
  layAnyway: '仍然铺设',
  surpriseReplaceTitle: '要用随机惊喜布局替换此楼层上的家具吗？',
  surpriseReplaceBody: '墙、楼梯和花园都会保留。撤销可以恢复家具。',
  surpriseMe: '随机惊喜',
  overBudgetSurprise: '这个 {price} 的惊喜布局会超出 {budget} 的预算。仍然放置吗？',
  surpriseHouseChanged: '询问期间房屋发生了变化，所以没有替换任何东西。请再试一次“随机惊喜”。',

  newerSaveTitle: '这栋房屋上次由 {stamp} 版本保存，比当前版本（{current}）更新。',
  newerSaveBody: '在这里保存可能会丢失只有更新版本才认识的细节。',
  newerSaveBodyReload: '在这里保存可能会丢失只有更新版本才认识的细节。新版本已就绪：重新加载页面即可打开。',
  saveHereAnyway: '仍然保存到这里',
  notNow: '以后再说',
  newerLibraryNote: '它由更新的版本（{savedBy}）保存，比当前版本（{current}）新，因此可能缺少只有该版本才认识的细节。',
};
