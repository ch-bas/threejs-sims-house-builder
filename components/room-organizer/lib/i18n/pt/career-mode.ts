import { type MessageParams, plural, type Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

/** Game or Home builder (#1036), the player set of tools (#1028) and the language entries. */
export const careerMode: Translation<typeof en> = {
  /** The start chooser's first question. */
  modeQuestion: 'Como você quer começar?',
  playGame: 'Jogar',
  playGameBlurb: 'Clientes, dia da mudança, ganhos e desbloqueios',
  buildHome: 'Só construir uma casa',
  buildHomeBlurb: 'O construtor livre, com todas as ferramentas e itens liberados',
  back: 'Voltar',
  /** The house menu in the top-left badge. */
  menuButton: 'Menu da casa: idioma e modo',
  menuTitle: 'Menu da casa',
  modeHeading: 'Modo',
  modeGame: 'Jogo',
  modeGameHint: 'Clientes e dia da mudança; as ferramentas de planejamento saem de cena',
  modeHome: 'Construtor de casas',
  modeHomeHint: 'O construtor livre com todas as ferramentas',
  allTools: 'Mostrar todas as ferramentas',
  allToolsHint: 'Exportação de plantas, cotas, câmeras, Wi-Fi e imagem da planta também no jogo',
  /** After a switch: each mode keeps its own house. */
  switchedToGame: 'Modo jogo. Sua casa fica guardada para quando você voltar.',
  switchedToHome: 'Construtor de casas. Seu jogo fica guardado para quando você voltar.',
  switchNoRoom: 'Não há espaço neste navegador para guardar esta casa de lado, então o modo continua como está. Libere espaço em Gerenciar → Armazenamento e backup.',
  switchWhileOpening: 'Sua casa ainda está abrindo. Tente novamente em instantes.',
  otherHouseKeptAside: 'Não foi possível ler a casa do outro modo, então ela foi guardada como cópia recuperada.',
  /** A tab whose house belongs to the other mode, after another tab switched. */
  staleNote: 'Outra aba trocou de modo. Carregue a casa daquela aba (Alterado em outra aba → Carregar) ou recarregue esta página.',
  switchOtherTab: 'Outra aba trocou de modo, então esta casa não foi trocada. Carregue antes a casa daquela aba ou recarregue esta página.',
  switchNewer: 'Uma versão mais nova do app salvou esta casa, então o modo continua como está.',
  /** The save indicator and Keep a copy when another tab switched modes. */
  otherModeLabel: 'Não salvo: outra aba trocou de modo',
  otherModeDetail: 'Outra aba agora mostra a casa do outro modo. Carregue-a ou recarregue esta página; esta casa fica guardada até lá.',
  copyNotSavedOtherMode: 'Nada foi salvo: outra aba trocou de modo. Recarregue esta página e tente novamente.',
  /** A backup restore: the other mode’s houses put back. */
  countModeHouses: (p: MessageParams) => plural(Number(p.count ?? 0), { one: 'a casa do outro modo', other: 'a casa do outro modo' }, 'pt'),
  restoredHomeToLibrary: 'Sua casa do construtor de casas do backup foi adicionada a Layouts salvos como “{name}”.',
  restoredGameToLibrary: 'Sua casa do jogo do backup foi adicionada a Layouts salvos como “{name}”.',
};
