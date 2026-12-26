import { Aviso, Botao, Tela, TelaCarregando, Texto, tokens, usePaleta } from '@vmob/tema';
import { formatarDuracao, formatarHora, formatarHorario } from '@vmob/supabase';
import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { EscolhaDaFolga, ResumoDaSemana } from '../components/FolgaDaSemana';
import { useFicha } from '../lib/ficha';
import { type Jornada, useJornada, useSemana } from '../lib/servidor';

const STATUS: Record<Jornada['status'], string> = {
  online: 'Você está online',
  on_ride: 'Você está em corrida',
  offline: 'Você está fora do ar',
};

const BLOQUEIO: Record<Exclude<Jornada['bloqueio'], 'nenhum'>, string> = {
  limite_diario: 'Você chegou a 12 horas online nas últimas 24 horas.',
  descanso: 'Seu descanso de 11 horas está em andamento.',
  folga: 'Depois de 6 dias seguidos, é hora da folga de 24 horas.',
  folga_escolhida: 'Hoje é o seu dia de folga.',
};

const ALERTA: Record<Jornada['alertas'][number], string> = {
  dez_horas: 'Faltam menos de 2 horas para o limite de 12 horas. Planeje o fim da jornada.',
  onze_e_meia: 'Faltam menos de 30 minutos para o limite. Conclua a última corrida.',
  programar_folga: 'Programe sua folga: depois de 6 dias seguidos com corrida, o app pede 24 horas de descanso.',
};

/**
 * Jornada do motorista (PRD cap. 5). Tudo vem calculado do servidor: o app não conta
 * tempo pelo relógio do celular. Sem conexão, mostra o último dado recebido.
 */
export default function TelaJornada() {
  const { usuarioId, carregando: carregandoFicha } = useFicha();
  const { dado, carregando, erro, recarregar: recarregarJornada } = useJornada();
  const semana = useSemana();
  const recarregar = () => {
    recarregarJornada();
    semana.recarregar();
  };
  const p = usePaleta();

  if (carregandoFicha) return <TelaCarregando />;
  if (!usuarioId) return <Redirect href="/" />;

  return (
    <Tela rodape={<Botao rotulo="Atualizar" tamanho="motorista" carregando={carregando} onPress={recarregar} />}>
      <Texto variante="titleL" accessibilityRole="header">
        Jornada
      </Texto>

      {erro && dado ? (
        <Aviso tipo="info" mensagem={`Sem conexão agora. Mostrando o último dado recebido, das ${formatarHora(dado.agora)}.`} />
      ) : null}
      {erro && !dado ? <Aviso tipo="erro" mensagem={erro} acao={{ rotulo: 'Tentar de novo', aoTocar: recarregar }} /> : null}

      {dado ? (
        <>
          <View style={[styles.bloco, { backgroundColor: p.surface }]}>
            <Texto variante="labelM" cor="textMuted">
              {STATUS[dado.status]}
            </Texto>
            <Texto variante="display" tabular>
              {formatarDuracao(dado.segundos_24h)}
            </Texto>
            <Texto variante="bodyS" cor="textMuted">
              trabalhadas nas últimas 24 horas
            </Texto>
            <Barra usado={dado.segundos_24h} limite={dado.limite_segundos} />
            <Texto variante="bodyM">
              {dado.segundos_24h >= dado.limite_segundos
                ? 'Você chegou ao limite de 12 horas.'
                : `Faltam ${formatarDuracao(dado.limite_segundos - dado.segundos_24h)} para o limite de 12 horas.`}
            </Texto>
          </View>

          {dado.bloqueio !== 'nenhum' && dado.liberado_em ? (
            <Aviso
              tipo="info"
              mensagem={`${BLOQUEIO[dado.bloqueio]} Você pode ficar online de novo em ${formatarHorario(dado.liberado_em)}.`}
            />
          ) : null}
          {dado.alertas.map((a) => (
            <Aviso key={a} tipo="info" mensagem={ALERTA[a]} />
          ))}

          {semana.dado ? <ResumoDaSemana semana={semana.dado} /> : null}
          {semana.dado ? <EscolhaDaFolga semana={semana.dado} aoMudar={semana.recarregar} /> : null}

          <View style={[styles.bloco, { backgroundColor: p.surface }]}>
            <Texto variante="labelM" cor="textMuted">
              Folga depois de 6 dias seguidos
            </Texto>
            <Texto variante="titleM" tabular>
              {dado.dias_seguidos} de 6 dias seguidos
            </Texto>
            <Texto variante="bodyS" cor="textMuted">
              Conta como dia trabalhado o dia com pelo menos uma corrida concluída. 24 horas fora do ar zeram a contagem.
            </Texto>
          </View>
        </>
      ) : !erro ? (
        <View style={[styles.bloco, { backgroundColor: p.surface }]} accessibilityLabel="Carregando jornada">
          <View style={[styles.esqueleto, { backgroundColor: p.surfaceRaised, width: 120 }]} />
          <View style={[styles.esqueleto, { backgroundColor: p.surfaceRaised, width: 200, height: 32 }]} />
          <View style={[styles.esqueleto, { backgroundColor: p.surfaceRaised }]} />
        </View>
      ) : null}

      <Texto variante="bodyS" cor="textMuted">
        Para sua segurança: no máximo 12 horas online a cada 24 horas, 11 horas de descanso, um dia de folga por semana
        e folga depois de 6 dias trabalhados. Os horários vêm do servidor da VMob, não do relógio do celular.
      </Texto>
    </Tela>
  );
}

/** Barra de 0 a 12 horas. Passa para o amarelo de alerta a partir de 10 horas. */
function Barra({ usado, limite }: { usado: number; limite: number }) {
  const p = usePaleta();
  const fracao = Math.min(1, usado / limite);
  const cor = usado >= 36000 ? p.warning : p.info;
  return (
    <View
      style={[styles.trilho, { backgroundColor: p.surfaceRaised }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: limite, now: Math.min(usado, limite) }}
    >
      <View style={[styles.preenchido, { width: `${fracao * 100}%`, backgroundColor: cor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s2,
  },
  trilho: {
    height: tokens.space.s2,
    borderRadius: tokens.radius.pilula,
    overflow: 'hidden',
    marginVertical: tokens.space.s2,
  },
  preenchido: {
    height: '100%',
    borderRadius: tokens.radius.pilula,
  },
  esqueleto: {
    height: 14,
    borderRadius: tokens.radius.item,
  },
});
