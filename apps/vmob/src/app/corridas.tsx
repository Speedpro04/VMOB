import { formatarReais, limparEndereco, mensagemDeErro, useSessao } from '@vmob/supabase';
import { Aviso, Botao, Tela, Texto, tokens, usePaleta } from '@vmob/tema';
import { type Href, Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { supabase } from '../lib/supabase';

type Linha = {
  id: string;
  status: 'awaiting_payment' | 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
  quoted_price_cents: number | null;
  origin_label: string | null;
  dest_label: string | null;
  requested_at: string;
};

const SITUACAO: Record<Linha['status'], string> = {
  awaiting_payment: 'Aguardando pagamento',
  requested: 'Procurando motorista',
  accepted: 'Motorista a caminho',
  in_progress: 'Em corrida',
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

const DATA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** Histórico de corridas do passageiro: as 50 mais recentes. */
export default function MinhasCorridas() {
  const sessao = useSessao(supabase);
  const p = usePaleta();
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [vez, setVez] = useState(0);
  const uid = sessao?.user.id;

  useEffect(() => {
    if (!uid) return;
    let ativo = true;
    supabase
      .from('rides')
      .select('id, status, quoted_price_cents, origin_label, dest_label, requested_at')
      .eq('passenger_id', uid)
      .order('requested_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (!ativo) return;
        if (error) setErro(mensagemDeErro(error));
        else {
          setErro(null);
          setLinhas((data as Linha[]) ?? []);
        }
      });
    return () => {
      ativo = false;
    };
  }, [uid, vez]);

  if (sessao === null) return <Redirect href="/" />;

  return (
    <Tela rodape={<Botao rotulo="Voltar ao mapa" onPress={() => router.replace('/inicio')} />}>
      <Texto variante="titleL" accessibilityRole="header">
        Minhas corridas
      </Texto>

      {erro ? <Aviso tipo="erro" mensagem={erro} acao={{ rotulo: 'Tentar de novo', aoTocar: () => setVez((n) => n + 1) }} /> : null}

      {linhas === null && !erro ? (
        <Texto variante="bodyM" cor="textMuted">
          Carregando suas corridas...
        </Texto>
      ) : null}

      {linhas && linhas.length === 0 ? (
        <Texto variante="bodyM" cor="textMuted">
          Você ainda não fez nenhuma corrida. Quando fizer, ela aparece aqui.
        </Texto>
      ) : null}

      {linhas && linhas.length > 0 ? (
        <View style={[styles.lista, { backgroundColor: p.surface }]}>
          {linhas.map((c, i) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`Corrida de ${DATA.format(new Date(c.requested_at))} para ${c.dest_label ?? 'destino'}, ${SITUACAO[c.status]}`}
              onPress={() => router.push({ pathname: '/corrida', params: { id: c.id } } as unknown as Href)}
              style={({ pressed }) => [
                styles.linha,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
                pressed && { backgroundColor: p.surfaceRaised },
              ]}
            >
              <View style={styles.topo}>
                <Texto variante="labelM" cor="textMuted" tabular>
                  {DATA.format(new Date(c.requested_at))}
                </Texto>
                <Texto variante="labelM" cor={c.status === 'completed' ? 'success' : 'textMuted'}>
                  {SITUACAO[c.status]}
                </Texto>
              </View>
              <Texto variante="bodyM" numberOfLines={1}>
                {c.dest_label ?? 'Destino'}
              </Texto>
              <View style={styles.topo}>
                <Texto variante="bodyS" cor="textMuted" numberOfLines={1} style={styles.origem}>
                  De {limparEndereco(c.origin_label) ?? 'embarque'}
                </Texto>
                {c.quoted_price_cents ? (
                  <Texto variante="bodyM" tabular>
                    {formatarReais(c.quoted_price_cents)}
                  </Texto>
                ) : null}
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Tela>
  );
}

const styles = StyleSheet.create({
  lista: {
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  linha: {
    padding: tokens.space.s4,
    gap: tokens.space.s1,
  },
  topo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: tokens.space.s3,
  },
  origem: {
    flex: 1,
  },
});
