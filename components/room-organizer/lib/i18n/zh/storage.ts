import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

const savedLayouts = (count: number): string => plural(count, { other: '{count} 个已保存的布局' });
const restorePoints = (count: number): string => plural(count, { other: '{count} 个恢复点' });
const keptVersions = (count: number): string => plural(count, { other: '{count} 个保留的版本' });
const recoveryCopies = (count: number): string => plural(count, { other: '{count} 个恢复的副本' });
const receivedHouses = (count: number): string => plural(count, { other: '{count} 栋收到的房屋' });
const customSets = (count: number): string => plural(count, { other: '{count} 个自定义套装' });
const parts = (count: number): string => plural(count, { other: '{count} 个部分' });

/** "甲、乙和丙" / "甲、乙或丙". */
function listed(items: readonly string[], last: string): string | undefined {
  return items.length > 1 ? `${items.slice(0, -1).join('、')}${last}${items[items.length - 1]}` : items[0];
}

export const storage: Translation<typeof en> = {
  countSavedLayouts: (p) => savedLayouts(n(p)),
  countRestorePoints: (p) => restorePoints(n(p)),
  countKeptVersions: (p) => keptVersions(n(p)),
  countRecoveryCopies: (p) => recoveryCopies(n(p)),
  countReceivedHouses: (p) => receivedHouses(n(p)),
  countCustomSets: (p) => customSets(n(p)),
  countSettings: (p) => plural(n(p), { other: '{count} 项设置' }),
  contentsHouse: '一栋房屋',
  contentsOnlySettings: '只有设置',
  contentsUnreadable: (p) => `${String(p.held)}；${parts(n(p))}无法读取`,
  restoreTitle: '要从“{file}”恢复吗？',
  restoreBody:
    '其中包含：{contents}。恢复只会添加此浏览器缺少的内容，绝不会替换或删除你的房屋、套装或设置；当前打开的房屋保持不变。较早的恢复点可能会被清除以腾出空间。',
  restoreConfirm: '恢复',

  planImagesNotInBackup:
    '备份已下载，但无法从此浏览器的存储中读取一张平面图图片，所以文件只记录了它的名称，没有包含图片本身。请重新加载后再备份一次；在此之前，这份备份不计入。',
  backupNotJson: '此文件不是备份——它不是 JSON。',
  backupNotOurs: '此文件不是由本编辑器创建的备份。要打开单栋房屋，请使用“布局操作”中的“导入”。',
  backupNewerVersion: '此备份由更新版本的编辑器创建。请重新加载以更新，然后再试一次。',
  failedReceivedHouses: '收到的房屋',
  failedCustomSets: '自定义套装',
  failedSavedLayout: '已保存的布局“{name}”',
  failedRecoveryCopy: '一个恢复的副本',
  failedSetting: '一项设置',
  quotedName: '“{name}”',
  skippedReceived: (p) => `${receivedHouses(n(p))}（${String(p.names)}）：粘贴板已满`,
  skippedCustomSets: (p) => `${customSets(n(p))}：套装已满`,
  skippedCareer: '建筑师职业：替换会保留此浏览器中的职业',
  skippedModeHouse: '另一模式的房屋：替换会保留此浏览器中的房屋',
  skippedRestorePoints: (p) => `${restorePoints(n(p))}：空间不足`,
  skippedKeptVersions: (p) => `${keptVersions(n(p))}：空间不足`,
  skippedRecoveryCopies: (p) => `${recoveryCopies(n(p))}：空间不足`,
  restoreAdded: '已添加：{list}。',
  restoreNothingNew: '没有新内容可添加——此浏览器已包含备份中的所有内容。',
  restoreNothingAdded: '没有添加任何内容。',
  restoreNotAdded: '未添加：{list}。',
  restoreDidntFit: '浏览器存储空间放不下：{list}。',
  restoreInvalid: (p) => `文件中有 ${parts(n(p))}无法读取，已略过。`,
  restoreDropped: (p) =>
    `为腾出空间，已清除 ${plural(n(p), { other: '{count} 个较早的恢复点' })}；这里的其他内容都没有被替换或删除。`,
  restoreNothingReplaced: '这里没有任何内容被替换或删除。',
  // lib/backup-file.ts：替换恢复及其撤销 (#707)
  planLibraryAdded: (p) => `添加了 ${savedLayouts(n(p))}`,
  planLibraryReplaced: (p) => `覆盖了 ${savedLayouts(n(p))}`,
  planLibraryDeleted: (p) => `删除了 ${savedLayouts(n(p))}`,
  planLibraryUnlisted: (p) => `删除了 ${n(p)} 个无法列出的已保存布局`,
  planReceived: '收到的房屋：{before} → {after}',
  planCustomSets: '自定义套装：{before} → {after}',
  planSettings: (p) => `更改了 ${n(p)} 项设置`,
  planOnlyIndex: '重写了已保存布局的列表',
  replaceTitle: '要用“{file}”替换吗？',
  replaceBody:
    '此浏览器中的已保存布局、收到的房屋、自定义套装和设置将与备份一致：{changes}。当前打开的房屋保持不变，恢复点、保留的版本和恢复的副本都会保留。会先为所有被替换或删除的内容建立一份安全副本；在“存储与备份”中点“撤销替换”即可放回。',
  replaceConfirm: '替换',
  replaceNothing: '此浏览器已与“{file}”一致：没有需要替换的内容。',
  replaceDone: '已替换：{changes}。在“存储与备份”中点“撤销替换”可放回原来的内容。',
  replaceDoneNoUndo: '已替换：{changes}。',
  replaceChanged: '没有替换任何内容：提问之后此浏览器的存储发生了变化。请重试。',
  replaceNoVault: '没有替换任何内容：此浏览器无法先保存安全副本。请改用“恢复”来添加缺少的内容。',
  replaceQuota:
    '没有替换任何内容：备份放不进浏览器存储，而替换绝不会为了腾出空间删除恢复点。请在“存储与备份”中删除一些，或用“恢复”添加缺少的内容。',
  replaceAutosaveRoom: '没有替换任何内容：这样会让自动保存没有空间，你正在编辑的房屋将无法再保存。',
  replaceBlocked: '没有替换任何内容：此浏览器阻止了网站存储。',
  replaceUnknown: '没有替换任何内容：浏览器存储拒绝了一次写入。',
  replaceNotRestored: '浏览器存储在中途拒绝了一次写入，无法立即全部放回。在“存储与备份”中点“撤销替换”可放回原来的内容。',
  putBackTitle: '要撤销{age}的替换吗？',
  putBackAgainTitle: '要撤销{age}的放回吗？',
  putBackBody: '此浏览器将回到之前的内容：{changes}。会先为现在的内容建立一份安全副本。',
  putBackConfirm: '放回',
  putBackNothing: '此浏览器已包含安全副本中的内容：没有需要放回的。',
  putBackDone: '已放回：{changes}。',
  putBackUnreadable: '安全副本无法读取，因此没有放回任何内容。',

  reminderNever: '你的房屋只存在于此浏览器中。如果浏览器清除了数据，备份文件仍会保留一份副本。',
  reminderLast: '上次备份：{age}。请备份以保留最新的更改。',
  reminderHomeScreen: '“添加到主屏幕”可以防止你的房屋被清除。',

  libraryRemedy: (p) => {
    const ways = [
      p.kept ? '在“历史”中取消保留一个版本' : null,
      p.layouts ? '删除一些已保存的布局' : null,
      p.image ? '移除平面图图片' : null,
    ].filter((way): way is string => way !== null);
    const list = listed(ways, '或');
    return list ? `请${list}，然后再试一次。` : '请在“存储与备份”中释放一些空间，然后再试一次。';
  },
  librarySaveAutosaveRoom: '这个副本没有保存：它会让自动保存没有空间，正在编辑的房屋将无法继续保存。{remedy}',
  librarySaveQuota: '无法保存布局——浏览器存储空间已满。{remedy}',
  librarySaveBlocked: '无法保存布局——此浏览器禁止网站存储。',
  librarySaveUnknown: '无法保存布局——浏览器存储拒绝了它。',

  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const capped = [
      items > 0 ? `${items} 件物品` : null,
      walls > 0 ? `${walls} 面墙` : null,
      zones > 0 ? `${zones} 个区域` : null,
    ].filter((part): part is string => part !== null);
    return `这栋房屋单层的内容超过了编辑器的上限，因此略过了 ${listed(capped, '和') ?? ''}。`;
  },
  trimmedPorchDoors: (p) => (n(p) === 1 ? '已略过多出的一扇门廊门。' : `已略过 ${n(p)} 扇多余的门廊门。`),
  trimmedWalls: (p) =>
    n(p) === 1 ? '已略过一面长度为零的墙，或重复的门廊后墙。' : `已略过 ${n(p)} 面长度为零或与门廊后墙重复的墙。`,
  trimmedOriginalKept: '原始房屋保留在“管理 → 已保存布局 → 历史”中。',
  keptVersionEvicted: '为了保存你的房屋，已删除保留的版本“{label}”。',
  keptVersionsUnreadableEvicted: '为了保存你的房屋，已删除无法读取的保留版本。',
  downloadWithoutPlanImage: '文件只记录了平面图图片的名称，没有包含图片本身：无法从此浏览器的存储中读取该图片。房屋本身完整无缺。',

  keepMissing: '那个恢复点已不存在：它已被清除以腾出空间。',
  keepUnreadable: '那个恢复点无法读取，所以无法保留。',
  keepFull: '已经保留了 {limit} 个版本。请先取消保留一个。',
  keepTooBig: '没有空间在其他版本旁保留这个版本。请先取消保留一个。',
  keepAutosaveRoom: '保留这个版本会让你的房屋没有空间保存。请先在“存储与备份”中释放一些空间。',
  keepStorage: '无法保留这个版本：浏览器的存储空间已满或被禁用。',
  keepAlready: '这个版本已经保留了。',

  tenantMain: '当前房屋',
  tenantLibrary: '已保存的布局',
  tenantRestorePoints: '恢复点',
  tenantKeptVersions: '保留的版本',
  tenantRecovery: '恢复的副本',
  tenantPasteboard: '收到的房屋',
  tenantCustomSets: '自定义套装',
  tenantSettings: '设置',
  tenantOther: '此地址上的其他网站',
  tenantAlbum: '相册',
  albumPhotos: (p) => plural(n(p), { other: '{count} 张照片' }, 'zh'),
  albumApart: '保存在此浏览器的数据库中，不占用上方的空间。备份不包含照片。',
  sweptBlobs: (p) => plural(n(p), { other: '已从数据库中清除：{count} 个未使用的图片和模型' }, 'zh'),

  planImageGone: '平面图图片已不在此浏览器的存储中（浏览器可能已将其清除）。请恢复包含它的备份，或重新上传。',
  planImageUnreadable: '暂时无法从此浏览器的存储中读取平面图图片。它仍随房屋一起保存：请重新加载后再试。',

  shareTooLarge: '这个链接远大于任何房屋，所以没有打开。',
  shareNewerVersion: '这个链接由更新版本的应用创建，无法在这里打开。请重新加载页面以获取最新版本。',
  shareUnreadable: '这个链接已损坏或不完整——可能在复制时被截断了。',

  exportWithoutPlanImage: '文件保存时没有包含平面图图片，因为无法从此浏览器的存储中读取它。请重新加载后再导出一次。',

  blueprintFailed: '无法绘制蓝图。请关闭一些标签页后重试。',

  customSetDescription: (p) => `${n(p)} 件物品 · 已保存的套装`,

  soundEnable: '开启声音',
  soundAddAmbience: '添加环境音：探索时的雨声、脚步声、鸟鸣和开关门声',
  soundMute: '关闭声音和环境音',
  fileTooLarge: '此文件大小为 {size} MB，远超任何房屋布局（上限为 {limit} MB），因此未打开。',
  fileNotLayout: '布局文件无效：其结构与预期的格式不符。',
};
