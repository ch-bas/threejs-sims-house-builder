import { fill, plural } from '../core';
import type { MessageParams, Translation } from '../core';
import type { careerMoveIn as en } from '../en/career-move-in';

/** Room types in a sentence (lib/room-score RoomType): "na cozinha", "para a cozinha", "A cozinha". */
const ROOMS: Readonly<Record<string, { in: string; onto: string; nom: string; feminine: boolean }>> = {
  bathroom: { in: 'no banheiro', onto: 'para o banheiro', nom: 'O banheiro', feminine: false },
  kitchen: { in: 'na cozinha', onto: 'para a cozinha', nom: 'A cozinha', feminine: true },
  bedroom: { in: 'no quarto', onto: 'para o quarto', nom: 'O quarto', feminine: false },
  living: { in: 'na sala de estar', onto: 'para a sala de estar', nom: 'A sala de estar', feminine: true },
  dining: { in: 'na sala de jantar', onto: 'para a sala de jantar', nom: 'A sala de jantar', feminine: true },
  study: { in: 'no escritório', onto: 'para o escritório', nom: 'O escritório', feminine: false },
};

const room = (p: MessageParams) => ROOMS[String(p.room)];

/**
 * The move-in day and the house critic (#1023, #1024): each finding's reason
 * on the rating card (`<kind>`), the line a resident says when it meets it
 * (`<kind>Say`), the card itself and the wishes' names.
 */
export const careerMoveIn: Translation<typeof en> = {
  // The critic's findings.
  longWalkToToilet: 'Uma caminhada de {metres} de uma cama até o banheiro',
  longWalkToToiletSay: 'Que caminho longo até o banheiro à noite!',
  toiletNearBeds: 'O banheiro fica perto de todas as camas',
  toiletNearBedsSay: 'Que prático, o banheiro é logo ali.',
  kitchenFarFromTable: 'O jantar percorre {metres} do fogão até a mesa',
  kitchenFarFromTableSay: 'O jantar vai chegar frio na mesa.',
  kitchenNearTable: 'A mesa fica bem ao lado da cozinha',
  kitchenNearTableSay: 'Adoro ter a mesa pertinho da cozinha.',
  seatFacesTv: 'Um assento confortável fica de frente para a TV',
  seatFacesTvSay: 'Lugar perfeito para ver TV.',
  tvNoSeat: 'Nenhum lugar para sentar de frente para a TV',
  tvNoSeatSay: 'E eu vou sentar onde para assistir?',
  worktopShort: 'Só {metres} de bancada na cozinha',
  worktopShortSay: 'Essa cozinha é minúscula!',
  worktopGenerous: '{metres} de bancada para cozinhar',
  worktopGenerousSay: 'Quanto espaço para cozinhar!',
  darkRoom: (p: MessageParams) => `Nenhuma janela ${room(p)?.in ?? String(p.room)}`,
  darkRoomSay: 'Está tão escuro aqui.',
  brightRoom: (p: MessageParams) => `Bela luz natural ${room(p)?.in ?? String(p.room)}`,
  brightRoomSay: 'Que luz gostosa aqui.',
  bedroomOffLiving: (p: MessageParams) => `Um quarto dá direto ${room(p)?.onto ?? String(p.room)}`,
  bedroomOffLivingSay: 'Todo mundo consegue ver dentro do quarto.',
  privateBedrooms: 'Todos os quartos têm privacidade',
  privateBedroomsSay: 'Aqui dá para ter privacidade.',
  bathroomOffLiving: (p: MessageParams) => `O banheiro dá direto ${room(p)?.onto ?? String(p.room)}`,
  bathroomOffLivingSay: 'A porta do banheiro abre bem na frente de todo mundo!',
  doorsClash: 'Duas portas batem uma na outra ao abrir',
  doorsClashSay: 'Essas portas vivem batendo uma na outra.',
  doorBlocked: 'Um móvel atrapalha a abertura de uma porta',
  doorBlockedSay: 'Essa porta não abre direito.',
  deadEndCorridor: 'Um corredor de {metres} não leva a lugar nenhum',
  deadEndCorridorSay: 'Para que serve esse corredor, afinal?',
  crampedRoom: (p: MessageParams) => {
    const r = room(p);
    if (!r) return `${String(p.room)}: móveis demais`;
    return `${r.nom} está ${r.feminine ? 'abarrotada' : 'abarrotado'} de móveis`;
  },
  crampedRoomSay: 'Mal consigo me mexer aqui.',
  unreachableSpot: 'Ninguém consegue alcançar o item “{item}”',
  unreachableSpotSay: 'Como é que eu chego lá?',
  storeyCutOff: 'Nenhuma escada leva a um dos andares',
  storeyCutOffSay: 'Como a gente sobe?',
  noToiletOnFloor: 'Nenhum banheiro em um andar com quartos',
  noToiletOnFloorSay: 'Não tem banheiro aqui em cima?',
  noTable: 'Não há mesa para comer',
  noTableSay: 'Onde a gente come?',
  tableTooSmall: (p: MessageParams) =>
    fill(
      `A mesa tem ${plural(Number(p.seats), { one: '{seats} lugar', other: '{seats} lugares' }, 'pt')} para ${plural(Number(p.people), { one: '{people} pessoa', other: '{people} pessoas' }, 'pt')}`,
      p
    ),
  tableTooSmallSay: 'Não dá para todo mundo sentar à mesa.',
  tableSeatsEveryone: 'A mesa acomoda todo mundo',
  tableSeatsEveryoneSay: 'Tem lugar na mesa para todos nós.',

  noToilet: 'Não há banheiro em lugar nenhum da casa',
  noToiletSay: 'Peraí, cadê o banheiro?',
  openToilet: 'O vaso sanitário não tem um cômodo próprio',
  openToiletSay: 'Um vaso sanitário no meio de tudo? Sério?',
  noFrontDoor: 'Não há porta para entrar de fora',
  noFrontDoorSay: 'Como é que a gente entra?',
  bedInOpenSpace: 'Uma cama fica no espaço da cozinha',
  bedInOpenSpaceSay: 'Dormir do lado da geladeira…',

  // What the day found.
  ateAtTable: 'Todo mundo comeu à mesa',
  ateStanding: (p: MessageParams) =>
    fill(plural(Number(p.count), { one: '{count} refeição comida em pé', other: '{count} refeições comidas em pé' }, 'pt'), p),
  ateStandingSay: 'Comendo em pé de novo…',
  queuedBathroom: '{resident} esperou {minutes} min na fila do banheiro',
  queuedBathroomSay: 'Alguém vai sair desse banheiro algum dia?',
  noBathroomQueue: 'Ninguém precisou esperar na fila do banheiro',
  longTrip: '{resident} andou {metres} só para chegar ao item “{item}”',
  everyoneHasBed: 'Todo mundo tinha uma cama',
  sleptOnSofa: '{resident} dormiu no sofá',
  sleptOnFloor: '{resident} dormiu no chão',
  couldNotEat: 'Nada para cozinhar nem para comer',
  couldNotWash: 'Nenhum lugar para se lavar',
  nothingToDo: 'Nada para fazer o dia todo',
  stairsForAvoider: (p: MessageParams) =>
    fill(
      plural(
        Number(p.count),
        { one: '{resident} evita escadas, mas teve que usar a escada', other: '{resident} evita escadas, mas teve que usar a escada {count} vezes' },
        'pt'
      ),
      p
    ),
  enjoyedGarden: '{resident} adorou o jardim',
  noGarden: '{resident} sentiu falta de um jardim',
  workedAtDesk: '{resident} trabalhou em uma escrivaninha de verdade',
  noDesk: '{resident} não tinha escrivaninha para trabalhar',
  kidsPlayed: 'As crianças acharam muita coisa para brincar',

  // The rating card.
  title: 'Dia da mudança',
  starsLabel: (p: MessageParams) =>
    fill(plural(Number(p.stars), { one: 'Nota: {stars} estrela de 3', other: 'Nota: {stars} estrelas de 3' }, 'pt'), p),
  score: 'Pontuação {score} de 100',
  feedback: 'Opinião dos clientes',
  loved: 'O que eles adoraram',
  bothered: 'O que os incomodou',
  wishes: 'Desejos',
  wishMet: 'Atendido',
  wishMissed: 'Não atendido',
  fee: 'Honorários ({stars} de 3 estrelas)',
  bonus: 'Bônus pelo dinheiro que sobrou',
  paid: 'Pago',
  refused: 'Os clientes recusaram a casa: ela não é habitável, então nada é pago.',
  continue: 'Continuar',
  residentFallback: 'Morador {n}',
  /** A reason with no name of its own, said by a resident: "Ana: …". */
  saidBy: '{resident}: “{line}”',

  // The wishes' names (WishId).
  wishKitchenWithWorktop: 'Uma cozinha com bancada de verdade',
  wishHomeOffice: 'Um escritório em casa',
  wishNoStairsNeeded: 'Tudo sem subir escadas',
  wishKidsShareBedroom: 'As crianças dividem um quarto',
  wishTableSeatsEveryone: 'Uma mesa para todo mundo',
  wishGardenSeat: 'Um lugar para sentar no jardim',
  wishBathroomEveryFloor: 'Um banheiro em cada andar',
  wishBedroomAwayFromLiving: 'Quartos longe da sala de estar',
  wishReadingCorner: 'Um cantinho de leitura',
  wishMusicCorner: 'Um cantinho para música',
  wishBrightRooms: 'Cômodos iluminados',
  wishUnderBudget: 'Ficar dentro do orçamento',
};
