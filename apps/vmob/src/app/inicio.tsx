import { CENTRO_TAUBATE, enderecoDe, Mapa } from '@vmob/mapa';
import { useCidades, useSessao } from '@vmob/supabase';
import { Aviso, Botao, limiteDeLargura, margemLateral, Texto, tokens, useModoTela } from '@vmob/tema';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { situacaoDoEmbarque } from '../lib/area';
import { ID_MINHA_LOCALIZACAO, useCorrida } from '../lib/corrida';
import { type EstadoLocalizacao, useLocalizacao } from '../lib/localizacao';
import { MAPBOX_TOKEN } from '../lib/mapbox';
import { supabase } from '../lib/supabase';

/** Início do passageiro: o mapa ocupa a tela e a folha de baixo pergunta para onde ir. */
export default function Inicio() {
  const sessao = useSessao(supabase);
  const margem = margemLateral[useModoTela()];
  const { estado: localizacao, tentarDeNovo } = useLocalizacao();
  const { origem, destino, definirOrigem, definirDestino } = useCorrida();
  const { estado: estadoCidades } = useCidades(supabase);
  const cidades = estadoCidades.tipo === 'pronto' ? estadoCidades.cidades : null;
  /** Motivo de a localização não servir de embarque (cidade bloqueada ou fora da área). */
  const [recusaLocalizacao, setRecusaLocalizacao] = useState<string | null>(null);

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

  if (sessao === undefined) return null;
  if (sessao === null) return <Redirect href="/" />;

  return (
    <View style={styles.tela}>
      <View style={[styles.coluna, limiteDeLargura]}>
      <View style={styles.areaMapa}>
        <Mapa
          token={MAPBOX_TOKEN}
          centro={origem?.coordenada ?? CENTRO_TAUBATE}
          origem={origem?.coordenada}
          destino={destino?.coordenada}
          mostrarLocalizacao={localizacao.tipo === 'ok'}
        />
        <SafeAreaView edges={['top']} style={[styles.topo, { padding: margem }]} pointerEvents="box-none">
          <Botao variante="secundario" rotulo="Sair" onPress={() => supabase.auth.signOut()} />
        </SafeAreaView>
      </View>

      <SafeAreaView edges={['bottom']} style={[styles.folha, { paddingHorizontal: margem }]}>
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
            <Trecho rotulo="Embarque" nome={origem?.nome ?? 'Escolha o embarque'} detalhe={origem?.detalhe} />
            <Trecho rotulo="Destino" nome={destino.nome} detalhe={destino.detalhe} />
            {/* Próxima etapa do app: preço fechado por modal (PRD, cap. 3) e o botão Confirmar corrida. */}
            <Texto variante="bodyS" cor="textMuted">
              O valor da corrida aparece aqui na próxima etapa do app.
            </Texto>
            <Botao
              variante="secundario"
              rotulo="Trocar destino"
              onPress={() => {
                definirDestino(null);
                router.push('/destino');
              }}
            />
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
              style={({ pressed }) => [styles.campoBusca, pressed && { borderColor: tokens.color.borderStrong }]}
            >
              <Texto variante="bodyM" cor="textMuted">
                Digite o endereço ou o lugar
              </Texto>
            </Pressable>
            {origem ? (
              <Texto variante="bodyS" cor="textMuted" numberOfLines={1}>
                Embarque: {origem.nome}
                {origem.detalhe ? ` · ${origem.detalhe}` : ''}
              </Texto>
            ) : null}
          </View>
        )}
      </SafeAreaView>
      </View>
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
    backgroundColor: tokens.color.bg,
  },
  coluna: {
    flex: 1,
  },
  areaMapa: {
    flex: 1,
  },
  topo: {
    position: 'absolute',
    top: 0,
    right: 0,
    padding: tokens.space.s4,
  },
  folha: {
    backgroundColor: tokens.color.surface,
    borderTopLeftRadius: tokens.radius.base,
    borderTopRightRadius: tokens.radius.base,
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
    backgroundColor: tokens.color.surfaceRaised,
    borderWidth: 1,
    borderColor: tokens.color.border,
    borderRadius: tokens.radius.base,
  },
  trecho: {
    gap: tokens.space.s1,
  },
});
