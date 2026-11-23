import type { Lugar } from '@vmob/mapa';
import type { Cidade } from '@vmob/supabase';

import { dentroDoVale } from './localizacao';

/**
 * Onde o embarque pode acontecer. A regra vale no servidor (corrida em cidade bloqueada é
 * recusada); aqui ela só avisa antes, para a pessoa não montar uma corrida que não sai.
 * O destino não é conferido: o PRD permite destino em cidade vizinha.
 */
export type SituacaoEmbarque =
  | { tipo: 'liberado' }
  | { tipo: 'bloqueado'; mensagem: string }
  /** Sem a lista de cidades ou sem a cidade do ponto: o app não barra e o servidor decide. */
  | { tipo: 'indefinido' };

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function listaLiberadas(cidades: Cidade[]): string {
  const nomes = cidades.filter((c) => c.active).map((c) => c.name);
  if (nomes.length === 0) return '';
  if (nomes.length === 1) return nomes[0];
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

function complemento(cidades: Cidade[]): string {
  const lista = listaLiberadas(cidades);
  return lista ? ` Por enquanto, os embarques são em ${lista}.` : ' No momento, nenhuma cidade está recebendo corridas.';
}

export function situacaoDoEmbarque(lugar: Pick<Lugar, 'coordenada' | 'cidade'>, cidades: Cidade[] | null): SituacaoEmbarque {
  if (!cidades) return { tipo: 'indefinido' };

  const daArea = lugar.cidade ? cidades.find((c) => normalizar(c.name) === normalizar(lugar.cidade!)) : undefined;

  if (daArea) {
    return daArea.active
      ? { tipo: 'liberado' }
      : { tipo: 'bloqueado', mensagem: `A VMob ainda não opera em ${daArea.name}.${complemento(cidades)}` };
  }
  if (!dentroDoVale(lugar.coordenada) || lugar.cidade) {
    return { tipo: 'bloqueado', mensagem: `Esse ponto fica fora das cidades da VMob.${complemento(cidades)}` };
  }
  return { tipo: 'indefinido' };
}
