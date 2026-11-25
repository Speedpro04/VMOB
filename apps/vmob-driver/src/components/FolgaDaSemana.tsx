import { formatarDuracao, formatarHorario } from '@vmob/supabase';
import { Aviso, Botao, Opcoes, Texto, tokens, usePaleta } from '@vmob/tema';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { escolherFolga, type Semana } from '../lib/servidor';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-12-01" → dia da semana sem depender do fuso do celular. */
function diaDaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

function diaMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

function somarDias(data: string, n: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function rotuloDoDia(data: string): string {
  return `${DIAS[diaDaSemana(data)]}, ${diaMes(data)}`;
}

/** Horas de hoje e da semana e a folga desta semana. Tudo vem do servidor. */
export function ResumoDaSemana({ semana }: { semana: Semana }) {
  const p = usePaleta();
  const folga = semana.folga;
  return (
    <View style={[styles.bloco, { backgroundColor: p.surface }]}>
      <Texto variante="labelM" cor="textMuted">
        Semana de {diaMes(semana.semana)} a {diaMes(somarDias(semana.semana, 6))}
      </Texto>
      <View style={styles.linha}>
        <View style={styles.numero}>
          <Texto variante="titleM" tabular>
            {formatarDuracao(semana.segundos_hoje)}
          </Texto>
          <Texto variante="bodyS" cor="textMuted">
            hoje
          </Texto>
        </View>
        <View style={styles.numero}>
          <Texto variante="titleM" tabular>
            {formatarDuracao(semana.segundos_semana)}
          </Texto>
          <Texto variante="bodyS" cor="textMuted">
            na semana
          </Texto>
        </View>
        <View style={styles.numero}>
          <Texto variante="titleM" tabular>
            {semana.dias_trabalhados.length}
          </Texto>
          <Texto variante="bodyS" cor="textMuted">
            {semana.dias_trabalhados.length === 1 ? 'dia com corrida' : 'dias com corrida'}
          </Texto>
        </View>
      </View>
      <Texto variante="bodyM">
        {folga
          ? `Folga desta semana: ${rotuloDoDia(folga.dia)}${folga.escolhida_por === 'system' ? ', marcada pela VMob' : ''}.`
          : 'Sem folga marcada nesta semana.'}
      </Texto>
    </View>
  );
}

/**
 * Escolha da folga (fundador, 25/11/2026): um dia por semana, até segunda às 18h.
 * Sem escolha, a VMob marca terça ou quarta. Dias cheios na cidade não aparecem.
 */
export function EscolhaDaFolga({ semana, aoMudar }: { semana: Semana; aoMudar: () => void }) {
  const p = usePaleta();
  const { escolha } = semana;
  const [dia, setDia] = useState<string | null>(escolha.escolhido);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => setDia(escolha.escolhido), [escolha.escolhido]);

  const livres = escolha.opcoes.filter((o) => o.livre);
  const cheios = escolha.opcoes.filter((o) => !o.livre);
  const mudou = dia !== null && dia !== escolha.escolhido;

  async function confirmar() {
    if (!dia) return;
    setEnviando(true);
    setErro(null);
    setOk(null);
    const r = await escolherFolga(dia);
    setEnviando(false);
    if (r.erro) {
      setErro(r.erro);
      return;
    }
    setOk(`Folga marcada: ${rotuloDoDia(dia)}.`);
    aoMudar();
  }

  return (
    <View style={[styles.bloco, { backgroundColor: p.surface }]}>
      <Texto variante="titleS">
        Folga da semana de {diaMes(escolha.semana)} a {diaMes(somarDias(escolha.semana, 6))}
      </Texto>
      <Texto variante="bodyS" cor="textMuted">
        Escolha até {formatarHorario(escolha.prazo)}. Depois disso, quem não escolheu fica com terça ou quarta.
      </Texto>
      {escolha.escolhido ? (
        <Texto variante="bodyM">Sua folga: {rotuloDoDia(escolha.escolhido)}. Dá para trocar até o prazo.</Texto>
      ) : null}

      {livres.length ? (
        <Opcoes
          rotulo="Dia de folga"
          tamanho="motorista"
          opcoes={livres.map((o) => ({ valor: o.dia, rotulo: `${CURTOS[diaDaSemana(o.dia)]} ${diaMes(o.dia)}` }))}
          valor={dia}
          aoEscolher={setDia}
        />
      ) : (
        <Texto variante="bodyM">Nenhum dia com vaga agora. Atualize mais tarde.</Texto>
      )}
      {cheios.length ? (
        <Texto variante="bodyS" cor="textMuted">
          Sem vaga na sua cidade: {cheios.map((o) => rotuloDoDia(o.dia)).join('; ')}. Pelo menos 30% dos motoristas
          precisam trabalhar em cada dia.
        </Texto>
      ) : null}

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {ok ? <Aviso tipo="info" mensagem={ok} /> : null}

      {livres.length ? (
        <Botao
          rotulo={escolha.escolhido ? 'Trocar folga' : 'Confirmar folga'}
          tamanho="motorista"
          disabled={!mudou}
          carregando={enviando}
          onPress={confirmar}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s3,
  },
  linha: {
    flexDirection: 'row',
    gap: tokens.space.s4,
  },
  numero: {
    flex: 1,
    gap: tokens.space.s1,
  },
});
