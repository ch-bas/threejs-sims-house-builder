/**
 * The 404 page's words in each language (#1159), for app/not-found.tsx, a
 * server component: nothing here ships as JS. The page carries the table in
 * a <meta> (lib/boot-text `bootTextMetaScript`), out of every other page's
 * RSC payload. The tab title is "<prefix> · <the language's documentTitle>".
 */
import { LANG_TAGS, type Lang, type Message } from './i18n/core';
import { common as de } from './i18n/de/common';
import { common as es } from './i18n/es/common';
import { common as fr } from './i18n/fr/common';
import { common as hi } from './i18n/hi/common';
import { common as id } from './i18n/id/common';
import { common as ja } from './i18n/ja/common';
import { common as pt } from './i18n/pt/common';
import { common as tr } from './i18n/tr/common';
import { common as zh } from './i18n/zh/common';
import type { BootTable } from './boot-text';

type Other = Exclude<Lang, 'en'>;

/** A dictionary's plain text (documentTitle takes no parameters). */
const text = (message: Message): string => (typeof message === 'string' ? message : message({}));

const DOCUMENT_TITLES: Readonly<Record<Other, string>> = {
  de: text(de.documentTitle),
  tr: text(tr.documentTitle),
  fr: text(fr.documentTitle),
  zh: text(zh.documentTitle),
  ja: text(ja.documentTitle),
  id: text(id.documentTitle),
  es: text(es.documentTitle),
  pt: text(pt.documentTitle),
  hi: text(hi.documentTitle),
};

/** Heading, text, link, then the tab title's "Page not found". */
const WORDS: Readonly<Record<Other, readonly [string, string, string, string]>> = {
  de: [
    'Hier ist nichts gebaut',
    'Diese Seite gibt es nicht. Geh zurück zum Hausplaner und bau weiter an deinem Haus.',
    'Zurück zum Hausplaner',
    'Seite nicht gefunden',
  ],
  tr: [
    'Burada inşa edilmiş bir şey yok',
    'Bu sayfa mevcut değil. Evinizi yapmaya devam etmek için ev inşa aracına dönün.',
    'Ev inşa aracına dönün',
    'Sayfa bulunamadı',
  ],
  fr: [
    'Rien n’est construit ici',
    'Cette page n’existe pas. Revenez au constructeur pour continuer votre maison.',
    'Retour au constructeur',
    'Page introuvable',
  ],
  zh: ['这里什么也没建', '此页面不存在。返回房屋建造器，继续建造你的房子。', '返回建造器', '页面未找到'],
  ja: [
    'ここには何も建っていません',
    'このページは存在しません。ハウスビルダーに戻って、家づくりを続けましょう。',
    'ビルダーに戻る',
    'ページが見つかりません',
  ],
  id: [
    'Belum ada yang dibangun di sini',
    'Halaman ini tidak ada. Kembali ke pembuat rumah untuk melanjutkan rumah Anda.',
    'Kembali ke pembuat rumah',
    'Halaman tidak ditemukan',
  ],
  es: [
    'Aquí no hay nada construido',
    'Esta página no existe. Vuelve al constructor para seguir con tu casa.',
    'Volver al constructor',
    'Página no encontrada',
  ],
  pt: [
    'Nada construído aqui',
    'Esta página não existe. Volte ao construtor para continuar sua casa.',
    'Voltar ao construtor',
    'Página não encontrada',
  ],
  hi: [
    'यहाँ कुछ नहीं बना है',
    'यह पेज मौजूद नहीं है। अपना घर बनाना जारी रखने के लिए निर्माता पर वापस जाएँ।',
    'निर्माता पर वापस जाएँ',
    'पेज नहीं मिला',
  ],
};

/** The table's tab title entry. */
export const NOT_FOUND_TITLE_AT = 3;

/** By `<html lang>` tag: heading, text, link, tab title (`data-boot` 0–2, then the title). */
export const NOT_FOUND_TEXT: BootTable = Object.fromEntries(
  (Object.keys(WORDS) as Other[]).map((lang) => {
    const [heading, body, link, notFound] = WORDS[lang];
    return [LANG_TAGS[lang], [heading, body, link, `${notFound} · ${DOCUMENT_TITLES[lang]}`]];
  })
);
