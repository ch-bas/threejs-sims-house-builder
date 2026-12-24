import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

const savedLayouts = (count: number): string => plural(count, { one: '{count} layout salvo', other: '{count} layouts salvos' });
const restorePoints = (count: number): string =>
  plural(count, { one: '{count} ponto de restauração', other: '{count} pontos de restauração' });
const keptVersions = (count: number): string => plural(count, { one: '{count} versão mantida', other: '{count} versões mantidas' });
const recoveryCopies = (count: number): string =>
  plural(count, { one: '{count} cópia de recuperação', other: '{count} cópias de recuperação' });
const receivedHouses = (count: number): string => plural(count, { one: '{count} casa recebida', other: '{count} casas recebidas' });
const customSets = (count: number): string =>
  plural(count, { one: '{count} conjunto personalizado', other: '{count} conjuntos personalizados' });

export const storage: Translation<typeof en> = {
  // lib/backup-file.ts: what a backup holds, and the restore question
  countSavedLayouts: (p) => savedLayouts(n(p)),
  countRestorePoints: (p) => restorePoints(n(p)),
  countKeptVersions: (p) => keptVersions(n(p)),
  countRecoveryCopies: (p) => recoveryCopies(n(p)),
  countReceivedHouses: (p) => receivedHouses(n(p)),
  countCustomSets: (p) => customSets(n(p)),
  countSettings: (p) => plural(n(p), { one: '{count} configuração', other: '{count} configurações' }),
  contentsHouse: 'uma casa',
  contentsOnlySettings: 'somente configurações',
  contentsUnreadable: (p) =>
    `${String(p.held)}; ${plural(n(p), { one: '{count} parte não pode ser lida', other: '{count} partes não podem ser lidas' })}`,
  restoreTitle: 'Restaurar de “{file}”?',
  restoreBody:
    'Ele contém {contents}. A restauração adiciona o que falta neste navegador e nunca substitui nem exclui suas casas, conjuntos ou configurações; a casa aberta fica como está. Pontos de restauração mais antigos podem ser removidos para liberar espaço.',
  restoreConfirm: 'Restaurar',

  // lib/backup.ts: backups that can't be read, and what a restore did
  planImagesNotInBackup:
    'O backup foi baixado, mas uma imagem de planta não pôde ser lida do armazenamento deste navegador, então o arquivo cita a imagem sem contê-la. Recarregue e faça o backup novamente; até lá, este backup não é contado.',
  backupNotJson: 'Este arquivo não é um backup — não é JSON.',
  backupNotOurs: 'Este arquivo não é um backup feito por este editor. Para abrir uma única casa, use Importar em Ações do layout.',
  backupNewerVersion: 'Este backup foi feito por uma versão mais nova do editor. Recarregue para atualizar e tente novamente.',
  failedReceivedHouses: 'casas recebidas',
  failedCustomSets: 'conjuntos personalizados',
  failedSavedLayout: 'layout salvo “{name}”',
  failedRecoveryCopy: 'uma cópia de recuperação',
  failedSetting: 'uma configuração',
  quotedName: '“{name}”',
  skippedReceived: (p) => `${receivedHouses(n(p))} (${String(p.names)}): a caixa de entrada está cheia`,
  skippedCustomSets: (p) => `${customSets(n(p))}: os conjuntos estão cheios`,
  skippedCareer: 'sua carreira de arquiteto: Substituir mantém a deste navegador',
  skippedModeHouse: 'a casa do outro modo: Substituir mantém a deste navegador',
  skippedRestorePoints: (p) => `${restorePoints(n(p))}: não há espaço ao lado dos seus`,
  skippedKeptVersions: (p) => `${keptVersions(n(p))}: não há espaço ao lado das suas`,
  skippedRecoveryCopies: (p) => `${recoveryCopies(n(p))}: não há espaço ao lado das suas`,
  restoreAdded: 'Adicionado: {list}.',
  restoreNothingNew: 'Nada de novo para adicionar — este navegador já tem tudo o que está no backup.',
  restoreNothingAdded: 'Nada foi adicionado.',
  restoreNotAdded: 'Não adicionado: {list}.',
  restoreDidntFit: 'Não coube no armazenamento do navegador: {list}.',
  restoreInvalid: (p) =>
    plural(n(p), {
      one: '{count} parte do arquivo não pôde ser lida e foi deixada de fora.',
      other: '{count} partes do arquivo não puderam ser lidas e foram deixadas de fora.',
    }),
  restoreDropped: (p) =>
    `Para liberar espaço, ${plural(n(p), {
      one: '{count} ponto de restauração mais antigo foi descartado',
      other: '{count} pontos de restauração mais antigos foram descartados',
    })}; nada mais aqui foi substituído ou excluído.`,
  restoreNothingReplaced: 'Nada aqui foi substituído ou excluído.',
  // lib/backup-file.ts: a Replace restore and its put-back (#707)
  planLibraryAdded: (p) => plural(n(p), { one: '{count} layout salvo adicionado', other: '{count} layouts salvos adicionados' }),
  planLibraryReplaced: (p) => plural(n(p), { one: '{count} layout salvo sobrescrito', other: '{count} layouts salvos sobrescritos' }),
  planLibraryDeleted: (p) => plural(n(p), { one: '{count} layout salvo excluído', other: '{count} layouts salvos excluídos' }),
  planLibraryUnlisted: (p) =>
    plural(n(p), {
      one: '{count} layout salvo que não pode ser listado excluído',
      other: '{count} layouts salvos que não podem ser listados excluídos',
    }),
  planReceived: 'casas recebidas: {before} → {after}',
  planCustomSets: 'conjuntos personalizados: {before} → {after}',
  planSettings: (p) => plural(n(p), { one: '{count} configuração alterada', other: '{count} configurações alteradas' }),
  planOnlyIndex: 'a lista de layouts salvos reescrita',
  replaceTitle: 'Substituir por “{file}”?',
  replaceBody:
    'Os layouts salvos, as casas recebidas, os conjuntos personalizados e as configurações deste navegador vão corresponder ao backup: {changes}. A casa aberta fica como está, e os pontos de restauração, as versões mantidas e as cópias de recuperação são mantidos. Antes, é feita uma cópia de segurança de tudo o que for substituído ou excluído; Desfazer substituição, em Armazenamento e backup, repõe tudo.',
  replaceConfirm: 'Substituir',
  replaceNothing: 'Este navegador já corresponde a “{file}”: nada a substituir.',
  replaceDone: 'Substituído: {changes}. Desfazer substituição, em Armazenamento e backup, repõe o que havia aqui.',
  replaceDoneNoUndo: 'Substituído: {changes}.',
  replaceChanged: 'Nada foi substituído: o armazenamento deste navegador mudou depois da pergunta. Tente novamente.',
  replaceNoVault:
    'Nada foi substituído: este navegador não conseguiu fazer antes uma cópia de segurança. Use Restaurar para adicionar o que falta.',
  replaceQuota:
    'Nada foi substituído: o backup não cabe no armazenamento do navegador, e uma substituição nunca descarta pontos de restauração para liberar espaço. Exclua alguns em Armazenamento e backup ou use Restaurar para adicionar o que falta.',
  replaceAutosaveRoom:
    'Nada foi substituído: não sobraria espaço para o salvamento automático, e a casa que você está editando pararia de ser salva.',
  replaceBlocked: 'Nada foi substituído: este navegador está bloqueando o armazenamento do site.',
  replaceUnknown: 'Nada foi substituído: o armazenamento do navegador recusou uma gravação.',
  replaceNotRestored:
    'O armazenamento do navegador recusou uma gravação no meio do caminho, e nem tudo pôde ser reposto de uma vez. Desfazer substituição, em Armazenamento e backup, repõe o que havia aqui.',
  putBackTitle: 'Desfazer a substituição feita {age}?',
  putBackAgainTitle: 'Desfazer a reposição feita {age}?',
  putBackBody: 'Este navegador volta ao que tinha antes: {changes}. Antes, é feita uma cópia de segurança do que está aqui agora.',
  putBackConfirm: 'Repor',
  putBackNothing: 'Este navegador já tem o que a cópia de segurança tem: nada a repor.',
  putBackDone: 'Reposto: {changes}.',
  putBackUnreadable: 'A cópia de segurança não pode ser lida, então nada foi reposto.',

  // lib/backup-reminder.ts
  reminderNever: 'Suas casas estão apenas neste navegador. Um arquivo de backup guarda uma cópia caso o navegador apague os dados.',
  reminderLast: 'Seu último backup foi {age}. Faça um backup para guardar suas alterações mais recentes.',
  reminderHomeScreen: 'Adicionar à Tela de Início evita que suas casas sejam apagadas.',

  // lib/library.ts: a library save that didn't happen
  libraryRemedy: (p) => {
    const ways = [
      p.kept ? 'deixe de manter uma versão no Histórico' : null,
      p.layouts ? 'exclua alguns layouts salvos' : null,
      p.image ? 'remova a imagem da planta' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} ou ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toUpperCase()}${listed.slice(1)} e tente novamente.`
      : 'Libere espaço em Armazenamento e backup e tente novamente.';
  },
  librarySaveAutosaveRoom:
    'Esta cópia não foi salva: ela não deixaria espaço para o salvamento automático, e a casa que você está editando pararia de ser salva. {remedy}',
  librarySaveQuota: 'Não foi possível salvar o layout — o armazenamento do navegador está cheio. {remedy}',
  librarySaveBlocked: 'Não foi possível salvar o layout — este navegador está bloqueando o armazenamento do site.',
  librarySaveUnknown: 'Não foi possível salvar o layout — o armazenamento do navegador o recusou.',

  // lib/persistence.ts: a load that left something out, and what a save evicted
  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const total = items + walls + zones;
    const capped = [
      items > 0 ? plural(items, { one: '{count} item', other: '{count} itens' }) : null,
      walls > 0 ? plural(walls, { one: '{count} parede', other: '{count} paredes' }) : null,
      zones > 0 ? plural(zones, { one: '{count} zona', other: '{count} zonas' }) : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} e ${capped[capped.length - 1]}` : capped[0];
    // Agreement: masculine as soon as any item is left out; feminine for walls and zones only.
    const feminine = items === 0;
    const left = plural(total, {
      one: feminine ? 'foi deixada de fora' : 'foi deixado de fora',
      other: feminine ? 'foram deixadas de fora' : 'foram deixados de fora',
    });
    return `Esta casa tinha mais do que o editor guarda em um andar, então ${what} ${left}.`;
  },
  trimmedPorchDoors: (p) =>
    n(p) === 1 ? 'Uma segunda porta da varanda foi deixada de fora.' : `${n(p)} portas extras da varanda foram deixadas de fora.`,
  trimmedWalls: (p) =>
    n(p) === 1
      ? 'Uma parede sem comprimento, ou uma segunda parede do fundo da varanda, foi deixada de fora.'
      : `${n(p)} paredes sem comprimento, ou repetindo a parede do fundo da varanda, foram deixadas de fora.`,
  trimmedOriginalKept: 'O original fica guardado em Gerenciar → Layouts salvos → Histórico.',
  keptVersionEvicted: 'Uma versão mantida, “{label}”, foi removida para que sua casa pudesse ser salva.',
  keptVersionsUnreadableEvicted: 'Versões mantidas ilegíveis foram removidas para que sua casa pudesse ser salva.',
  downloadWithoutPlanImage:
    'O arquivo cita sua imagem de planta sem contê-la: a imagem não pôde ser lida do armazenamento deste navegador. A casa em si está completa.',

  // lib/version-history.ts: why a version couldn't be kept
  keepMissing: 'Esse ponto de restauração não existe mais: foi apagado para liberar espaço.',
  keepUnreadable: 'Esse ponto de restauração não pode ser lido, então não pode ser mantido.',
  keepFull: '{limit} versões já estão mantidas. Deixe de manter uma primeiro.',
  keepTooBig: 'Não há espaço para manter esta versão ao lado das outras. Deixe de manter uma primeiro.',
  keepAutosaveRoom: 'Manter esta versão deixaria sua casa sem espaço para salvar. Libere espaço em Armazenamento e backup primeiro.',
  keepStorage: 'Não foi possível manter esta versão: o armazenamento do navegador está cheio ou bloqueado.',
  keepAlready: 'Esta versão já está mantida.',

  // lib/storage-meter.ts: the meter's rows
  tenantMain: 'Casa aberta',
  tenantLibrary: 'Layouts salvos',
  tenantRestorePoints: 'Pontos de restauração',
  tenantKeptVersions: 'Versões mantidas',
  tenantRecovery: 'Cópias de recuperação',
  tenantPasteboard: 'Casas recebidas',
  tenantCustomSets: 'Conjuntos personalizados',
  tenantSettings: 'Configurações',
  tenantOther: 'Outros sites neste endereço',
  tenantAlbum: 'Álbum de fotos',
  albumPhotos: (p) => plural(n(p), { one: '{count} foto', other: '{count} fotos' }, 'pt'),
  albumApart: 'Fica no banco de dados deste navegador, fora do espaço acima. Os backups não incluem fotos.',
  sweptBlobs: (p) => plural(n(p), { one: 'Removido do banco de dados: {count} imagem ou modelo sem uso', other: 'Removidos do banco de dados: {count} imagens e modelos sem uso' }, 'pt'),

  // lib/plan-image-ref.ts
  planImageGone:
    'A imagem da planta não está mais no armazenamento deste navegador (o navegador pode tê-la apagado). Restaure um backup que a tenha ou envie a imagem novamente.',
  planImageUnreadable:
    'A imagem da planta não pôde ser lida do armazenamento deste navegador agora. Ela continua salva com a casa: recarregue para tentar novamente.',

  // lib/share.ts: a link that didn't open
  shareTooLarge: 'Este link é muito maior do que qualquer casa, então não foi aberto.',
  shareNewerVersion:
    'Este link foi criado por uma versão mais nova do app, então não pode ser aberto aqui. Recarregue a página para obter a versão mais recente.',
  shareUnreadable: 'Este link está quebrado ou incompleto — ele pode ter sido cortado ao ser copiado.',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'O arquivo foi salvo sem a imagem da planta, que não pôde ser lida do armazenamento deste navegador. Recarregue e exporte novamente.',

  // lib/blueprint.ts
  blueprintFailed: 'Não foi possível desenhar o projeto. Feche algumas abas e tente novamente.',

  // lib/custom-sets.ts: a saved set's line in the sets list
  customSetDescription: (p) => `${plural(n(p), { one: '{count} item', other: '{count} itens' })} · conjunto salvo`,

  // lib/view-options.ts: the sound tile
  soundEnable: 'Ativar sons',
  soundAddAmbience: 'Adicionar ambiente: chuva, passos, pássaros e portas em EXPLORAR',
  soundMute: 'Silenciar sons e ambiente',
  // lib/file-io.ts: why a file didn't open (inside importFailedBecause)
  fileTooLarge: 'Este arquivo tem {size} MB, muito mais do que qualquer layout de casa (o limite é {limit} MB), então não foi aberto.',
  fileNotLayout: 'Arquivo de layout inválido: a estrutura não corresponde ao esquema esperado.',
};
