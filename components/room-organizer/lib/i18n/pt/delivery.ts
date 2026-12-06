import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: 'Verificar entrega',
  checkHint: 'Segue o caminho a partir da porta da frente e encontra uma porta, passagem ou escada por onde talvez não passe',
  fits: 'Provavelmente cabe: o caminho a partir da porta da frente parece livre.',
  fitsTight: ({ count }: MessageParams) =>
    plural(
      Number(count),
      {
        one: 'Provavelmente cabe, mas um ponto do caminho é apertado: meça antes do dia da entrega.',
        other: 'Provavelmente cabe, mas {count} pontos do caminho são apertados: meça antes do dia da entrega.',
      },
      'pt'
    ),
  doorWidth: 'Confira esta porta: cerca de {have} de vão livre, e “{item}” precisa de pelo menos {need}.',
  doorHeight: 'Confira esta porta: cerca de {have} de altura, e “{item}” precisa de pelo menos {need}.',
  doorTurn: 'Confira esta porta: há só cerca de {have} na frente dela para girar “{item}”.',
  passage: 'Confira esta passagem: cerca de {have} de largura, e “{item}” precisa de pelo menos {need}.',
  stairWidth: 'Confira a escada: cerca de {have} de largura dentro do corrimão, e “{item}” precisa de pelo menos {need}.',
  stairHeadroom: 'Confira o vão livre sobre a escada: cerca de {have}, e “{item}” precisa de pelo menos {need}.',
  stairTurn: 'Confira a curva da escada: provavelmente é apertada demais para “{item}”.',
  noStairs: 'Nenhuma escada chega a “{floor}”, então não dá para levar “{item}” até lá.',
  noWay: 'Não há caminho da porta da frente até “{item}”: uma parede o fecha.',
  noDoor: 'Esta casa não tem porta externa para trazer “{item}” para dentro.',
  markedOn: 'O ponto de aperto está marcado em vermelho na planta de “{floor}”.',
  caveat: 'É só uma orientação: meça o item e cada porta do caminho antes de comprar.',
  showOn: 'Mostrar em “{floor}”',
  loadFailed: 'Não foi possível carregar a verificação de entrega. Confira sua conexão e tente de novo.',
};
