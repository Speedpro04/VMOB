import { formatarHora, LIMITE_DA_MENSAGEM, useChatDaCorrida, useSessao } from '@vmob/supabase';
import { Aviso, Botao, Campo, Conversa, Tela, Texto } from '@vmob/tema';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcompanhamento } from '../lib/acompanhamento';
import { supabase } from '../lib/supabase';

/** Chat do passageiro com o motorista. Aberto só entre o aceite e o fim da corrida. */
export default function ChatDoPassageiro() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const sessao = useSessao(supabase);
  const { corrida } = useAcompanhamento(id);
  const ativa = corrida?.status === 'accepted' || corrida?.status === 'in_progress';
  const chat = useChatDaCorrida(supabase, id, ativa);
  const [texto, setTexto] = useState('');

  if (sessao === null) return <Redirect href="/" />;
  if (!id) return <Redirect href="/inicio" />;

  const uid = sessao?.user.id;
  const motorista = corrida?.motorista?.nome ?? 'Motorista';
  const voltar = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/corrida', params: { id } }));

  async function enviar() {
    if (await chat.enviar(texto)) setTexto('');
  }

  return (
    <Tela
      rodape={
        ativa ? (
          <>
            <Botao rotulo="Enviar" carregando={chat.enviando} disabled={!texto.trim()} onPress={enviar} />
            <Botao variante="secundario" rotulo="Voltar à corrida" onPress={voltar} />
          </>
        ) : (
          <Botao rotulo="Voltar" onPress={voltar} />
        )
      }
    >
      <Texto variante="titleL" accessibilityRole="header">
        Conversa com {motorista}
      </Texto>

      {corrida && !ativa ? <Aviso tipo="info" mensagem="O chat fechou com o fim da corrida. O histórico fica guardado." /> : null}

      {chat.carregou ? (
        <Conversa
          outroLado={motorista}
          vazio="Nenhuma mensagem ainda. Mande um aviso curto, se precisar."
          mensagens={chat.mensagens.map((m) => ({
            id: m.id,
            texto: m.body,
            minha: m.sender_id === uid,
            hora: formatarHora(m.created_at),
          }))}
        />
      ) : (
        <Texto variante="bodyM" cor="textMuted">
          Carregando as mensagens...
        </Texto>
      )}

      {ativa ? (
        <View>
          <Campo
            rotulo="Sua mensagem"
            placeholder="Escreva um aviso curto"
            value={texto}
            onChangeText={setTexto}
            maxLength={LIMITE_DA_MENSAGEM}
            returnKeyType="send"
            onSubmitEditing={enviar}
          />
        </View>
      ) : null}

      {chat.erro ? <Aviso tipo="erro" mensagem={chat.erro} /> : null}
    </Tela>
  );
}
