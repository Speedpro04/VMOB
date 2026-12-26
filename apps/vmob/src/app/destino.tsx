import {
  detalhar,
  ErroBusca,
  novaSessaoDeBusca,
  sugerir,
  tokenValido,
  type Lugar,
  type Sugestao,
} from '@vmob/mapa';
import { useCidades } from '@vmob/supabase';
import { Aviso, Botao, Cabecalho, Campo, limiteDeLargura, margemLateral, Texto, tokens, useModoTela, usePaleta } from '@vmob/tema';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, type TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCorridaAtual } from '../lib/acompanhamento';
import { normalizar, situacaoDoEmbarque } from '../lib/area';
import { useCorrida } from '../lib/corrida';
import { MAPBOX_TOKEN } from '../lib/mapbox';
import { supabase } from '../lib/supabase';

type CampoAtivo = 'origem' | 'destino';

type EstadoBusca =
  | { tipo: 'curto' }
  /** O campo mostra o endereço que já vale: não há o que buscar. */
  | { tipo: 'escolhido' }
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; sugestoes: Sugestao[] }
  | { tipo: 'erro'; mensagem: string };

const MINIMO_LETRAS = 3;

/** Volta ao mapa. Se a busca foi aberta direto pelo endereço, não há tela anterior. */
function voltar() {
  if (router.canGoBack()) router.back();
  else router.replace('/inicio');
}
const ESPERA_DIGITACAO_MS = 300;

/** Para comparar o que foi digitado com o nome do lugar: sem acento, pontuação nem maiúscula. */
function semPontuacao(texto: string): string {
  return normalizar(texto).replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Busca de embarque e destino. Abre com o foco no destino. */
export default function Destino() {
  const p = usePaleta();
  const { origem, destino, definirOrigem, definirDestino } = useCorrida();
  const { estado: estadoCidades } = useCidades(supabase);
  const cidades = estadoCidades.tipo === 'pronto' ? estadoCidades.cidades : null;
  const sessao = useMemo(novaSessaoDeBusca, []);
  const margem = margemLateral[useModoTela()];
  const refOrigem = useRef<ComponentRef<typeof TextInput>>(null);
  const refDestino = useRef<ComponentRef<typeof TextInput>>(null);

  // Pelo aviso de embarque aproximado, a tela abre já no campo Embarque.
  const { campo } = useLocalSearchParams<{ campo?: string }>();
  const corrigirEmbarque = campo === 'origem';
  const [ativo, setAtivo] = useState<CampoAtivo>(corrigirEmbarque ? 'origem' : 'destino');
  const [textoOrigem, setTextoOrigem] = useState(origem?.nome ?? '');
  const [textoDestino, setTextoDestino] = useState(destino?.nome ?? '');
  const [busca, setBusca] = useState<EstadoBusca>({ tipo: 'curto' });
  const [tentativa, setTentativa] = useState(0);
  /** Id do resultado tocado, enquanto o endereço completo não chega. */
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  const [erroEscolha, setErroEscolha] = useState<string | null>(null);
  /** Embarque recusado porque a cidade está bloqueada ou fora da área: é aviso, não erro. */
  const [avisoEmbarque, setAvisoEmbarque] = useState<string | null>(null);

  const texto = (ativo === 'origem' ? textoOrigem : textoDestino).trim();
  const temToken = tokenValido(MAPBOX_TOKEN);
  const lugarDoCampo = ativo === 'origem' ? origem : destino;
  const escolhido = !!lugarDoCampo && texto === lugarDoCampo.nome;

  // Já existe uma corrida, pedida em outro aparelho ou antes de recarregar a página: vai para ela, em vez
  // de deixar a pessoa montar outra e só avisar no fim (26/12/2026).
  const corridaAtual = useCorridaAtual();
  useEffect(() => {
    if (!corridaAtual) return;
    if (router.canGoBack()) router.back(); // o mapa, embaixo desta tela, leva para a corrida
    else router.replace({ pathname: '/corrida', params: { id: corridaAtual } } as unknown as Href);
  }, [corridaAtual]);

  // Sugestões enquanto a pessoa digita, com uma pequena espera para não buscar a cada letra.
  useEffect(() => {
    // O endereço que já vale não é uma busca: repetir a lista fazia parecer que ele não tinha sido aceito.
    if (escolhido) {
      setBusca({ tipo: 'escolhido' });
      return;
    }
    if (!temToken || texto.length < MINIMO_LETRAS) {
      setBusca({ tipo: 'curto' });
      return;
    }
    setBusca({ tipo: 'carregando' });
    const controle = new AbortController();
    const espera = setTimeout(() => {
      sugerir(texto, { token: MAPBOX_TOKEN!, sessao, perto: origem?.coordenada, sinal: controle.signal })
        .then((sugestoes) => setBusca({ tipo: 'pronto', sugestoes }))
        .catch((erro: unknown) => {
          if ((erro as Error).name === 'AbortError') return;
          setBusca({ tipo: 'erro', mensagem: erro instanceof ErroBusca ? erro.message : 'A busca falhou. Tente de novo.' });
        });
    }, ESPERA_DIGITACAO_MS);
    return () => {
      clearTimeout(espera);
      controle.abort();
    };
  }, [texto, escolhido, sessao, temToken, tentativa, origem?.coordenada]);

  function aplicar(lugar: Lugar) {
    if (ativo === 'origem') {
      // O destino pode ser em cidade vizinha; o embarque precisa estar numa cidade liberada.
      const situacao = situacaoDoEmbarque(lugar, cidades);
      if (situacao.tipo === 'bloqueado') {
        setAvisoEmbarque(situacao.mensagem);
        return;
      }
      definirOrigem(lugar);
      setTextoOrigem(lugar.nome);
      if (destino) voltar();
      else {
        setAtivo('destino');
        refDestino.current?.focus();
      }
    } else {
      definirDestino(lugar);
      setTextoDestino(lugar.nome);
      if (origem) voltar();
      else {
        setAtivo('origem');
        refOrigem.current?.focus();
      }
    }
  }

  /** Enter escolhe quando não há dúvida: um resultado só, ou um com o nome igual ao digitado. */
  function confirmarDigitado() {
    if (busca.tipo !== 'pronto' || escolhendo) return;
    const { sugestoes } = busca;
    const certa = sugestoes.length === 1 ? sugestoes[0] : sugestoes.find((s) => semPontuacao(s.nome) === semPontuacao(texto));
    if (certa) void escolher(certa);
  }

  async function escolher(sugestao: Sugestao) {
    setEscolhendo(sugestao.id);
    setErroEscolha(null);
    try {
      const lugar = await detalhar(sugestao.id, { token: MAPBOX_TOKEN!, sessao });
      if (lugar) aplicar(lugar);
      else setErroEscolha('Não achamos esse lugar no mapa. Tente outro resultado.');
    } catch (erro) {
      setErroEscolha(erro instanceof ErroBusca ? erro.message : 'Não foi possível abrir esse lugar. Tente de novo.');
    } finally {
      setEscolhendo(null);
    }
  }

  return (
    <View style={[styles.tela, { backgroundColor: p.fundo }]}>
      <Cabecalho />
      <SafeAreaView style={[styles.coluna, limiteDeLargura]} edges={['bottom']}>
      <View style={[styles.cabecalho, { paddingHorizontal: margem }]}>
        <Texto variante="titleL" accessibilityRole="header">
          {ativo === 'origem' ? 'De onde você sai?' : 'Para onde?'}
        </Texto>
        <Botao variante="secundario" rotulo="Fechar" onPress={() => voltar()} />
      </View>

      <View style={[styles.campos, { borderBottomColor: p.border, paddingHorizontal: margem }]}>
        <Campo
          ref={refOrigem}
          rotulo="Embarque"
          placeholder="Endereço de embarque"
          value={textoOrigem}
          onChangeText={(t) => {
            setTextoOrigem(t);
            setErroEscolha(null);
            setAvisoEmbarque(null);
          }}
          onFocus={() => setAtivo('origem')}
          autoFocus={corrigirEmbarque}
          selectTextOnFocus
          returnKeyType="search"
          onSubmitEditing={confirmarDigitado}
          autoCorrect={false}
        />
        <Campo
          ref={refDestino}
          rotulo="Destino"
          placeholder="Endereço ou nome do lugar"
          value={textoDestino}
          onChangeText={(t) => {
            setTextoDestino(t);
            setErroEscolha(null);
            setAvisoEmbarque(null);
          }}
          onFocus={() => setAtivo('destino')}
          autoFocus={!corrigirEmbarque}
          selectTextOnFocus
          returnKeyType="search"
          onSubmitEditing={confirmarDigitado}
          autoCorrect={false}
        />
      </View>

      <ScrollView contentContainerStyle={[styles.resultados, { paddingHorizontal: margem }]} keyboardShouldPersistTaps="handled">
        {avisoEmbarque ? <Aviso tipo="info" mensagem={avisoEmbarque} /> : null}
        {erroEscolha ? <Aviso tipo="erro" mensagem={erroEscolha} /> : null}
        {!temToken ? (
          <Aviso tipo="info" mensagem="A busca de endereços ainda não está configurada (falta o token da Mapbox)." />
        ) : (
          <Resultados
            busca={busca}
            campo={ativo}
            texto={texto}
            escolhendo={escolhendo}
            aoEscolher={escolher}
            aoTentarDeNovo={() => setTentativa((n) => n + 1)}
          />
        )}
      </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function Resultados({
  busca,
  campo,
  texto,
  escolhendo,
  aoEscolher,
  aoTentarDeNovo,
}: {
  busca: EstadoBusca;
  campo: CampoAtivo;
  texto: string;
  escolhendo: string | null;
  aoEscolher: (s: Sugestao) => void;
  aoTentarDeNovo: () => void;
}) {
  const p = usePaleta();
  switch (busca.tipo) {
    case 'escolhido':
      return (
        <Texto variante="bodyS" cor="textMuted">
          {campo === 'origem' ? 'Embarque escolhido.' : 'Destino escolhido.'} Para trocar, digite outro endereço.
        </Texto>
      );
    case 'curto':
      return (
        <Texto variante="bodyS" cor="textMuted">
          {texto.length > 0 ? `Digite pelo menos ${MINIMO_LETRAS} letras.` : 'Digite a rua, o bairro ou o nome do lugar.'}
        </Texto>
      );
    case 'carregando':
      return (
        <View accessibilityLabel="Buscando endereços" accessibilityState={{ busy: true }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.linha}>
              <View style={[styles.esqueleto, { width: 180, backgroundColor: p.surfaceRaised }]} />
              <View style={[styles.esqueleto, { width: 240, height: 10, backgroundColor: p.surfaceRaised }]} />
            </View>
          ))}
        </View>
      );
    case 'erro':
      return <Aviso tipo="erro" mensagem={busca.mensagem} acao={{ rotulo: 'Tentar de novo', aoTocar: aoTentarDeNovo }} />;
    case 'pronto':
      if (busca.sugestoes.length === 0) {
        return (
          <Aviso
            tipo="info"
            mensagem="Nenhum lugar com esse nome nas cidades da VMob. Tente o nome da rua ou do bairro."
          />
        );
      }
      return (
        <View>
          <Texto variante="labelM" cor="textMuted">
            Toque no endereço certo
          </Texto>
          {busca.sugestoes.map((s) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={`${s.nome}, ${s.detalhe}`}
              accessibilityState={{ busy: escolhendo === s.id, disabled: !!escolhendo }}
              disabled={!!escolhendo}
              onPress={() => aoEscolher(s)}
              style={(toque) => [
                styles.linha,
                { borderBottomColor: p.border },
                // `hovered` só existe na web: no computador, mostra que a linha é para tocar.
                (toque.pressed || (toque as { hovered?: boolean }).hovered || escolhendo === s.id) && { backgroundColor: p.surface },
              ]}
            >
              <Texto variante="bodyM" numberOfLines={1}>
                {s.nome}
              </Texto>
              {escolhendo === s.id || s.detalhe ? (
                <Texto variante="bodyS" cor="textMuted" numberOfLines={1}>
                  {escolhendo === s.id ? 'Escolhendo este endereço...' : s.detalhe}
                </Texto>
              ) : null}
            </Pressable>
          ))}
        </View>
      );
  }
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
  },
  coluna: {
    flex: 1,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: tokens.space.s4,
    paddingTop: tokens.space.s6,
  },
  campos: {
    padding: tokens.space.s4,
    gap: tokens.space.s3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultados: {
    padding: tokens.space.s4,
    gap: tokens.space.s3,
  },
  linha: {
    minHeight: tokens.size.touchDriver,
    justifyContent: 'center',
    paddingVertical: tokens.space.s2,
    gap: tokens.space.s1,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  esqueleto: {
    height: 12,
    borderRadius: tokens.radius.item,
  },
});
