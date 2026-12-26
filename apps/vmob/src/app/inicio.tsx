import { CENTRO_TAUBATE, enderecoDe, Mapa } from '@vmob/mapa';
import { formatarReais, useCidades, useSessao } from '@vmob/supabase';
import {
  Aviso,
  Botao,
  Cabecalho,
  limiteDeLargura,
  margemLateral,
  Opcoes,
  TelaCarregando,
  Texto,
  tokens,
  useModoTela,
  usePaleta,
} from '@vmob/tema';
import { type Href, Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { situacaoDoEmbarque } from '../lib/area';
import { avaliacoesAdiadas } from '../lib/acompanhamento';
import { mensagemDaCotacao, NOME_DA_FAIXA, useCotacao } from '../lib/cotacao';
import { ID_MINHA_LOCALIZACAO, useCorrida } from '../lib/corrida';
import { type EstadoLocalizacao, useLocalizacao } from '../lib/localizacao';
import { MAPBOX_TOKEN } from '../lib/mapbox';
import { type FormaDePagamento, type Formas, useFormasDePagamento } from '../lib/pagamento';
import { perfilCompleto, usePerfil } from '../lib/perfil';
import { supabase } from '../lib/supabase';

/** Início do passageiro: o mapa ocupa a tela e a folha de baixo pergunta para onde ir. */
export default function Inicio() {
  const sessao = useSessao(supabase);
  const { perfil } = usePerfil();
  const modo = useModoTela();
  const margem = margemLateral[modo];
  // No tablet e no computador o mapa fica com a mesma margem da folha, alinhado à busca.
  // No celular ele vai de ponta a ponta, como nos apps de mobilidade.
  const mapaAlinhado = modo === 'celular' ? null : { marginHorizontal: margem, marginTop: tokens.space.s4, borderRadius: tokens.radius.bloco, overflow: 'hidden' as const };
  const p = usePaleta();
  const { estado: localizacao, tentarDeNovo } = useLocalizacao();
  const { origem, destino, definirOrigem, definirDestino } = useCorrida();
  const { estado: estadoCidades } = useCidades(supabase);
  const cidades = estadoCidades.tipo === 'pronto' ? estadoCidades.cidades : null;
  /** Motivo de a localização não servir de embarque (cidade bloqueada ou fora da área). */
  const [recusaLocalizacao, setRecusaLocalizacao] = useState<string | null>(null);
  const { estado: cotacao, tentarDeNovo: cotarDeNovo } = useCotacao(origem, destino);
  const [pedindo, setPedindo] = useState(false);
  const [erroPedido, setErroPedido] = useState<string | null>(null);
  /** Corrida em andamento (ou a última sem avaliação): o app volta direto para ela. */
  const [corridaAtual, setCorridaAtual] = useState<string | null | undefined>(undefined);
  /** Pagamento pelo VMob Pay: só aparece quando o servidor diz que vale para esta conta. */
  const formas = useFormasDePagamento(!!sessao && !!destino);
  const [forma, setForma] = useState<FormaDePagamento | null>(null);
  const formaValida = formas?.ativo ? (forma === 'pix' && formas.pix) || (forma === 'cash' && formas.dinheiro) : true;

  // Pix já vem escolhido; dinheiro só se for a única forma.
  useEffect(() => {
    if (!formas?.ativo) return;
    setForma((atual) => {
      if ((atual === 'pix' && formas.pix) || (atual === 'cash' && formas.dinheiro)) return atual;
      return formas.pix ? 'pix' : formas.dinheiro ? 'cash' : null;
    });
  }, [formas]);

  useEffect(() => {
    if (!sessao) return;
    let ativo = true;
    supabase.rpc('minha_corrida_atual').then(({ data }) => {
      if (ativo) setCorridaAtual((data as string | null) ?? null);
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  function corrigirEmbarque() {
    router.push({ pathname: '/destino', params: { campo: 'origem' } } as unknown as Href);
  }

  async function confirmarCorrida() {
    if (!origem || !destino || cotacao.tipo !== 'pronto') return;
    if (!origem.cidade) {
      setErroPedido('Não identificamos a cidade do embarque. Digite o endereço de embarque na busca.');
      return;
    }
    if (formas?.ativo && !formaValida) {
      setErroPedido('Escolha como você vai pagar.');
      return;
    }
    setPedindo(true);
    setErroPedido(null);
    const { data, error } = await supabase.rpc('pedir_corrida', {
      p_origem_lat: origem.coordenada[1],
      p_origem_lng: origem.coordenada[0],
      p_origem_label: rotuloDoLugar(origem),
      p_destino_lat: destino.coordenada[1],
      p_destino_lng: destino.coordenada[0],
      p_destino_label: rotuloDoLugar(destino),
      p_km: cotacao.rota.km,
      p_min: cotacao.rota.min,
      p_cidade: origem.cidade,
      ...(formas?.ativo && forma ? { p_pagamento: forma } : {}),
    });
    setPedindo(false);
    if (error) {
      setErroPedido(mensagemDaCotacao(error));
      return;
    }
    definirDestino(null);
    router.replace({ pathname: '/corrida', params: { id: data as string } } as unknown as Href);
  }

  // Com a localização em mãos, ela vira o embarque, a menos que a pessoa já tenha escolhido outro.
  useEffect(() => {
    if (localizacao.tipo !== 'ok' || origem || recusaLocalizacao) return;
    definirOrigem({ id: ID_MINHA_LOCALIZACAO, nome: 'Minha localização', detalhe: '', coordenada: localizacao.coordenada });
  }, [localizacao, origem, recusaLocalizacao, definirOrigem]);

  // Mostra o endereço da localização, para a pessoa conferir onde vai embarcar.
  const precisaEndereco = origem?.id === ID_MINHA_LOCALIZACAO && !origem.detalhe;
  const coordenadaOrigem = origem?.coordenada;
  // Também confere se a cidade da localização está liberada para embarque.
  const cidadesCarregando = estadoCidades.tipo === 'carregando';
  useEffect(() => {
    if (!precisaEndereco || !coordenadaOrigem || !MAPBOX_TOKEN || cidadesCarregando) return;
    const controle = new AbortController();
    enderecoDe(coordenadaOrigem, MAPBOX_TOKEN, controle.signal)
      .then((lugar) => {
        const situacao = situacaoDoEmbarque({ coordenada: coordenadaOrigem, cidade: lugar?.cidade }, cidades);
        if (situacao.tipo === 'bloqueado') {
          definirOrigem(null);
          setRecusaLocalizacao(situacao.mensagem);
          return;
        }
        if (lugar) {
          definirOrigem({
            id: ID_MINHA_LOCALIZACAO,
            nome: 'Minha localização',
            detalhe: lugar.detalhe || lugar.nome,
            coordenada: coordenadaOrigem,
            cidade: lugar.cidade,
          });
        }
      })
      .catch(() => {
        // Sem endereço, o embarque continua como "Minha localização".
      });
    return () => controle.abort();
  }, [precisaEndereco, coordenadaOrigem, cidadesCarregando, cidades, definirOrigem]);

  if (sessao === undefined) return <TelaCarregando />;
  if (sessao === null) return <Redirect href="/" />;
  // Primeiro acesso: nome e celular antes de pedir corrida.
  if (perfil !== undefined && !perfilCompleto(perfil)) return <Redirect href="/cadastro" />;
  if (corridaAtual && !avaliacoesAdiadas.has(corridaAtual)) return <Redirect href={{ pathname: '/corrida', params: { id: corridaAtual } } as unknown as Href} />;

  return (
    <View style={[styles.tela, { backgroundColor: p.fundo }]}>
      <Cabecalho />
      <View style={[styles.coluna, limiteDeLargura]}>
      <View style={[styles.areaMapa, mapaAlinhado]}>
        <Mapa
          token={MAPBOX_TOKEN}
          centro={origem?.coordenada ?? CENTRO_TAUBATE}
          origem={origem?.coordenada}
          destino={destino?.coordenada}
          rota={cotacao.tipo === 'pronto' ? cotacao.rota.linha : null}
          mostrarLocalizacao={localizacao.tipo === 'ok'}
        />
      </View>

      <SafeAreaView edges={['bottom']} style={[styles.folha, { backgroundColor: p.fundo, paddingHorizontal: margem }]}>
        <AvisoLocalizacao
          estado={localizacao}
          temOrigem={!!origem}
          recusa={recusaLocalizacao}
          mensagemForaDaArea={
            localizacao.tipo === 'fora-da-area'
              ? situacaoDoEmbarque({ coordenada: localizacao.coordenada }, cidades)
              : null
          }
          aoTentarDeNovo={tentarDeNovo}
        />

        {destino ? (
          <View style={styles.bloco}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Corrigir o embarque"
              onPress={corrigirEmbarque}
            >
              <Trecho rotulo="Embarque" nome={origem?.nome ?? 'Escolha o embarque'} detalhe={origem?.detalhe} />
            </Pressable>
            <AvisoGps visivel={origem?.id === ID_MINHA_LOCALIZACAO} aoCorrigir={corrigirEmbarque} />
            <Trecho rotulo="Destino" nome={destino.nome} detalhe={destino.detalhe} />
            <Valor estado={cotacao} aoTentarDeNovo={cotarDeNovo} />
            {formas?.ativo ? <EscolhaDoPagamento formas={formas} forma={forma} aoEscolher={setForma} /> : null}
            {erroPedido ? <Aviso tipo="erro" mensagem={erroPedido} /> : null}
            <View style={styles.acoes}>
              <Botao
                rotulo={formas?.ativo && forma === 'pix' ? 'Confirmar e pagar com Pix' : 'Confirmar corrida'}
                carregando={pedindo}
                disabled={cotacao.tipo !== 'pronto' || (!!destino && formas === undefined) || !formaValida}
                onPress={confirmarCorrida}
              />
              <Botao
                variante="secundario"
                rotulo="Trocar destino"
                disabled={pedindo}
                onPress={() => {
                  definirDestino(null);
                  router.push('/destino');
                }}
              />
            </View>
          </View>
        ) : (
          <View style={styles.bloco}>
            <Texto variante="titleM" accessibilityRole="header">
              Para onde?
            </Texto>
            <Pressable
              accessibilityRole="search"
              accessibilityLabel="Buscar destino"
              onPress={() => router.push('/destino')}
              style={({ pressed }) => [
                styles.campoBusca,
                { backgroundColor: p.surface, borderColor: p.borderStrong },
                pressed && { backgroundColor: p.surfaceRaised },
              ]}
            >
              <Texto variante="bodyM" cor="textMuted">
                Digite o endereço ou o lugar
              </Texto>
            </Pressable>
            {origem ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Corrigir o embarque" onPress={corrigirEmbarque}>
                <Texto variante="bodyS" cor="textMuted" numberOfLines={1}>
                  Embarque: {origem.id === ID_MINHA_LOCALIZACAO && origem.detalhe ? origem.detalhe : origem.nome}
                </Texto>
              </Pressable>
            ) : null}
            <AvisoGps visivel={origem?.id === ID_MINHA_LOCALIZACAO} aoCorrigir={corrigirEmbarque} />
          </View>
        )}
      </SafeAreaView>
      </View>
    </View>
  );
}

/** Embarque pelo GPS é aproximado: avisa e leva para corrigir o número. */
function AvisoGps({ visivel, aoCorrigir }: { visivel: boolean; aoCorrigir: () => void }) {
  if (!visivel) return null;
  return (
    <Texto variante="bodyS" cor="action" accessibilityRole="button" onPress={aoCorrigir}>
      Endereço aproximado pelo GPS. Confira o número e toque aqui para corrigir.
    </Texto>
  );
}

/** Nome e endereço sem repetir: a Mapbox às vezes já traz o nome no começo do endereço. */
function rotuloDoLugar(lugar: { nome: string; detalhe?: string }): string {
  if (!lugar.detalhe) return lugar.nome;
  // O embarque pelo GPS chama-se "Minha localização"; para o motorista vale só o endereço.
  if (lugar.nome === 'Minha localização') return lugar.detalhe;
  if (lugar.detalhe.startsWith(lugar.nome)) return lugar.detalhe;
  return `${lugar.nome}, ${lugar.detalhe}`;
}

/** Valor da corrida calculado pelo servidor para a rota escolhida, na faixa de horário de agora. */
function Valor({
  estado,
  aoTentarDeNovo,
}: {
  estado: ReturnType<typeof useCotacao>['estado'];
  aoTentarDeNovo: () => void;
}) {
  if (estado.tipo === 'erro') {
    return <Aviso tipo="erro" mensagem={estado.mensagem} acao={{ rotulo: 'Tentar de novo', aoTocar: aoTentarDeNovo }} />;
  }
  if (estado.tipo !== 'pronto') {
    return (
      <Texto variante="bodyS" cor="textMuted" accessibilityLiveRegion="polite">
        Calculando a rota e o valor...
      </Texto>
    );
  }
  const { cotacao, rota } = estado;
  if (cotacao.teste) {
    return (
      <View style={styles.valor}>
        <View style={styles.linhaValor}>
          <Texto variante="display" tabular accessibilityLabel={`Valor da corrida de teste: ${formatarReais(cotacao.preco_cents)}`}>
            {formatarReais(cotacao.preco_cents)}
          </Texto>
          <Texto variante="bodyM" cor="textMuted" tabular>
            {String(rota.km).replace('.', ',')} km · {rota.min} min
          </Texto>
        </View>
        <Texto variante="labelM" cor="info">
          Corrida de teste do piloto do pagamento: valor fixo, cobrado de verdade.
        </Texto>
      </View>
    );
  }
  return (
    <View style={styles.valor}>
      <View style={styles.linhaValor}>
        <Texto variante="display" tabular accessibilityLabel={`Valor da corrida: ${formatarReais(cotacao.preco_cents)}`}>
          {formatarReais(cotacao.preco_cents)}
        </Texto>
        <Texto variante="bodyM" cor="textMuted" tabular>
          {String(rota.km).replace('.', ',')} km · {rota.min} min
        </Texto>
      </View>
      {cotacao.chuva ? (
        <Texto variante="labelM" cor="info">
          Chovendo agora perto do embarque: vale a tarifa de chuva.
        </Texto>
      ) : null}
      <Texto variante="bodyS" cor="textMuted">
        Valor de carro {NOME_DA_FAIXA[cotacao.faixa]}: {formatarReais(cotacao.km_cents)} por km e{' '}
        {formatarReais(cotacao.minuto_cents)} por minuto. Espera em paradas e mudança de destino alteram o valor.
      </Texto>
    </View>
  );
}

/** Pix ou dinheiro (contrato do Pay, 5.1). Com pendência aberta, o servidor só libera Pix. */
function EscolhaDoPagamento({
  formas,
  forma,
  aoEscolher,
}: {
  formas: Formas;
  forma: FormaDePagamento | null;
  aoEscolher: (f: FormaDePagamento) => void;
}) {
  const opcoes: { valor: FormaDePagamento; rotulo: string }[] = [];
  if (formas.pix) opcoes.push({ valor: 'pix', rotulo: 'Pix agora, pelo app' });
  if (formas.dinheiro) opcoes.push({ valor: 'cash', rotulo: 'Dinheiro, ao motorista' });
  if (opcoes.length === 0) {
    return <Aviso tipo="info" mensagem="Nenhuma forma de pagamento disponível agora. Tente de novo em alguns minutos." />;
  }
  return (
    <View style={styles.bloco}>
      <Opcoes tamanho="motorista" rotulo="Como você vai pagar?" opcoes={opcoes} valor={forma} aoEscolher={aoEscolher} />
      {formas.pix && !formas.dinheiro ? (
        <Texto variante="bodyS" cor="textMuted">
          Você tem um valor em aberto de uma corrida anterior. Ele entra neste Pix e, depois de pago, o dinheiro volta a
          ficar disponível.
        </Texto>
      ) : forma === 'pix' ? (
        <Texto variante="bodyS" cor="textMuted">
          O motorista só é chamado depois que o Pix for pago. Se a corrida for cancelada sem taxa, o valor volta para você.
        </Texto>
      ) : null}
    </View>
  );
}

function AvisoLocalizacao({
  estado,
  temOrigem,
  recusa,
  mensagemForaDaArea,
  aoTentarDeNovo,
}: {
  estado: EstadoLocalizacao;
  temOrigem: boolean;
  recusa: string | null;
  mensagemForaDaArea: ReturnType<typeof situacaoDoEmbarque> | null;
  aoTentarDeNovo: () => void;
}) {
  if (temOrigem) return null;
  if (recusa) return <Aviso tipo="info" mensagem={`${recusa} Digite o endereço de embarque na busca.`} />;
  switch (estado.tipo) {
    case 'negada':
      return (
        <Aviso
          tipo="info"
          mensagem="Sem acesso à sua localização. Você pode digitar o endereço de embarque na busca."
          acao={{ rotulo: 'Permitir localização', aoTocar: aoTentarDeNovo }}
        />
      );
    case 'indisponivel':
      return (
        <Aviso
          tipo="info"
          mensagem="Não conseguimos achar sua localização agora. Digite o endereço de embarque na busca."
          acao={{ rotulo: 'Tentar de novo', aoTocar: aoTentarDeNovo }}
        />
      );
    case 'fora-da-area':
      return (
        <Aviso
          tipo="info"
          mensagem={
            mensagemForaDaArea?.tipo === 'bloqueado'
              ? `${mensagemForaDaArea.mensagem} Digite o endereço de embarque na busca.`
              : 'Você está fora da área da VMob. Digite um embarque dentro da área.'
          }
        />
      );
    default:
      return null;
  }
}

function Trecho({ rotulo, nome, detalhe }: { rotulo: string; nome: string; detalhe?: string }) {
  return (
    <View style={styles.trecho}>
      <Texto variante="labelS" cor="textMuted">
        {rotulo}
      </Texto>
      <Texto variante="titleS" numberOfLines={1}>
        {nome}
      </Texto>
      {detalhe ? (
        <Texto variante="bodyS" cor="textMuted" numberOfLines={1}>
          {detalhe}
        </Texto>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
  },
  coluna: {
    flex: 1,
  },
  areaMapa: {
    flex: 1,
  },
  folha: {
    borderTopLeftRadius: tokens.radius.bloco,
    borderTopRightRadius: tokens.radius.bloco,
    paddingHorizontal: tokens.space.s4,
    paddingTop: tokens.space.s4,
    paddingBottom: tokens.space.s4,
    gap: tokens.space.s4,
  },
  bloco: {
    gap: tokens.space.s3,
  },
  campoBusca: {
    minHeight: tokens.size.touchDriver,
    justifyContent: 'center',
    paddingHorizontal: tokens.space.s4,
    borderWidth: 1,
    borderRadius: tokens.radius.item,
  },
  acoes: {
    gap: tokens.space.s3,
  },
  valor: {
    gap: tokens.space.s1,
  },
  linhaValor: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: tokens.space.s3,
  },
  trecho: {
    gap: tokens.space.s1,
  },
});
