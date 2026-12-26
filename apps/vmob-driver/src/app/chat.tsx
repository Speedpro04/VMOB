import {
  formatarHora,
  LIMITE_DA_MENSAGEM,
  MENSAGENS_RAPIDAS_DO_MOTORISTA,
  useChatDaCorrida,
} from '@vmob/supabase';
import { Aviso, Botao, Campo, Conversa, Tela, TelaCarregando, Texto, tokens } from '@vmob/tema';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFicha } from '../lib/ficha';
import { useCorridaDoMotorista } from '../lib/operacao';
import { supabase } from '../lib/supabase';

/**
 * Chat do motorista com o passageiro, só durante a corrida. As mensagens rápidas vêm primeiro:
 * com um toque, sem digitar ao volante.
 */
export default function ChatDoMotorista() {
  const { usuarioId, carregando } = useFicha();
  const { dado: corrida, carregou } = useCorridaDoMotorista();
  const ativa = !!corrida;
  const chat = useChatDaCorrida(supabase, corrida?.id, ativa);
  const [texto, setTexto] = useState('');
  const [mandou, setMandou] = useState<string | null>(null);

  if (carregando) return <TelaCarregando />;
  if (!usuarioId) return <Redirect href="/" />;
  // Corrida terminada ou cancelada: o chat fecha e o motorista volta ao início.
  if (carregou && !corrida) return <Redirect href="/inicio" />;

  const passageiro = corrida?.passageiro ?? 'Passageiro';
  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/corrida'));

  async function rapida(codigo: string, rotulo: string) {
    if (await chat.enviarRapida(codigo)) setMandou(rotulo);
  }

  async function enviar() {
    if (await chat.enviar(texto)) setTexto('');
  }

  return (
    <Tela
      rodape={
        <>
          {texto.trim() ? (
            <Botao tamanho="motorista" rotulo="Enviar" carregando={chat.enviando} onPress={enviar} />
          ) : null}
          <Botao tamanho="motorista" rotulo="Voltar à corrida" onPress={voltar} />
        </>
      }
    >
      <Texto variante="titleL" accessibilityRole="header">
        Conversa com {passageiro}
      </Texto>

      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="labelM" cor="textMuted">
          Mensagens rápidas
        </Texto>
        {MENSAGENS_RAPIDAS_DO_MOTORISTA.map((m) => (
          <Botao
            key={m.codigo}
            tamanho="motorista"
            rotulo={m.texto}
            disabled={chat.enviando}
            onPress={() => void rapida(m.codigo, m.texto)}
          />
        ))}
        {mandou ? (
          <Texto variante="bodyS" cor="textMuted" accessibilityLiveRegion="polite">
            Enviado: {mandou}
          </Texto>
        ) : null}
      </View>

      {chat.carregou ? (
        <Conversa
          outroLado={passageiro}
          mensagens={chat.mensagens.map((m) => ({
            id: m.id,
            texto: m.body,
            minha: m.sender_id === usuarioId,
            hora: formatarHora(m.created_at),
          }))}
        />
      ) : null}

      <Campo
        rotulo="Escrever (só com o carro parado)"
        tamanho="motorista"
        value={texto}
        onChangeText={setTexto}
        maxLength={LIMITE_DA_MENSAGEM}
        returnKeyType="send"
        onSubmitEditing={enviar}
      />

      {chat.erro ? <Aviso tipo="erro" mensagem={chat.erro} /> : null}
    </Tela>
  );
}
