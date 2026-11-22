import { CENTRO_TAUBATE, enderecoDe, Mapa } from '@vmob/mapa';
import { useSessao } from '@vmob/supabase';
import { Aviso, Botao, Texto, tokens } from '@vmob/tema';
import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ID_MINHA_LOCALIZACAO, useCorrida } from '../lib/corrida';
import { type EstadoLocalizacao, useLocalizacao } from '../lib/localizacao';
import { MAPBOX_TOKEN } from '../lib/mapbox';
import { supabase } from '../lib/supabase';

/** Início do passageiro: o mapa ocupa a tela e a folha de baixo pergunta para onde ir. */
export default function Inicio() {
  const sessao = useSessao(supabase);
  const { estado: localizacao, tentarDeNovo } = useLocalizacao();
  const { origem, destino, definirOrigem, definirDestino } = useCorrida();

  // Com a localização em mãos, ela vira o embarque, a menos que a pessoa já tenha escolhido outro.
  useEffect(() => {
    if (localizacao.tipo !== 'ok' || origem) return;
    definirOrigem({ id: ID_MINHA_LOCALIZACAO, nome: 'Minha localização', detalhe: '', coordenada: localizacao.coordenada });
  }, [localizacao, origem, definirOrigem]);

  // Mostra o endereço da localização, para a pessoa conferir onde vai embarcar.
  const precisaEndereco = origem?.id === ID_MINHA_LOCALIZACAO && !origem.detalhe;
  const coordenadaOrigem = origem?.coordenada;
  useEffect(() => {
    if (!precisaEndereco || !coordenadaOrigem || !MAPBOX_TOKEN) return;
    const controle = new AbortController();
    enderecoDe(coordenadaOrigem, MAPBOX_TOKEN, controle.signal)
      .then((lugar) => {
        if (lugar) {
          definirOrigem({
            id: ID_MINHA_LOCALIZACAO,
            nome: 'Minha localização',
            detalhe: lugar.detalhe || lugar.nome,
            coordenada: coordenadaOrigem,
          });
        }
      })
      .catch(() => {
        // Sem endereço, o embarque continua como "Minha localização".
      });
    return () => controle.abort();
  }, [precisaEndereco, coordenadaOrigem, definirOrigem]);

  if (sessao === undefined) return null;
  if (sessao === null) return <Redirect href="/" />;

  return (
    <View style={styles.tela}>
      <View style={styles.areaMapa}>
        <Mapa
          token={MAPBOX_TOKEN}
          centro={origem?.coordenada ?? CENTRO_TAUBATE}
          origem={origem?.coordenada}
          destino={destino?.coordenada}
          mostrarLocalizacao={localizacao.tipo === 'ok'}
        />
        <SafeAreaView edges={['top']} style={styles.topo} pointerEvents="box-none">
          <Botao variante="secundario" rotulo="Sair" onPress={() => supabase.auth.signOut()} />
        </SafeAreaView>
      </View>

      <SafeAreaView edges={['bottom']} style={styles.folha}>
        <AvisoLocalizacao estado={localizacao} temOrigem={!!origem} aoTentarDeNovo={tentarDeNovo} />

        {destino ? (
          <View style={styles.bloco}>
            <Trecho rotulo="Embarque" nome={origem?.nome ?? 'Escolha o embarque'} detalhe={origem?.detalhe} />
            <Trecho rotulo="Destino" nome={destino.nome} detalhe={destino.detalhe} />
            {/* Próxima etapa do app: preço fechado por modal (PRD, cap. 3) e o botão Confirmar corrida. */}
            <Texto variante="bodyS" cor="textMuted">
              O preço fechado da corrida aparece aqui na próxima etapa do app.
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
  );
}

function AvisoLocalizacao({
  estado,
  temOrigem,
  aoTentarDeNovo,
}: {
  estado: EstadoLocalizacao;
  temOrigem: boolean;
  aoTentarDeNovo: () => void;
}) {
  if (temOrigem) return null;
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
          mensagem="Você está fora da área da VMob. Por enquanto, as corridas começam em Taubaté. Digite um embarque dentro da área."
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
