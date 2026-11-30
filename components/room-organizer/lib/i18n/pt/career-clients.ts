import { plural, type MessageParams, type Translation } from '../core';
import type { careerClients as en } from '../en/career-clients';

/** Clients of the architect career (#1022): residents' first names, households, traits, lots and wishes. */
export const careerClients: Translation<typeof en> = {
  // First names (one per name key; each language gives a name of its own).
  nameAda: 'Ana',
  nameClara: 'Clara',
  nameEmma: 'Emília',
  nameHana: 'Helena',
  nameInes: 'Inês',
  nameLena: 'Letícia',
  nameMaya: 'Maia',
  nameNora: 'Nina',
  nameRosa: 'Rosa',
  nameSofia: 'Sofia',
  nameYara: 'Iara',
  nameZoe: 'Júlia',
  nameBen: 'Bento',
  nameDavid: 'Davi',
  nameElias: 'Elias',
  nameFelix: 'Felipe',
  nameHugo: 'Hugo',
  nameJonas: 'João',
  nameLeo: 'Léo',
  nameMarco: 'Marcos',
  nameOmar: 'Omar',
  nameSam: 'Samuel',
  nameTheo: 'Theo',
  nameYusuf: 'Yussef',
  // Households.
  householdCouple: 'Um casal',
  householdFamily: 'Uma família de {count}',
  householdSingleParent: ({ count }: MessageParams) =>
    plural(Number(count), { one: 'Pai ou mãe solo com uma criança', other: 'Pai ou mãe solo com {count} crianças' }, 'pt'),
  householdFlatmates: '{count} colegas de casa',
  householdGrandparents: 'Avós aposentados',
  householdThreeGenerations: 'Três gerações sob o mesmo teto',
  /** A resident in the household list: "Ana, 34 anos". */
  residentAge: '{name}, {age} anos',
  // Traits.
  traitCook: 'Adora cozinhar',
  traitWorksFromHome: 'Trabalha de casa',
  traitAvoidsStairs: 'Detesta escadas',
  traitChild: 'Criança',
  traitHostsDinners: 'Adora receber para grandes jantares',
  traitGardener: 'Adora o jardim',
  traitBookworm: 'Devora livros',
  traitNightOwl: 'Dorme tarde',
  traitEarlyRiser: 'Acorda cedo',
  traitMusician: 'Faz música',
  // Lots.
  lotStarter: 'Terreno inicial',
  lotNarrow: 'Terreno estreito geminado',
  lotCorner: 'Terreno de esquina',
  lotSloped: 'Jardim em declive',
  lotWideGarden: 'Jardim amplo',
  /** "Terreno inicial · 9 m × 7 m · 2 andares". */
  lotLine: ({ lot, size, floors }: MessageParams) => `${lot} · ${size} · ${plural(Number(floors), { one: '1 andar', other: '{count} andares' }, 'pt')}`,
  // Wishes: what each asks for, then what is still missing.
  wishKitchenWithWorktop: 'Uma cozinha com {length} de bancada junto ao fogão',
  wishKitchenWithWorktopUnmet: 'Por enquanto, {have} de bancada junto a um fogão',
  wishHomeOffice: ({ count }: MessageParams) =>
    plural(Number(count), { one: 'Uma escrivaninha com cadeira para trabalhar', other: '{count} escrivaninhas, cada uma com sua cadeira' }, 'pt'),
  wishHomeOfficeUnmet: '{have} de {need} escrivaninhas têm uma cadeira ao lado',
  wishNoStairsNeeded: 'Uma cama, um vaso sanitário, uma pia, uma geladeira e um fogão no térreo',
  wishNoStairsNeededUnmet: 'Por enquanto, {have} de {need} no térreo',
  wishKidsShareBedroom: 'Um beliche, ou duas camas lado a lado, para as crianças dividirem',
  wishKidsShareBedroomUnmet: 'Ainda não há beliche nem duas camas próximas',
  wishTableSeatsEveryone: 'Uma mesa com lugares para {count}',
  wishTableSeatsEveryoneUnmet: 'A melhor mesa acomoda {have} de {need}',
  wishGardenSeat: 'Um lugar para sentar no jardim',
  wishGardenSeatUnmet: 'Ainda não há banco de jardim, espreguiçadeira nem mesa de piquenique lá fora',
  wishBathroomEveryFloor: 'Um vaso sanitário e uma pia em cada andar',
  wishBathroomEveryFloorUnmet: '{have} de {need} andares têm os dois',
  wishBedroomAwayFromLiving: 'Camas a pelo menos {length} do sofá e da TV',
  wishBedroomAwayFromLivingUnmet: 'A cama mais próxima fica a {have} do sofá ou da TV',
  wishReadingCorner: 'Um cantinho de leitura: estante, poltrona confortável e luminária juntas',
  wishReadingCornerUnmet: 'Ainda não há estante com uma poltrona confortável e uma luminária ao lado',
  wishMusicCorner: 'Um piano ou um aparelho de som para tocar música',
  wishMusicCornerUnmet: 'Ainda não há piano nem aparelho de som',
  wishBrightRooms: ({ count }: MessageParams) =>
    plural(Number(count), { one: 'Pelo menos 1 janela em cada andar mobiliado', other: 'Pelo menos {count} janelas em cada andar mobiliado' }, 'pt'),
  wishBrightRoomsUnmet: 'O andar mais escuro tem {have} de {need} janelas',
  wishUnderBudget: 'Gastar no máximo {amount}',
  wishUnderBudgetUnmet: '{have} gastos, no máximo {need}',
  /** Who a wish is for: "Ana: Adora cozinhar". */
  wishFor: '{name}: {trait}',
};
