import type { SupabaseClient } from '@supabase/supabase-js';
import { formatarTelefone, mensagemDeErro } from '@vmob/supabase';
import { Aviso, Botao, Campo, Tela, Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

type TelaCodigoProps = {
  cliente: SupabaseClient;
  /** Telefone em E.164, como veio da tela anterior. */
  telefone: string;
  tamanho?: 'padrao' | 'motorista';
  aoEntrar: () => void;
  aoTrocarNumero: () => void;
};

export function TelaCodigo({ cliente, telefone, tamanho = 'padrao', aoEntrar, aoTrocarNumero }: TelaCodigoProps) {
  const [codigo, setCodigo] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const completo = codigo.length === 6;

  async function confirmar() {
    if (!completo) return;
    setConfirmando(true);
    setErro(null);
    const { error } = await cliente.auth.verifyOtp({ phone: telefone, token: codigo, type: 'sms' });
    setConfirmando(false);
    if (error) {
      setErro(mensagemDeErro(error));
      return;
    }
    aoEntrar();
  }

  async function reenviar() {
    setReenviando(true);
    setErro(null);
    setAviso(null);
    const { error } = await cliente.auth.signInWithOtp({ phone: telefone });
    setReenviando(false);
    if (error) setErro(mensagemDeErro(error));
    else setAviso('Enviamos um código novo.');
  }

  return (
    <Tela
      rodape={
        <>
          <Botao
            rotulo="Confirmar código"
            tamanho={tamanho}
            carregando={confirmando}
            disabled={!completo}
            onPress={confirmar}
          />
          <Botao
            variante="secundario"
            rotulo="Pedir código novo"
            tamanho={tamanho}
            carregando={reenviando}
            onPress={reenviar}
          />
        </>
      }
    >
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Digite o código
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Enviamos por SMS para {formatarTelefone(telefone)}.
        </Texto>
        <Texto variante="labelM" cor="action" accessibilityRole="link" onPress={aoTrocarNumero} style={{ paddingVertical: tokens.space.s3 }}>
          Trocar número
        </Texto>
      </View>

      <Campo
        rotulo="Código de 6 números"
        placeholder="000000"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus
        maxLength={6}
        tamanho={tamanho}
        value={codigo}
        onChangeText={(t) => setCodigo(t.replace(/\D/g, '').slice(0, 6))}
        onSubmitEditing={confirmar}
        style={{ letterSpacing: 8, fontVariant: ['tabular-nums'] }}
      />

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {aviso ? <Aviso tipo="info" mensagem={aviso} /> : null}
    </Tela>
  );
}
