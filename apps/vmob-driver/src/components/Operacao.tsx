import { Mapa, tracarRota, type Coordenada } from '@vmob/mapa';
import { formatarDuracao, formatarHorario, formatarReais, limparEndereco } from '@vmob/supabase';
import { Aviso, Botao, Tela, Texto, tokens, usePaleta } from '@vmob/tema';
import { type Href, Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useFicha } from '../lib/ficha';
import { MAPBOX_TOKEN } from '../lib/mapbox';
import {
  type CorridaDisponivel,
  mensagemDaOperacao,
  useCancelamentoRecebido,
  useCorridaDoMotorista,
  useCorridasDisponiveis,
} from '../lib/operacao';
import { useEnviarPosicao } from '../lib/posicao';
import { useJornada } from '../lib/servidor';
import { supabase } from '../lib/supabase';

const ROTA_CORRIDA = '/corrida' as Href;

/** Por quanto tempo o início ainda explica uma corrida cancelada pelo passageiro. */
const AVISO_DE_CANCELAMENTO_MS = 30 * 60_000;

/** Avisos de cancelamento que o motorista já leu, nesta abertura do app. */
const cancelamentosLidos = new Set<string>();

/**
 * Início do motorista aprovado: Ficar online ou offline, a jornada e as corridas
 * pedidas na cidade dele. Com uma corrida aceita, vai direto para ela.
 */
export function Operacao() {
  const p = usePaleta();
  const { dado: jornada, recarregar: lerJornada } = useJornada();
  const online = jornada?.status === 'online';
  const { dado: atual, carregou: leuAtual } = useCorridaDoMotorista();
  const { dado: corridas, erro: erroLista } = useCorridasDisponiveis(online);
  const { estado: posicao } = useEnviarPosicao(online);
  const { usuarioId } = useFicha();
  const cancelamento = useCancelamentoRecebido(usuarioId);
  const [lido, setLido] = useState(false);
  const [mudando, setMudando] = useState(false);
  const [aceitando, setAceitando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  if (atual || jornada?.status === 'on_ride') return <Redirect href={ROTA_CORRIDA} />;

  async function alternar() {
    setMudando(true);
    setErro(null);
    const { error } = await supabase.rpc(online ? 'ficar_offline' : 'ficar_online');
    setMudando(false);
    if (error) setErro(mensagemDaOperacao(error));
    lerJornada();
  }

  async function aceitar(c: CorridaDisponivel) {
    setAceitando(c.id);
    setErro(null);
    const { error } = await supabase.rpc('aceitar_corrida', { p_corrida: c.id });
    setAceitando(null);
    if (error) setErro(mensagemDaOperacao(error));
    else lerJornada();
  }

  const lista = corridas ?? [];
  // A hora é a do servidor: o relógio do celular pode estar errado.
  const avisarCancelamento =
    !!cancelamento &&
    !!jornada &&
    !lido &&
    !cancelamentosLidos.has(cancelamento.id) &&
    Date.parse(jornada.agora) - Date.parse(cancelamento.em) < AVISO_DE_CANCELAMENTO_MS;

  return (
    <Tela
      rodape={
        <Botao
          tamanho="motorista"
          rotulo={online ? 'Ficar offline' : 'Ficar online'}
          carregando={mudando}
          // Com a jornada travada o aviso azul já diz até quando: o botão espera, sem repetir em vermelho.
          disabled={!jornada || !leuAtual || (!online && jornada.bloqueio !== 'nenhum')}
          onPress={alternar}
        />
      }
    >
      {avisarCancelamento ? (
        <Aviso
          tipo="info"
          mensagem={cancelamento.texto}
          acao={{
            rotulo: 'Entendi',
            aoTocar: () => {
              cancelamentosLidos.add(cancelamento.id);
              setLido(true);
            },
          }}
        />
      ) : null}

      <View style={[styles.estado, { backgroundColor: p.surface }]}>
        <Texto variante="titleM" accessibilityLiveRegion="polite">
          {online ? 'Você está online' : 'Você está offline'}
        </Texto>
        {jornada ? (
          <Texto variante="bodyM" cor="textMuted" tabular>
            {formatarDuracao(jornada.segundos_24h)} trabalhadas nas últimas 24 horas. Faltam{' '}
            {formatarDuracao(Math.max(0, jornada.limite_segundos - jornada.segundos_24h))} para o limite.
          </Texto>
        ) : (
          <Texto variante="bodyM" cor="textMuted">
            Carregando sua jornada...
          </Texto>
        )}
      </View>

      {jornada && jornada.bloqueio !== 'nenhum' && jornada.liberado_em ? (
        <Aviso tipo="info" mensagem={`Pela sua jornada, você pode ficar online de novo em ${formatarHorario(jornada.liberado_em)}.`} />
      ) : null}
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}

      {online ? (
        <View style={styles.bloco}>
          <Texto variante="titleS">Corridas perto de você</Texto>
          <Texto variante="bodyS" cor="textMuted">
            {posicao === 'enviando'
              ? 'Embarques até 10 km de onde você está, em qualquer cidade da VMob.'
              : posicao === 'desligada'
                ? 'Buscando sua localização. Por enquanto, aparecem as corridas da sua cidade de cadastro.'
                : 'Sem sua localização, aparecem só as corridas da sua cidade de cadastro. Libere a localização para ver as corridas por perto.'}
          </Texto>
          {erroLista ? <Aviso tipo="info" mensagem="Sem conexão agora. A lista atualiza quando voltar." /> : null}
          {lista.length === 0 ? (
            <Texto variante="bodyM" cor="textMuted">
              Nenhuma corrida pedida agora. A lista atualiza sozinha a cada 5 segundos.
            </Texto>
          ) : (
            lista.map((c) => (
              <View key={c.id} style={[styles.cartao, { backgroundColor: p.surface }]}>
                <MapaDaCorrida corrida={c} />
                <View style={styles.linha}>
                  <Texto variante="display" tabular>
                    {formatarReais(c.parte_cents)}
                  </Texto>
                  <Texto variante="bodyM" cor="textMuted" tabular>
                    {c.km !== null ? `${String(c.km).replace('.', ',')} km` : ''}
                    {c.min !== null ? ` · ${Math.round(c.min)} min` : ''}
                  </Texto>
                </View>
                <Texto variante="bodyS" cor="textMuted">
                  Sua parte (75%) de {formatarReais(c.preco_cents)}
                </Texto>
                {c.teste ? (
                  <Texto variante="labelM" cor="info">
                    Corrida de teste do piloto do pagamento
                  </Texto>
                ) : null}
                {c.pagamento ? (
                  <Texto variante="labelM" cor={c.pagamento === 'cash' ? 'warning' : 'success'}>
                    {c.pagamento === 'cash' ? 'Pagamento em dinheiro' : 'Pix já pago'}
                  </Texto>
                ) : null}
                <Trecho rotulo="Embarque" texto={c.origem} />
                <Trecho rotulo="Destino" texto={c.destino} />
                {c.passageiro ? (
                  <Texto variante="bodyS" cor="textMuted">
                    Passageiro: {c.passageiro}
                  </Texto>
                ) : null}
                <Botao
                  tamanho="motorista"
                  rotulo="Aceitar corrida"
                  carregando={aceitando === c.id}
                  disabled={aceitando !== null}
                  onPress={() => aceitar(c)}
                />
              </View>
            ))
          )}
        </View>
      ) : (
        <Texto variante="bodyM" cor="textMuted">
          Fique online para receber as corridas pedidas na sua cidade.
        </Texto>
      )}
    </Tela>
  );
}

/**
 * Mapa do embarque ao destino em cada corrida oferecida (fundador, 03/12/2026: o motorista precisa
 * ver no mapa onde vai antes de aceitar). A rota é traçada uma vez por corrida; a lista atualiza a
 * cada 5 segundos sem refazer o mapa. O mapa não arrasta, para o dedo rolar a lista.
 */
function MapaDaCorrida({ corrida }: { corrida: CorridaDisponivel }) {
  const de = corrida.origem_coord ?? null;
  const ate = corrida.destino_coord ?? null;
  const [linha, setLinha] = useState<Coordenada[] | null>(null);

  useEffect(() => {
    if (!de || !ate || !MAPBOX_TOKEN) return;
    const controle = new AbortController();
    tracarRota(de, ate, MAPBOX_TOKEN, controle.signal)
      .then((r) => setLinha(r.linha))
      .catch(() => setLinha(null));
    return () => controle.abort();
    // A corrida não muda de lugar: a rota vale enquanto o cartão existir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corrida.id]);

  if (!de || !ate) return null;
  return (
    <View style={styles.mapa} accessibilityLabel="Mapa do embarque ao destino">
      <Mapa token={MAPBOX_TOKEN} estilo="escuro" centro={de} origem={de} destino={ate} rota={linha} interativo={false} />
    </View>
  );
}

function Trecho({ rotulo, texto }: { rotulo: string; texto: string | null }) {
  return (
    <View style={{ gap: tokens.space.s1 }}>
      <Texto variante="labelS" cor="textMuted">
        {rotulo}
      </Texto>
      <Texto variante="bodyM" numberOfLines={2}>
        {limparEndereco(texto) ?? 'Sem endereço'}
      </Texto>
    </View>
  );
}

const styles = StyleSheet.create({
  estado: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s1,
  },
  bloco: {
    gap: tokens.space.s3,
  },
  cartao: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s2,
  },
  mapa: {
    height: 180,
    borderRadius: tokens.radius.item,
    overflow: 'hidden',
  },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
});
