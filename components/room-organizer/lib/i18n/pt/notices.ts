import { type MessageParams, type Translation, plural } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  // hooks/use-import-export.ts
  screenshotFailed: 'Não foi possível exportar a captura de tela — a imagem não pôde ser codificada.',
  glbFailed: 'A exportação GLB falhou.',
  shareFileButton: 'Compartilhar arquivo',
  downloadFileButton: 'Baixar arquivo',
  shareFileName: 'Compartilhar a casa como arquivo',
  downloadFileName: 'Baixar a casa como arquivo',
  houseFileSent: 'Arquivo da casa enviado.',
  tooLargeShareFile: 'Este layout é grande demais para caber em um link de compartilhamento. Compartilhe-o como arquivo.',
  tooLargeDownloadFile:
    'Este layout é grande demais para caber em um link de compartilhamento. Baixe-o como arquivo e envie o arquivo.',
  linkSent: 'Link de compartilhamento enviado.',
  linkSentPlanLeftOut:
    'Link de compartilhamento enviado. A imagem da planta ficou de fora para manter o link curto; o arquivo a mantém.',
  linkCopied: 'Link de compartilhamento copiado para a área de transferência.',
  linkCopiedPlanLeftOut:
    'Link de compartilhamento copiado para a área de transferência. A imagem da planta ficou de fora para manter o link curto; o arquivo a mantém.',
  copyLink: 'Copie este link de compartilhamento:',
  shareAction: 'Compartilhar',
  shareActionName: 'Compartilhar este link',
  importFailedBecause: 'A importação falhou: {reason}',
  importFailed: 'Não foi possível importar o layout. Verifique o formato do arquivo.',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: 'Substituir sua casa atual por {incoming}?',
  templateLabel: 'o modelo {name}',
  sellBackNote: ' Com o orçamento rígido ativado, os móveis são revendidos por {rate}%.',
  sellBackNoteOff: ' Com o orçamento rígido desativado, os móveis que já estavam lá ao desativá-lo continuam sendo revendidos por {rate}%, registrado para quando ele for reativado.',
  replaceTitleNamed: 'Substituir sua casa atual por “{name}”?',
  replaceTitleNamedFrom: 'Substituir sua casa atual por “{name}” de {time}?',
  replaceTitleRestorePoint: 'Substituir sua casa atual pelo ponto de restauração de {time}?',
  replaceTitleRecovered: 'Substituir sua casa atual pela cópia recuperada?',
  replaceTitleImported: 'Substituir sua casa atual pela importada “{name}”?',
  replaceTitleTemplate: 'Substituir sua casa atual pelo modelo {template}?',
  replaceTitleChallenge: 'Substituir sua casa atual pelo desafio {challenge}?',
  replaceBody: 'Desfazer a traz de volta, e ela fica guardada em Gerenciar → Layouts salvos → Histórico.{note}',
  replaceBodyOpening: 'Sua casa salva ainda está abrindo. Ela fica guardada em Gerenciar → Layouts salvos → Histórico.{note}',
  replaceConfirm: 'Substituir',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'Os móveis substituídos foram revendidos por {rate}%: {amount} de prejuízo.',
  templateBookedLater: 'Os móveis substituídos foram revendidos por {rate}%: {amount} registrados para quando o orçamento rígido for reativado.',
  challengeFundsNote:
    ' O desafio traz os próprios fundos, {funds}, com o orçamento rígido ativado; os fundos desta casa voltam junto com ela.',

  // hooks/use-house-loading.ts
  sharedHouseName: 'a casa compartilhada',
  keptTourCopy: 'Você ficou com uma cópia de “{name}”: ela agora é salva aqui.',
  keptTourCopyAside:
    'Você ficou com uma cópia de “{name}”: ela agora é salva aqui. Sua casa anterior fica guardada como cópia recuperada em Gerenciar → Layouts salvos → Histórico.',

  // hooks/use-layout-persistence.ts
  openingHouseKept: 'Sua casa salva ainda estava abrindo, então uma cópia dela fica guardada em Gerenciar → Layouts salvos → Histórico.',
  editsWhileOpening: 'Sua casa salva terminou de abrir, então as alterações feitas durante o carregamento não foram mantidas.',
  noRoomToKeepYours:
    'Não há espaço para guardar antes uma cópia da sua própria casa, então nada foi alterado. Libere espaço em Gerenciar → Armazenamento e backup (Construir a sua abre a sua casa) e abra o link novamente.',
  copyNotSavedQuota:
    'Armazenamento cheio: a cópia não pôde ser salva, então nada foi alterado. Libere espaço em Gerenciar → Armazenamento e backup e abra o link novamente.',
  copyNotSavedBlocked: 'Este navegador bloqueia o armazenamento do site, então não é possível guardar uma cópia aqui. Nada foi alterado.',
  copyNotSavedUnknown: 'A cópia não pôde ser salva, então nada foi alterado. Tente novamente em instantes.',
  copyNotSavedNewer:
    'Uma versão mais recente do editor salvou sua casa, então esta não a substituiu. Escolha Salvar aqui mesmo assim quando for perguntado (ou no status de salvamento) e use Ficar com uma cópia novamente.',
  savedHouseUnreadable: 'Não foi possível abrir sua casa salva, então uma cópia foi guardada em Gerenciar → Layouts salvos → Histórico.',
  openedWithoutPlan: 'A casa abriu sem a planta. {reason}',
  sharedHouseCrashed: 'A casa compartilhada encontrou um erro e não pôde ser exibida, então sua própria casa está aberta.',
  sharedLinkTooLarge: 'Este link compartilhado é muito maior do que qualquer casa, então não foi aberto. Sua própria casa não foi alterada.',
  shareFailedOwnUnchanged: '{reason} Sua própria casa não foi alterada.',

  // hooks/use-update-prompt.ts
  updateNewer: 'Uma nova versão está pronta',
  updateStale: 'Esta aba está em uma versão mais antiga',
  updateReload: 'Recarregar',
  updateActionName: 'Recarregar para abrir a nova versão',
  updateNotSaved: 'Sua última alteração ainda não foi salva, então a página não foi recarregada. Verifique o status de salvamento e tente novamente.',
  updateNewerSaved:
    'Outra aba salvou uma versão mais recente da sua casa, então a página não foi recarregada. Escolha Salvar aqui mesmo assim ou recarregue aquela aba primeiro.',
  updateStuck: 'A nova versão não iniciou, então nada foi alterado. Tente Recarregar novamente em instantes.',
  updateNotNow: 'Termine o que está fazendo e depois recarregue para atualizar.',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'Não foi possível carregar o gerador de modelos de RA. Verifique sua conexão e tente novamente.',
  arModelFailed: 'Não foi possível gerar o modelo de RA desta casa.',

  // hooks/use-photo-mode.ts
  photoFailed: 'Não foi possível salvar a foto — a imagem não pôde ser codificada.',
  albumFullTitle: 'O álbum guarda {cap} fotos de cada casa',
  albumFullBody: (p: MessageParams): string =>
    plural(
      Number(p.count),
      {
        one: 'Guardar esta remove a foto mais antiga.',
        other: 'Guardar esta remove as {count} fotos mais antigas.',
      },
      'pt',
    ),
  albumFullConfirm: 'Guardar e remover',
  albumFullKeepsFirst: 'A primeira foto da casa sempre fica, para “Antes / depois”.',

  // hooks/use-selection-actions.ts
  setStorageFull: 'Não foi possível salvar o conjunto — o armazenamento do navegador está cheio.',
  setSaved: '“{name}” foi salvo em Conjuntos de móveis.',

  // hooks/use-room-transfer.ts
  roomCopied: 'Cômodo copiado: {name}. Colar cômodo o coloca em qualquer andar.',

  // hooks/use-backup-reminder.ts
  backupFailed: 'Não foi possível gravar o arquivo de backup. Nada foi registrado como salvo em backup.',
  backupLeftOut: (p: MessageParams): string =>
    plural(
      Number(p.count),
      {
        one: '{count} layout salvo não pôde ser lido e não está no backup. Ele continua neste navegador.',
        other: '{count} layouts salvos não puderam ser lidos e não estão no backup. Eles continuam neste navegador.',
      },
      'pt',
    ),
  backUp: 'Fazer backup',
  backUpName: 'Fazer backup de todas as casas em um arquivo',

  // hooks/use-file-drop.ts
  fileStillOpening: 'Um arquivo ainda está abrindo.',
  fileUnreadable: 'Não foi possível ler esse arquivo.',

  // hooks/use-three-scene.ts
  engineFailed: 'Não foi possível carregar o motor 3D.',
  noWebgl: 'O WebGL não é compatível com o seu ambiente. Ative a aceleração de hardware ou use outro navegador.',
  rendererFailed: 'Não foi possível inicializar o renderizador WebGL.',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: 'Esta compra de {price} ultrapassa o orçamento de {budget}. Posicionar mesmo assim?',
  overBudgetRun: 'Estas {count} peças custam {price} e ultrapassam o orçamento de {budget}. Colocar mesmo assim?',
  placeAnyway: 'Posicionar mesmo assim',
  layAnyway: 'Colocar mesmo assim',
  surpriseReplaceTitle: 'Substituir os móveis deste andar por um layout surpresa?',
  surpriseReplaceBody: 'As paredes, as escadas e o jardim ficam. Desfazer traz os móveis de volta.',
  surpriseMe: 'Me surpreenda',
  overBudgetSurprise: 'Esta surpresa de {price} ultrapassa o orçamento de {budget}. Posicionar mesmo assim?',
  surpriseHouseChanged: 'A casa mudou enquanto você respondia, então nada foi substituído. Tente Me surpreenda novamente.',

  // lib/saved-by.ts
  newerSaveTitle: 'Esta casa foi salva pela última vez pela versão {stamp}, mais recente que esta ({current}).',
  newerSaveBody: 'Salvar aqui pode descartar detalhes que só a versão mais recente conhece.',
  newerSaveBodyReload:
    'Salvar aqui pode descartar detalhes que só a versão mais recente conhece. Uma versão mais recente está pronta: recarregar a página a abre.',
  saveHereAnyway: 'Salvar aqui mesmo assim',
  notNow: 'Agora não',
  newerLibraryNote:
    'Foi salvo por uma versão mais recente ({savedBy}) que esta ({current}), então podem faltar detalhes que só aquela versão conhece.',
};
