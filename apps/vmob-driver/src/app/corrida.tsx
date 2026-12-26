import { Mapa, tracarRota, type Coordenada } from '@vmob/mapa';
import { formatarReais, limparEndereco } from '@vmob/supabase';
import { Aviso, Botao, Opcoes, Tela, TelaCarregando, Texto, tokens, usePaleta } from '@vmob/tema';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useFicha } from '../lib/ficha';
import { MAPBOX_TOKEN } from '../lib/mapbox';
import { mensagemDaOperacao, textoDoPagamento, urlDaRota, useCorridaDoMotorista } from '../lib/operacao';
import { useEnviarPosicao } from '../lib/posicao';
import { supabase } from '../lib/supabase';

const MOTIVOS = ['Problema no carro', 'Endereço errado', 'Outro motivo'];

/** Política de cancelamento: espera grátis de 5 minutos; com 10 minutos no local, dá para encerrar como não compareceu. */
const ESPERA_GRATIS_S = 5 * 60;
const NAO_VEIO_S = 10 * 60;

/** Depois de mudar de etapa, o botão do rodapé espera este tempo antes de aceitar outro toque. */
const PAUSA_MS = 1500;

/**
 * Corrida aceita pelo motorista: ir ao embarque, iniciar e concluir.
 * Com o carro em movimento, a tela mostra só o essencial (PRD, segurança de quem dirige).
 */
export default function CorridaDoMotorista() {
  const { usuarioId, carregando } = useFicha();
  const p = usePaleta();
  const { dado: corrida, carregou, erro: erroLeitura, ler } = useCorridaDoMotorista();
  const { coordenada: posicao } = useEnviarPosicao(!!corrida);
  const [linha, setLinha] = useState<Coordenada[] | null>(null);

  // Rota no mapa: até o embarque (da posição do motorista) e depois até o destino.
  const buscando = corrida?.status === 'accepted';
  const de: Coordenada | null = buscando ? posicao : (corrida?.origem_coord ?? null);
  const ate: Coordenada | null = buscando ? (corrida?.origem_coord ?? null) : (corrida?.destino_coord ?? null);
  useEffect(() => {
    if (!de || !ate || !MAPBOX_TOKEN) {
      setLinha(null);
      return;
    }
    const controle = new AbortController();
    tracarRota(de, ate, MAPBOX_TOKEN, controle.signal)
      .then((r) => setLinha(r.linha))
      .catch(() => setLinha(null));
    return () => controle.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [de?.[0], de?.[1], ate?.[0], ate?.[1]]);
  const [enviando, setEnviando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // "Cheguei ao embarque", "Iniciar corrida" e "Concluir corrida" aparecem no mesmo lugar. Sem a pausa, um
  // toque repetido pularia uma etapa, e concluir fecha o dinheiro sem volta (26/12/2026).
  const etapa = corrida ? `${corrida.status}${corrida.chegou_em ? ', no local' : ''}` : '';
  const [etapaLiberada, setEtapaLiberada] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => setEtapaLiberada(etapa), PAUSA_MS);
    return () => clearTimeout(espera);
  }, [etapa]);

  if (carregando) return <TelaCarregando />;
  if (!usuarioId) return <Redirect href="/" />;
  if (carregou && !corrida) return <Redirect href="/inicio" />;
  if (!corrida) {
    return (
      <Tela>
        <Texto variante="bodyM" cor="textMuted">
          Carregando a corrida...
        </Texto>
      </Tela>
    );
  }

  const indoBuscar = corrida.status === 'accepted';
  const chegou = indoBuscar && !!corrida.chegou_em;
  const esperaS = chegou ? Math.max(0, (Date.parse(corrida.agora) - Date.parse(corrida.chegou_em!)) / 1000) : 0;
  const alvo = limparEndereco(indoBuscar ? corrida.origem : corrida.destino);
  const rota = indoBuscar ? urlDaRota(corrida.origem_coord, corrida.origem) : urlDaRota(corrida.destino_coord, corrida.destino);
  const pagamento = textoDoPagamento(corrida.pagamento, corrida.preco_cents, formatarReais);

  async function chamar(funcao: 'cheguei_ao_embarque' | 'iniciar_corrida' | 'concluir_corrida' | 'passageiro_nao_veio') {
    setEnviando(true);
    setErro(null);
    const { error } = await supabase.rpc(funcao, { p_corrida: corrida!.id });
    if (!error && (funcao === 'concluir_corrida' || funcao === 'passageiro_nao_veio')) {
      router.replace('/inicio');
      return;
    }
    if (error) setErro(mensagemDaOperacao(error));
    // O botão só volta quando a etapa nova já está na tela.
    else await ler();
    setEnviando(false);
  }

  const principal = !indoBuscar
    ? { rotulo: corrida.pagamento === 'cash' ? 'Recebi o dinheiro: concluir' : 'Concluir corrida', funcao: 'concluir_corrida' as const }
    : chegou
      ? { rotulo: 'Iniciar corrida', funcao: 'iniciar_corrida' as const }
      : { rotulo: 'Cheguei ao embarque', funcao: 'cheguei_ao_embarque' as const };

  async function cancelar() {
    if (!motivo) {
      setErro('Escolha o motivo do cancelamento.');
      return;
    }
    setEnviando(true);
    setErro(null);
    const { error } = await supabase.rpc('cancelar_corrida_motorista', { p_corrida: corrida!.id, p_motivo: motivo });
    setEnviando(false);
    if (error) setErro(mensagemDaOperacao(error));
    else router.replace('/inicio');
  }

  return (
    <Tela
      rodape={
        cancelando ? (
          <>
            <Botao tamanho="motorista" rotulo="Cancelar corrida" carregando={enviando} onPress={cancelar} />
            <Botao tamanho="motorista" rotulo="Voltar" disabled={enviando} onPress={() => setCancelando(false)} />
          </>
        ) : (
          <Botao
            tamanho="motorista"
            rotulo={principal.rotulo}
            carregando={enviando}
            disabled={etapa !== etapaLiberada}
            onPress={() => void chamar(principal.funcao)}
          />
        )
      }
    >
      <View style={{ gap: tokens.space.s1 }}>
        <Texto variante="labelM" cor="textMuted">
          {indoBuscar ? 'Vá até o embarque' : 'Em corrida'}
        </Texto>
        <Texto variante="titleL" accessibilityRole="header" accessibilityLiveRegion="polite">
          {indoBuscar ? `Buscar ${corrida.passageiro ?? 'o passageiro'}` : `Levar ${corrida.passageiro ?? 'o passageiro'}`}
        </Texto>
      </View>

      {erroLeitura ? <Aviso tipo="info" mensagem="Sem conexão agora. A corrida atualiza quando voltar." /> : null}

      {ate ? (
        <View style={styles.mapa}>
          <Mapa token={MAPBOX_TOKEN} estilo="escuro" centro={ate} origem={de} destino={ate} rota={linha} />
        </View>
      ) : null}

      <View style={[styles.cartao, { backgroundColor: p.surface }]}>
        <Texto variante="labelS" cor="textMuted">
          {indoBuscar ? 'Embarque' : 'Destino'}
        </Texto>
        <Texto variante="titleS">{alvo ?? 'Sem endereço'}</Texto>
        {rota ? (
          <Botao tamanho="motorista" rotulo="Navegar com GPS (Google Maps)" onPress={() => void Linking.openURL(rota)} />
        ) : null}
      </View>

      <Botao tamanho="motorista" rotulo="Mensagens para o passageiro" onPress={() => router.push('/chat')} />

      {pagamento ? (
        <Texto variante="titleS" cor={corrida.pagamento === 'cash' ? 'warning' : 'success'}>
          {pagamento}
        </Texto>
      ) : null}

      {chegou ? (
        <View style={[styles.cartao, { backgroundColor: p.surface }]}>
          <Texto variante="labelS" cor="textMuted">
            Esperando no embarque
          </Texto>
          <Texto variante="titleM" tabular accessibilityLiveRegion="polite">
            {Math.floor(esperaS / 60)} min
          </Texto>
          <Texto variante="bodyS" cor="textMuted">
            {esperaS < ESPERA_GRATIS_S
              ? 'Os primeiros 5 minutos de espera são grátis para o passageiro.'
              : esperaS < NAO_VEIO_S
                ? 'A espera já conta para o passageiro. Com 10 minutos, você pode encerrar se ele não aparecer.'
                : 'O passageiro não apareceu? Você pode encerrar a corrida.'}
          </Texto>
          {esperaS >= NAO_VEIO_S ? (
            <Botao
              tamanho="motorista"
              rotulo="Passageiro não veio: encerrar"
              disabled={enviando}
              onPress={() => void chamar('passageiro_nao_veio')}
            />
          ) : null}
        </View>
      ) : null}

      <Texto variante="bodyS" cor="textMuted">
        {!indoBuscar
          ? 'Toque em Concluir corrida quando chegar ao destino.'
          : chegou
            ? 'Toque em Iniciar corrida quando o passageiro embarcar.'
            : 'Toque em Cheguei ao embarque quando estiver no local. O passageiro recebe o aviso.'}
      </Texto>

      <View style={[styles.linha, { borderTopColor: p.border }]}>
        <Texto variante="bodyM" cor="textMuted">
          Sua parte (75%)
        </Texto>
        <Texto variante="titleM" tabular>
          {formatarReais(corrida.parte_cents)}
        </Texto>
      </View>

      {indoBuscar && cancelando ? (
        <View style={{ gap: tokens.space.s2 }}>
          <Opcoes
            rotulo="Por que você vai cancelar?"
            tamanho="motorista"
            opcoes={MOTIVOS.map((m) => ({ valor: m, rotulo: m }))}
            valor={motivo}
            aoEscolher={setMotivo}
          />
          <Texto variante="bodyS" cor="textMuted">
            Quando o motorista cancela, o passageiro recebe todo o valor de volta.
          </Texto>
        </View>
      ) : null}
      {indoBuscar && !chegou && !cancelando ? (
        <Texto
          variante="labelM"
          cor="action"
          accessibilityRole="button"
          onPress={enviando ? undefined : () => void chamar('iniciar_corrida')}
          style={{ paddingVertical: tokens.space.s3 }}
        >
          O passageiro já embarcou: iniciar corrida
        </Texto>
      ) : null}
      {indoBuscar && !cancelando ? (
        <Texto
          variante="labelM"
          cor="action"
          accessibilityRole="button"
          onPress={() => setCancelando(true)}
          style={{ paddingVertical: tokens.space.s3 }}
        >
          Não vou conseguir buscar: cancelar corrida
        </Texto>
      ) : null}

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}

const styles = StyleSheet.create({
  mapa: {
    height: 280,
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  cartao: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s3,
  },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: tokens.space.s3,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
