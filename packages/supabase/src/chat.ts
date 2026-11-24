import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';

import { mensagemDeErro } from './erros';

/** Mensagem do chat da corrida (tabela public.ride_messages). */
export type MensagemDaCorrida = {
  id: string;
  ride_id: string;
  sender_id: string;
  body: string;
  quick_reply: string | null;
  created_at: string;
};

/** Mensagens rápidas do motorista (decisão de 23/11/2026). O texto gravado é o do servidor. */
export const MENSAGENS_RAPIDAS_DO_MOTORISTA = [
  { codigo: 'chegando', texto: 'Estou chegando' },
  { codigo: 'na_porta', texto: 'Estou na porta' },
  { codigo: 'pode_descer', texto: 'Pode descer?' },
  { codigo: 'a_caminho_destino', texto: 'Estou a caminho do destino' },
] as const;

export const LIMITE_DA_MENSAGEM = 500;

/** Releitura do histórico, caso o canal caia (a mensagem nunca se perde: fica na tabela). */
const RELEITURA_MS = 20000;

function juntar(atual: MensagemDaCorrida[], novas: MensagemDaCorrida[]): MensagemDaCorrida[] {
  const porId = new Map(atual.map((m) => [m.id, m]));
  for (const m of novas) porId.set(m.id, m);
  return [...porId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

/**
 * Chat da corrida. Lê o histórico da tabela e, só com a corrida ativa, entra no canal privado
 * `ride:<id>`. Sai do canal quando a corrida deixa de estar ativa ou a tela fecha.
 * O app só grava na tabela; quem espalha no canal é o banco.
 */
export function useChatDaCorrida(cliente: SupabaseClient, corridaId: string | undefined, ativa: boolean) {
  const [mensagens, setMensagens] = useState<MensagemDaCorrida[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const canal = useRef<RealtimeChannel | null>(null);

  const ler = useCallback(async () => {
    if (!corridaId) return;
    const { data, error } = await cliente
      .from('ride_messages')
      .select('id, ride_id, sender_id, body, quick_reply, created_at')
      .eq('ride_id', corridaId)
      .order('created_at', { ascending: true })
      .limit(300);
    setCarregou(true);
    if (error) setErro(mensagemDeErro(error));
    else {
      setErro(null);
      setMensagens((atual) => juntar(atual, (data ?? []) as MensagemDaCorrida[]));
    }
  }, [cliente, corridaId]);

  useEffect(() => {
    setMensagens([]);
    setCarregou(false);
    void ler();
  }, [ler]);

  useEffect(() => {
    if (!corridaId || !ativa) return;
    let fechado = false;
    void (async () => {
      // O canal é privado: o Realtime confere a RLS com o token da sessão.
      await cliente.realtime.setAuth();
      if (fechado) return;
      canal.current = cliente
        .channel(`ride:${corridaId}`, { config: { private: true } })
        .on('broadcast', { event: 'mensagem' }, ({ payload }) => {
          setMensagens((atual) => juntar(atual, [payload as MensagemDaCorrida]));
        })
        .subscribe((estado) => {
          // Ao entrar (ou voltar) no canal, completa o que chegou enquanto estava fora.
          if (estado === 'SUBSCRIBED') void ler();
        });
    })();
    const relogio = setInterval(() => void ler(), RELEITURA_MS);
    return () => {
      fechado = true;
      clearInterval(relogio);
      if (canal.current) {
        void cliente.removeChannel(canal.current);
        canal.current = null;
      }
    };
  }, [cliente, corridaId, ativa, ler]);

  const gravar = useCallback(
    async (linha: { body: string; quick_reply?: string }) => {
      if (!corridaId) return false;
      setEnviando(true);
      setErro(null);
      const { data, error } = await cliente
        .from('ride_messages')
        .insert({ ride_id: corridaId, ...linha })
        .select('id, ride_id, sender_id, body, quick_reply, created_at')
        .single();
      setEnviando(false);
      if (error) {
        setErro(mensagemDeErro(error));
        return false;
      }
      setMensagens((atual) => juntar(atual, [data as MensagemDaCorrida]));
      return true;
    },
    [cliente, corridaId],
  );

  const enviar = useCallback(
    (texto: string) => {
      const body = texto.trim().slice(0, LIMITE_DA_MENSAGEM);
      return body ? gravar({ body }) : Promise.resolve(false);
    },
    [gravar],
  );

  const enviarRapida = useCallback(
    (codigo: string) => {
      const item = MENSAGENS_RAPIDAS_DO_MOTORISTA.find((m) => m.codigo === codigo);
      return item ? gravar({ body: item.texto, quick_reply: item.codigo }) : Promise.resolve(false);
    },
    [gravar],
  );

  return { mensagens, carregou, erro, enviando, enviar, enviarRapida };
}

/** Link de ligação e de WhatsApp para o celular E.164 (+5512991234567). */
export function linksDoCelular(e164: string) {
  const digitos = e164.replace(/\D/g, '');
  return { ligar: `tel:${e164}`, whatsapp: `https://wa.me/${digitos}` };
}
