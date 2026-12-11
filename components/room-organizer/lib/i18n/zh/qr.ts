import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: '二维码',
  buttonHint: '显示这栋房子链接的二维码，在手机上打开',
  arButton: '在手机上用 AR',
  arButtonHint: '这台电脑无法显示 AR：扫描二维码，在手机上打开这栋房子，即可使用 AR',
  shareTitle: '用二维码分享',
  arTitle: '在手机上以 AR 查看',
  shareHint: '用手机相机扫描二维码即可打开这栋房子。',
  arHint: '用手机相机扫描二维码。房子会在手机上打开，“在 AR 中查看”随时可以开始。',
  preparing: '正在生成二维码…',
  codeLabel: '这栋房子链接的二维码',
  linkLabel: '这栋房子的链接',
  copyLink: '复制链接',
  linkCopied: '链接已复制',
  planLeftOut: '链接中不含平面图图片。',
  tooLong: '这栋房子的链接有 {length} 个字符，太长，无法生成二维码（最多 {max} 个）。请改为分享链接或房子文件。',
  tooLargeForLink: '这栋房子太大，无法生成链接，因此也无法生成二维码。请改为分享房子文件。',
  failed: '无法生成二维码。',
  notLoaded: '无法加载二维码生成器。请检查网络连接后重试。',
  noArHere: '此浏览器无法启动 AR。请在 iPhone、iPad 或支持 AR 的 Android 手机上打开链接。',
};
