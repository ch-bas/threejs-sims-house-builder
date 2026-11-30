import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** 门的开启方式（中文动词不分单复数）。 */
const OPENS: Readonly<Record<string, string>> = {
  swing: '推开',
  slide: '滑开',
  fold: '折叠打开',
  lift: '向上打开',
  mixed: '打开',
};

function opens(how: MessageParams[string] | undefined): string {
  return OPENS[String(how)] ?? OPENS.mixed!;
}

export const refusals: Translation<typeof en> = {
  collisionBounds: '它有一部分在房间外面。',
  collisionBuilding: '户外物品要放在房屋外面。',
  collisionPorch: '它在门廊里，而门廊在房屋外面。',
  collisionStairwell: '它在楼梯井的开口上方。',
  collisionPartition: '它在一面内墙里。',
  collisionItem: '它与“{item}”重叠。',
  collisionAnotherItem: '它与另一件物品重叠。',

  pocketInOuterWall: '内藏推拉门要滑进内墙里：请把它放在内墙上。',
  railPastEnd: '谷仓门的滑轨会超出墙的尽头。',
  pocketPastEnd: '内藏推拉门的门槽会超出墙的尽头。',
  railAcrossPorch: '谷仓门的滑轨会穿过门廊。',
  pocketAcrossPorch: '内藏推拉门的门槽会穿过门廊。',
  railAcrossItem: '谷仓门的滑轨会穿过“{item}”。',
  pocketAcrossItem: '内藏推拉门的门槽会穿过“{item}”。',
  railIntoWall: '谷仓门的滑轨会撞到一面墙。',
  pocketIntoWall: '内藏推拉门的门槽会撞到一面墙。',
  itemInRail: '“{item}”会挡住谷仓门的滑轨。',
  itemInPocket: '“{item}”会挡住内藏推拉门的门槽。',

  fundsPlainAmount: '资金只能填写纯数字金额，例如 {amount}',
  fundsUpTo: '资金最多为 {amount}',
  fundsStartAt: '资金最少为 {amount}',
  floorCloneOverBudget: '复制“{floor}”需要购买 {amount} 的家具。{reason}',
  templateOverBudget: '超出预算：“{template}”需要 {price}，卖回这栋房屋后还剩 {left}',
  overBudget: '超出预算：还剩 {left}',

  doorSwingBlocked: (p: MessageParams) => `门${opens(p.how)}的范围内有：${String(p.names)}。`,
  itemInDoorSwing: (p: MessageParams) =>
    `它${p.hung ? '挂' : '放'}在${String(p.names)}${opens(p.how)}的范围内。`,

  dormersOnL: '老虎窗只能设在矩形房屋的屋顶上。请先移除老虎窗，再切角。',
  dormersNeedRectangle: '老虎窗只能设在矩形房屋的屋顶上：请先填补切角，再添加老虎窗。',
  cutoutThroughEntrance: '这个切角会穿过凹入式入口。请先移动入口。',
  stairsInCorner: '“{item}”在那个角落里。请先移动它。',
  noClearSpot: '已经没有空位可以放“{item}”了。请先腾出空间或移除它。',
  wouldLandOn: '“{item}”会落在“{other}”上。请先移动其中一个。',
  lockedWouldMove: '“{item}”已锁定，但必须移动。请先解锁。',
  cutoutWings: '切角后，房屋的每一翼都要保留 {length}。',
  resizeWings: '在切角旁边，房屋的每一翼都要保留 {length}。',

  groundNoteTooSmall: '空出来的部分太少',
  groundNoteOnHouse: '被房屋盖住了',
  groundNoteOnSteps: '被门廊台阶盖住了',
  groundNoteByNeighbour: '那里是邻居的房屋',
  groundNoteOffLot: '超出了地块（房屋周围 {margin} m）',
  groundNoteOnPavement: '在人行道上',
  groundTooSmall: '太小了，铺不成花园地面：每个方向至少拖出 30 cm。',
  groundOnHouse: '花园地面要铺在房屋周围的地块上，不能铺在房屋上。',
  groundOnSteps: '那里是门廊台阶：请铺在台阶旁边。',
  groundByNeighbour: '那里是邻居的房屋。',
  groundOffLot: '花园地面只能铺在地块上，距离房屋 {margin} m 以内。',
  groundOnPavement: '人行道一直延伸到前墙：没有前院可以铺。',
  groundOnSurface: '这与另一块花园地面重叠。',
  groundTooMany: '一个地块最多只能有 {max} 块花园地面：请先移除一块。',

  stampWallsThere: '那些墙已经在那里了。',
  stampAcrossPorch: '房间不能跨过门廊：门廊在房屋外面。',
  stampAcrossCorner: '房间不能跨过切角：那里在房屋外面。',
  floorWallsFull: '这一层的墙已经达到上限。',

  noRoomHere: '那里没有封闭的房间。',
  roomWithHoles: '里面有楼梯井或其他房间的房间暂时还不能移动。',
  roomAgainstPorch: '靠着门廊或楼梯井的房间只能留在原处。',
  stairsStayWithRoom: '“{item}”不能随房间一起移动：请单独移动楼梯。',
  lockedInRoom: '“{item}”已锁定：解锁后才能移动这个房间。',
  roomWontFit: '房间放在那里会超出房屋。',
  roomOnPorch: '房间不能放在门廊上或楼梯井上方。',
  roomOnZone: '房间会落在“{zone}”上。',
  copyOnItself: '副本会落在房间自己身上。',
  wallThroughRoom: '那里会有另一面墙穿过房间。',
  storeyWallsFull: '这一层的墙已经达到上限。',
  storeyItemsFull: '这一层的物品已经达到上限。',
  storeyZonesFull: '这一层的区域已经达到上限。',
  itemLeavesWall: '“{item}”在那里会脱离它所在的墙。',
  itemInOuterWall: '“{item}”在那里会嵌进外墙。',
  itemOutsideHouse: '“{item}”在那里会跑到房屋外面。',
  zoneWontFit: '“{zone}”放在那里不能作为区域。',
  itemWouldOverlap: '“{item}”在那里会与其他东西重叠。',
  decorOverOpening: '“{decor}”会挡住“{opening}”。',
  noFreeSpot: '这里和旁边都没有空位放副本。',
  noFreeSpotBecause: '这里和旁边都没有空位放副本。{reason}',

  openingOnWallAxis: '“{item}”必须与所在墙对齐：只能整体翻转。',
  wallItemWontFit: '“{item}”放不下那面墙了：请先移动它。',
  wallBothWontFit: '“{first}”和“{second}”无法同时放在那面墙上了：请先移动其中一个。',
  wallDecorOverOpening: '“{decor}”会挡住“{opening}”：请先移动其中一个。',
  porchWallMoves: '门廊的后墙会随入口一起移动。',
  wallTooShort: '这样会留下一段太短、立不住的墙。',
  wallThroughPorch: '墙不能穿过门廊：门廊在房屋外面。',
  wallThroughCorner: '墙不能穿过切角：那里在房屋外面。',
  wallOnWall: '这样会让两面墙叠在一起。',
  wallPastOutside: '从这里画 {length} 的墙会超出外墙。',
  porchWallGoes: '门廊的后墙随入口存在：请改为移除入口。',

  entranceTooNarrow: '这面前墙放不下凹入式入口——请把房屋加宽。',
  entranceTooShallow: '这栋房屋放不下凹入式入口——请把房屋加深。',
  entranceNoStreetStorey: '没有与街道齐平的楼层——请降低街道，或在其上方添加楼层。',
  entranceTooLow: '与街道齐平的楼层太矮，放不下门廊。',
  entranceCutoutClash: '凹入式入口碰到了房屋的切角——请沿墙移动它。',

  gardenOnGround: '花园物品只能放在底层',
  closeDialogFirst: '请先关闭打开的对话框，再试一次这个文件。',
  backupTooLarge: '此备份过大，无法在此打开（{size} MB；备份最大 {limit} MB）。',
  dropOneFile: '一次只能拖入一个文件。',
  openOneFile: '一次只能打开一个文件。',
  dropNotHouseFile: '“{file}”不是房屋文件。请拖入 .json 房屋文件或备份。',
  openNotHouseFile: '“{file}”不是房屋文件。请打开 .json 房屋文件或备份。',
  notWhileExploring: '探索时不能修改——请切换到“设计”或“布置”来修改房屋',
  notWhileTouring: '这是分享的房屋——点“保存副本”后才能编辑',

  zoneOnPorch: '门廊在房屋外面，所以不能设为区域。',
  zoneInCorner: '那个角落在房屋外面，所以不能设为区域。',

  dimensionsFull: '一个楼层最多只能固定 {max} 个尺寸：请先取消固定一个。',
  dimensionCantPin: '这个测量无法固定。',
  dimensionPinned: '已在平面图上固定 {length}',
  dimensionUnpinned: '已取消固定尺寸。',

  runLabel: '{length} · {count} × {item}',
  runBlocked: '“{item}”挡住了',
};
