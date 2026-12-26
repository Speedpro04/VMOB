import { CENTRO_TAUBATE, Mapa } from '@vmob/mapa';
import { formatarReais, limparEndereco, linksDoCelular, mensagemDeErro, useSessao } from '@vmob/supabase';
import {
  Aviso,
  Botao,
  Cabecalho,
  Campo,
  Estrelas,
  limiteDeLargura,
  margemLateral,
  Marcar,
  Opcoes,
  Tela,
  Texto,
  tokens,
  useModoTela,
  usePaleta,
} from '@vmob/tema';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AguardandoPagamento } from '../components/AguardandoPagamento';
import { avaliacoesAdiadas, type CorridaDoPassageiro, useAcompanhamento } from '../lib/acompanhamento';
import { MAPBOX_TOKEN } from '../lib/mapbox';
import { supabase } from '../lib/supabase';

const MOTIVOS = ['Demorou demais', 'Mudei de planos', 'Pedi por engano', 'Outro motivo'];

/** Prazo do cancelamento grátis depois do aceite (política de cancelamento, 13/11/2026). */
const CANCELAMENTO_GRATIS_S = 120;

/** Motivo que o banco grava quando ninguém aceita em 15 minutos (`pay_encerrar_vencidos`). */
const SEM_MOTORISTA = 'sistema: nenhum motorista aceitou';

/** Etiquetas de avaliação do PRD 8.1. */
const ETIQUETAS_BOAS = ['Carro limpo e confortável', 'Simpatia e respeito', 'Boa condução', 'Música e clima agradável'];
const ETIQUETAS_RUINS = [
  'Veículo sujo ou danificado',
  'Motorista grosseiro ou inadequado',
  'Condução perigosa ou excesso de velocidade',
  'Rota ineficiente ou atraso injustificado',
];

const TITULO: Record<CorridaDoPassageiro['status'], string> = {
  awaiting_payment: 'Pagamento',
  requested: 'Procurando motorista',
  accepted: 'Motorista a caminho',
  in_progress: 'Em corrida',
  completed: 'Corrida concluída',
  cancelled: 'Corrida cancelada',
};

/** Acompanhamento da corrida do passageiro, do pedido à avaliação. */
export default function TelaCorrida() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const sessao = useSessao(supabase);
  const { corrida, erro, recarregar } = useAcompanhamento(id);
  const p = usePaleta();
  const modo = useModoTela();
  const margem = margemLateral[modo];
  // No tablet e no computador o mapa fica com a mesma margem da folha, alinhado à busca.
  // No celular ele vai de ponta a ponta, como nos apps de mobilidade.
  const mapaAlinhado = modo === 'celular' ? null : { marginHorizontal: margem, marginTop: tokens.space.s4, borderRadius: tokens.radius.bloco, overflow: 'hidden' as const };

  if (sessao === null) return <Redirect href="/" />;
  if (!id) return <Redirect href="/inicio" />;

  if (!corrida) {
    return (
      <Tela>
        {erro ? (
          <Aviso tipo="erro" mensagem={erro} acao={{ rotulo: 'Tentar de novo', aoTocar: recarregar }} />
        ) : (
          <Texto variante="bodyM" cor="textMuted">
            Carregando sua corrida...
          </Texto>
        )}
      </Tela>
    );
  }

  if (corrida.status === 'completed') return corrida.avaliou ? <Resumo corrida={corrida} /> : <Avaliacao corrida={corrida} />;
  if (corrida.status === 'cancelled') return <Cancelada corrida={corrida} />;
  if (corrida.status === 'awaiting_payment') return <AguardandoPagamento corrida={corrida} aoMudar={recarregar} />;

  return (
    <View style={[styles.tela, { backgroundColor: p.fundo }]}>
      <Cabecalho />
      <View style={[styles.coluna, limiteDeLargura]}>
        <View style={[styles.areaMapa, mapaAlinhado]}>
          <Mapa
            token={MAPBOX_TOKEN}
            centro={corrida.origem_coord ?? CENTRO_TAUBATE}
            origem={corrida.origem_coord}
            destino={corrida.destino_coord}
          />
        </View>
        <SafeAreaView edges={['bottom']} style={[styles.folha, { backgroundColor: p.fundo, paddingHorizontal: margem }]}>
          <Texto variante="titleM" accessibilityRole="header" accessibilityLiveRegion="polite">
            {TITULO[corrida.status]}
          </Texto>
          {erro ? <Aviso tipo="info" mensagem="Sem conexão agora. A situação da corrida atualiza quando voltar." /> : null}
          <EmAndamento corrida={corrida} />
        </SafeAreaView>
      </View>
    </View>
  );
}

function EmAndamento({ corrida }: { corrida: CorridaDoPassageiro }) {
  const p = usePaleta();
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const segundosDesdeAceite =
    corrida.aceita_em ? (new Date(corrida.agora).getTime() - new Date(corrida.aceita_em).getTime()) / 1000 : 0;
  // Mesma regra do servidor (política de cancelamento): grátis antes do aceite e até 2 minutos
  // depois dele, desde que o motorista ainda não tenha chegado ao embarque.
  const avisoTaxa =
    corrida.status === 'requested'
      ? 'Cancelar agora é grátis.'
      : !corrida.chegou_em && segundosDesdeAceite <= CANCELAMENTO_GRATIS_S
        ? 'Cancelar é grátis até 2 minutos depois do aceite.'
        : `Cancelar agora tem taxa de ${formatarReais(500)}, conforme a política de cancelamento.`;

  async function cancelar() {
    if (!motivo) {
      setErro('Escolha o motivo do cancelamento.');
      return;
    }
    setEnviando(true);
    setErro(null);
    const { error } = await supabase.rpc('cancelar_corrida', { p_corrida: corrida.id, p_motivo: motivo });
    setEnviando(false);
    if (error) setErro(mensagemDeErro(error));
    else router.replace('/inicio');
  }

  return (
    <View style={styles.bloco}>
      {corrida.status === 'requested' ? (
        <Texto variante="bodyM" cor="textMuted">
          Seu pedido foi enviado aos motoristas da VMob perto de você. Esta tela atualiza sozinha.
        </Texto>
      ) : null}

      {corrida.status === 'accepted' && corrida.chegou_em ? (
        <Texto variante="titleS" cor="success" accessibilityLiveRegion="assertive">
          Seu motorista chegou ao embarque.
        </Texto>
      ) : null}

      {corrida.motorista && corrida.status !== 'requested' ? (
        <View style={[styles.cartao, { backgroundColor: p.surface }]}>
          <Texto variante="titleS">{corrida.motorista.nome}</Texto>
          <Texto variante="bodyM" cor="textMuted">
            {[corrida.motorista.modelo, corrida.motorista.cor].filter(Boolean).join(' · ')}
          </Texto>
          {corrida.motorista.placa ? (
            <Texto variante="titleM" tabular accessibilityLabel={`Placa ${corrida.motorista.placa.split('').join(' ')}`}>
              {corrida.motorista.placa}
            </Texto>
          ) : null}
          <Texto variante="bodyS" cor="textMuted">
            Confira a placa antes de entrar no carro.
          </Texto>
          <Contato corrida={corrida} />
        </View>
      ) : null}

      <View style={styles.trecho}>
        <Texto variante="labelS" cor="textMuted">
          {corrida.status === 'in_progress' ? 'Destino' : 'Embarque'}
        </Texto>
        <Texto variante="bodyM" numberOfLines={2}>
          {limparEndereco(corrida.status === 'in_progress' ? corrida.destino : corrida.origem)}
        </Texto>
      </View>

      {corrida.preco_cents ? (
        <View style={styles.linhaValor}>
          <Texto variante="bodyM" cor="textMuted">
            Valor da corrida
          </Texto>
          <Texto variante="titleS" tabular>
            {formatarReais(corrida.preco_cents)}
          </Texto>
        </View>
      ) : null}
      {corrida.pagamento ? (
        <Texto variante="bodyS" cor="textMuted">
          {corrida.pagamento === 'pix'
            ? 'Pago com Pix pelo app. Não pague nada ao motorista.'
            : `Pague ${corrida.preco_cents ? formatarReais(corrida.preco_cents) : 'o valor'} em dinheiro ao motorista no fim da corrida.`}
        </Texto>
      ) : null}

      {corrida.status !== 'in_progress' ? (
        cancelando ? (
          <View style={styles.bloco}>
            <Opcoes tamanho="motorista" rotulo="Por que você quer cancelar?" opcoes={MOTIVOS.map((m) => ({ valor: m, rotulo: m }))} valor={motivo} aoEscolher={setMotivo} />
            <Texto variante="bodyS" cor="textMuted">
              {avisoTaxa}
            </Texto>
            {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
            <Botao variante="secundario" rotulo="Cancelar corrida" carregando={enviando} onPress={cancelar} />
            <Botao variante="secundario" rotulo="Voltar" disabled={enviando} onPress={() => setCancelando(false)} />
          </View>
        ) : (
          <Botao variante="secundario" rotulo="Cancelar corrida" onPress={() => setCancelando(true)} />
        )
      ) : null}
    </View>
  );
}

/**
 * Chat e celular do motorista, só entre o aceite e o fim da corrida (decisão de 23/11/2026).
 * O celular vem do servidor, que só responde com a corrida ativa.
 */
function Contato({ corrida }: { corrida: CorridaDoPassageiro }) {
  const ativa = corrida.status === 'accepted' || corrida.status === 'in_progress';
  const [celular, setCelular] = useState<string | null>(null);

  useEffect(() => {
    if (!ativa) {
      setCelular(null);
      return;
    }
    let vale = true;
    supabase.rpc('contato_do_motorista', { p_corrida: corrida.id }).then(({ data }) => {
      if (vale) setCelular((data as string | null) ?? null);
    });
    return () => {
      vale = false;
    };
  }, [ativa, corrida.id]);

  if (!ativa) return null;
  const links = celular ? linksDoCelular(celular) : null;
  return (
    <View style={styles.contato}>
      <Botao rotulo="Conversar com o motorista" onPress={() => router.push({ pathname: '/chat', params: { id: corrida.id } })} />
      {links ? (
        <View style={styles.linhaBotoes}>
          <View style={styles.metade}>
            <Botao rotulo="Ligar" onPress={() => void Linking.openURL(links.ligar)} />
          </View>
          <View style={styles.metade}>
            <Botao rotulo="WhatsApp" onPress={() => void Linking.openURL(links.whatsapp)} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Cancelada({ corrida }: { corrida: CorridaDoPassageiro }) {
  const semMotorista = corrida.motivo_cancelamento === SEM_MOTORISTA;
  return (
    <Tela rodape={<Botao rotulo={semMotorista ? 'Pedir de novo' : 'Voltar ao início'} onPress={() => router.replace('/inicio')} />}>
      <Texto variante="titleL" accessibilityRole="header">
        {semMotorista ? 'Nenhum motorista aceitou' : 'Corrida cancelada'}
      </Texto>
      {semMotorista ? (
        <Texto variante="bodyM" cor="textMuted">
          Seu pedido ficou 15 minutos com os motoristas perto de você e se encerrou.
          {corrida.pagamento === 'pix' ? null : ' Nada foi cobrado.'}
        </Texto>
      ) : corrida.motivo_cancelamento ? (
        <Texto variante="bodyM" cor="textMuted">
          Motivo: {corrida.motivo_cancelamento.replace(/^(passageiro|motorista|sistema): /, '')}
        </Texto>
      ) : null}
      {corrida.pagamento === 'pix' ? <SituacaoDoPix status={corrida.pagamento_status} /> : null}
    </Tela>
  );
}

/** O que aconteceu com o Pix de uma corrida cancelada, pelo estado que o VMob Pay informou. */
function SituacaoDoPix({ status }: { status: string | null }) {
  const texto: Record<string, string> = {
    expired: 'O Pix não foi pago no prazo. Nada foi cobrado.',
    cancelled: 'O Pix foi cancelado. Nada foi cobrado.',
    refunded: 'O valor do Pix foi devolvido para a sua conta.',
    partially_refunded: 'Cobramos a taxa de cancelamento e devolvemos o restante do Pix.',
    settled: 'Cobramos a taxa de cancelamento e devolvemos o restante do Pix.',
  };
  const mensagem = status ? texto[status] : null;
  if (mensagem) return <Aviso tipo="info" mensagem={mensagem} />;
  if (status === 'held') return <Aviso tipo="info" mensagem="Estamos processando a devolução do seu Pix." />;
  return null;
}

/** Corrida concluída e já avaliada, aberta pelo histórico. Dá para bloquear o motorista (PRD 8.2). */
function Resumo({ corrida }: { corrida: CorridaDoPassageiro }) {
  const sessao = useSessao(supabase);
  const p = usePaleta();
  const uid = sessao?.user.id;
  const motorista = corrida.motorista;
  const [bloqueado, setBloqueado] = useState<boolean | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!uid || !motorista) return;
    supabase
      .from('user_blocks')
      .select('blocked_id')
      .eq('blocker_id', uid)
      .eq('blocked_id', motorista.id)
      .maybeSingle()
      .then(({ data }) => setBloqueado(!!data));
  }, [uid, motorista]);

  async function bloquear() {
    if (!uid || !motorista) return;
    setEnviando(true);
    setErro(null);
    const { error } = await supabase.from('user_blocks').insert({ blocker_id: uid, blocked_id: motorista.id, ride_id: corrida.id });
    setEnviando(false);
    if (error) setErro(mensagemDeErro(error));
    else setBloqueado(true);
  }

  return (
    <Tela rodape={<Botao rotulo="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/corridas'))} />}>
      <Texto variante="titleL" accessibilityRole="header">
        Corrida concluída
      </Texto>
      <View style={[styles.cartao, { backgroundColor: p.surface }]}>
        <Texto variante="labelS" cor="textMuted">
          Embarque
        </Texto>
        <Texto variante="bodyM">{limparEndereco(corrida.origem)}</Texto>
        <Texto variante="labelS" cor="textMuted" style={{ marginTop: tokens.space.s2 }}>
          Destino
        </Texto>
        <Texto variante="bodyM">{corrida.destino}</Texto>
        {corrida.preco_cents ? (
          <View style={[styles.linhaValor, { marginTop: tokens.space.s2 }]}>
            <Texto variante="bodyM" cor="textMuted">
              Valor da corrida
            </Texto>
            <Texto variante="titleS" tabular>
              {formatarReais(corrida.preco_cents)}
            </Texto>
          </View>
        ) : null}
      </View>

      {motorista ? (
        <View style={[styles.cartao, { backgroundColor: p.surface }]}>
          <Texto variante="titleS">{motorista.nome}</Texto>
          <Texto variante="bodyM" cor="textMuted">
            {[motorista.modelo, motorista.cor, motorista.placa].filter(Boolean).join(' · ')}
          </Texto>
        </View>
      ) : null}

      {motorista && bloqueado === false ? (
        <View style={styles.bloco}>
          <Texto variante="bodyS" cor="textMuted">
            O motorista não recebe nenhum aviso. A VMob só não chama esse motorista de novo para você.
          </Texto>
          <Botao rotulo="Não quero mais corridas com esse motorista" carregando={enviando} onPress={bloquear} />
        </View>
      ) : null}
      {bloqueado ? (
        <Aviso tipo="info" mensagem="Você não recebe mais corridas com esse motorista." />
      ) : null}
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}

function Avaliacao({ corrida }: { corrida: CorridaDoPassageiro }) {
  const sessao = useSessao(supabase);
  const [nota, setNota] = useState<number | null>(null);
  const [etiquetas, setEtiquetas] = useState<string[]>([]);
  const [comentario, setComentario] = useState('');
  const [bloquear, setBloquear] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const lista = nota === null ? [] : nota >= 4 ? ETIQUETAS_BOAS : ETIQUETAS_RUINS;
  const precisaMotivo = nota !== null && nota <= 3;

  function alternar(etiqueta: string, marcada: boolean) {
    setEtiquetas((atual) => (marcada ? [...atual, etiqueta] : atual.filter((e) => e !== etiqueta)));
  }

  async function enviar() {
    if (!nota) {
      setErro('Escolha uma nota de 1 a 5.');
      return;
    }
    const validas = etiquetas.filter((e) => lista.includes(e));
    if (precisaMotivo && validas.length === 0) {
      setErro('Com nota de 1 a 3, marque pelo menos um motivo.');
      return;
    }
    const uid = sessao?.user.id;
    const motorista = corrida.motorista?.id;
    if (!uid || !motorista) return;
    setEnviando(true);
    setErro(null);
    const { error } = await supabase.from('ratings').insert({
      ride_id: corrida.id,
      author_id: uid,
      target_id: motorista,
      stars: nota,
      tags: validas,
      comment: comentario.trim() || null,
    });
    if (!error && bloquear) {
      await supabase.from('user_blocks').insert({ blocker_id: uid, blocked_id: motorista, ride_id: corrida.id });
    }
    setEnviando(false);
    if (error) setErro(mensagemDeErro(error));
    else router.replace('/inicio');
  }

  return (
    <Tela
      rodape={
        <>
          <Botao rotulo="Enviar avaliação" carregando={enviando} onPress={enviar} />
          <Botao
            variante="secundario"
            rotulo="Avaliar depois"
            disabled={enviando}
            onPress={() => {
              avaliacoesAdiadas.add(corrida.id);
              router.replace('/inicio');
            }}
          />
        </>
      }
    >
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Como foi a corrida?
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          {corrida.motorista ? `Com ${corrida.motorista.nome}` : 'Sua corrida terminou'}
          {corrida.preco_cents ? ` · ${formatarReais(corrida.preco_cents)}` : ''}
        </Texto>
      </View>

      <Estrelas
        rotulo="Sua nota"
        valor={nota}
        aoEscolher={(n) => {
          setNota(n);
          setEtiquetas([]);
        }}
      />

      {lista.length ? (
        <View style={{ gap: tokens.space.s1 }}>
          <Texto variante="labelM" cor="textMuted">
            {precisaMotivo ? 'O que aconteceu? (obrigatório)' : 'O que foi bom? (opcional)'}
          </Texto>
          {lista.map((e) => (
            <Marcar key={e} rotulo={e} marcado={etiquetas.includes(e)} aoMudar={(m) => alternar(e, m)} />
          ))}
        </View>
      ) : null}

      <Campo
        rotulo="Comentário (opcional)"
        placeholder="Conte algo mais, se quiser"
        multiline
        maxLength={500}
        value={comentario}
        onChangeText={setComentario}
      />

      {corrida.motorista ? (
        <Marcar
          rotulo="Não quero mais corridas com esse motorista"
          ajuda="O motorista não recebe nenhum aviso. A VMob só não chama esse motorista de novo para você."
          marcado={bloquear}
          aoMudar={setBloquear}
        />
      ) : null}

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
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
    paddingTop: tokens.space.s4,
    paddingBottom: tokens.space.s4,
    gap: tokens.space.s3,
  },
  bloco: {
    gap: tokens.space.s3,
  },
  cartao: {
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s1,
  },
  trecho: {
    gap: tokens.space.s1,
  },
  contato: {
    gap: tokens.space.s2,
    marginTop: tokens.space.s2,
  },
  linhaBotoes: {
    flexDirection: 'row',
    gap: tokens.space.s2,
  },
  metade: {
    flex: 1,
  },
  linhaValor: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
});
