import { mensagemDeErro, useSessao } from '@vmob/supabase';
import { Aviso, Botao, Tela, Texto, tokens, usePaleta } from '@vmob/tema';
import { type Href, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { supabase } from '../lib/supabase';

type Pedido = { id: number; kind: 'copia' | 'exclusao'; status: string; created_at: string };

const TIPO: Record<Pedido['kind'], string> = { copia: 'Cópia dos dados', exclusao: 'Exclusão da conta' };
const SITUACAO: Record<string, string> = {
  aberto: 'recebido',
  em_andamento: 'em andamento',
  concluido: 'concluído',
  recusado: 'não atendido',
};

const GUARDADOS = [
  ['Nome, celular e e-mail', 'para você entrar no app e para o motorista e o suporte falarem com você.'],
  ['Data de nascimento e cidade', 'para a segurança das corridas e para ajudar você em caso de incidente.'],
  ['Embarque e destino de cada corrida', 'para levar você e calcular o valor.'],
  ['Corridas, avaliações e bloqueios', 'para a segurança e a qualidade do serviço.'],
];

/** Privacidade e direitos do titular (LGPD, art. 18). O texto oficial da política vem do jurídico. */
export default function Privacidade() {
  const sessao = useSessao(supabase);
  const p = usePaleta();
  const uid = sessao?.user.id;
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [enviando, setEnviando] = useState<Pedido['kind'] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!uid) return;
    const { data } = await supabase
      .from('privacy_requests')
      .select('id, kind, status, created_at')
      .order('created_at', { ascending: false });
    setPedidos((data as Pedido[]) ?? []);
  }, [uid]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const aberto = (tipo: Pedido['kind']) => pedidos.some((x) => x.kind === tipo && (x.status === 'aberto' || x.status === 'em_andamento'));

  async function pedir(tipo: Pedido['kind']) {
    if (!uid) return;
    setEnviando(tipo);
    setErro(null);
    setAviso(null);
    const { error } = await supabase.from('privacy_requests').insert({ user_id: uid, kind: tipo });
    setEnviando(null);
    setConfirmarExclusao(false);
    if (error) {
      setErro(mensagemDeErro(error));
      return;
    }
    setAviso(
      tipo === 'copia'
        ? 'Pedido de cópia recebido. A resposta chega no seu e-mail em até 15 dias, como manda a LGPD.'
        : 'Pedido de exclusão recebido. A equipe responde pelo seu e-mail.',
    );
    void carregar();
  }

  return (
    <Tela>
      <Texto variante="titleL" accessibilityRole="header">
        Privacidade e seus dados
      </Texto>

      <View style={styles.bloco}>
        <Texto variante="titleS">O que a VMob guarda</Texto>
        <View style={[styles.cartao, { backgroundColor: p.surface }]}>
          {GUARDADOS.map(([oque, porque], i) => (
            <View key={oque} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border }]}>
              <Texto variante="bodyM">{oque}</Texto>
              <Texto variante="bodyS" cor="textMuted">
                {porque}
              </Texto>
            </View>
          ))}
        </View>
        <Texto variante="bodyS" cor="textMuted">
          Nos registros internos do sistema, seus dados pessoais e endereços ficam escondidos.
        </Texto>
      </View>

      <View style={styles.bloco}>
        <Texto variante="titleS">Seus direitos</Texto>
        <Texto variante="bodyM" cor="textMuted">
          Pela Lei Geral de Proteção de Dados (LGPD), você pode corrigir seus dados, pedir uma cópia deles e pedir a
          exclusão da conta. Alguns registros, como corridas e pagamentos, podem ser guardados pelo tempo que a lei exige.
        </Texto>
      </View>

      {sessao ? (
        <View style={styles.bloco}>
          <Botao rotulo="Corrigir meus dados" onPress={() => router.push({ pathname: '/cadastro', params: { editar: '1' } } as unknown as Href)} />
          <Botao
            rotulo={aberto('copia') ? 'Cópia dos dados já pedida' : 'Pedir cópia dos meus dados'}
            disabled={aberto('copia')}
            carregando={enviando === 'copia'}
            onPress={() => pedir('copia')}
          />
          {confirmarExclusao ? (
            <View style={[styles.cartao, styles.item, { backgroundColor: p.surface }]}>
              <Texto variante="bodyM">
                Excluir a conta apaga seu acesso ao app. Corridas em andamento precisam terminar antes. Quer pedir a exclusão?
              </Texto>
              <Botao rotulo="Confirmar pedido de exclusão" carregando={enviando === 'exclusao'} onPress={() => pedir('exclusao')} />
              <Botao rotulo="Não, manter minha conta" disabled={enviando === 'exclusao'} onPress={() => setConfirmarExclusao(false)} />
            </View>
          ) : (
            <Botao
              rotulo={aberto('exclusao') ? 'Exclusão já pedida' : 'Pedir exclusão da conta'}
              disabled={aberto('exclusao')}
              onPress={() => setConfirmarExclusao(true)}
            />
          )}
        </View>
      ) : (
        <Texto variante="bodyM" cor="textMuted">
          Entre na sua conta para corrigir seus dados ou fazer um pedido.
        </Texto>
      )}

      {aviso ? <Aviso tipo="info" mensagem={aviso} /> : null}
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}

      {pedidos.length ? (
        <View style={styles.bloco}>
          <Texto variante="titleS">Seus pedidos</Texto>
          {pedidos.map((x) => (
            <Texto key={x.id} variante="bodyS" cor="textMuted">
              {TIPO[x.kind]}: {SITUACAO[x.status] ?? x.status}
            </Texto>
          ))}
        </View>
      ) : null}
    </Tela>
  );
}

const styles = StyleSheet.create({
  bloco: {
    gap: tokens.space.s3,
  },
  cartao: {
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  item: {
    padding: tokens.space.s4,
    gap: tokens.space.s1,
  },
});
