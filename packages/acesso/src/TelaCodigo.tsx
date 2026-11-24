import type { SupabaseClient } from '@supabase/supabase-js';
import { enderecoDeRetorno, mensagemDeErro } from '@vmob/supabase';
import { Aviso, Botao, Campo, Tela, Texto, tokens } from '@vmob/tema';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

/** O Supabase manda de 6 a 10 números, conforme a configuração do projeto (padrão: 6). */
const MINIMO_DIGITOS = 6;
const MAXIMO_DIGITOS = 10;

type TelaCodigoProps = {
  cliente: SupabaseClient;
  /** E-mail para onde o código foi enviado. */
  email: string;
  tamanho?: 'padrao' | 'motorista';
  aoEntrar: () => void;
  aoTrocarEmail: () => void;
};

export function TelaCodigo({ cliente, email, tamanho = 'padrao', aoEntrar, aoTrocarEmail }: TelaCodigoProps) {
  const [codigo, setCodigo] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const completo = codigo.length >= MINIMO_DIGITOS;

  // Quem entra pelo link do e-mail (em outra aba ou nesta) segue direto.
  useEffect(() => {
    const { data } = cliente.auth.onAuthStateChange((evento, sessao) => {
      if (evento === 'SIGNED_IN' && sessao) aoEntrar();
    });
    return () => data.subscription.unsubscribe();
  }, [cliente, aoEntrar]);

  async function confirmar() {
    if (!completo || confirmando) return;
    setConfirmando(true);
    setErro(null);
    // Confirmação do cadastro: o código vem do modelo "Confirm signup" ({{ .Token }}).
    const { error } = await cliente.auth.verifyOtp({ email, token: codigo, type: 'signup' });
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
    const { error } = await cliente.auth.resend({ type: 'signup', email, options: { emailRedirectTo: enderecoDeRetorno() } });
    setReenviando(false);
    if (error) setErro(mensagemDeErro(error));
    else setAviso('Enviamos um código novo. Confira também a caixa de spam.');
  }

  return (
    <Tela
      rodape={
        <>
          <Botao rotulo="Confirmar código" tamanho={tamanho} carregando={confirmando} disabled={!completo} onPress={confirmar} />
          <Botao variante="secundario" rotulo="Mandar o código de novo" tamanho={tamanho} carregando={reenviando} onPress={reenviar} />
        </>
      }
    >
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Confirme seu e-mail
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Enviamos um código de 6 números para {email}, de nao-responda@vmob.online. Digite abaixo para confirmar seu
          e-mail e entrar. Se não chegar em alguns minutos, confira a caixa de spam.
        </Texto>
        <Texto
          variante="labelM"
          cor="action"
          accessibilityRole="link"
          onPress={aoTrocarEmail}
          style={{ paddingVertical: tokens.space.s3 }}
        >
          Trocar e-mail
        </Texto>
      </View>

      <Campo
        rotulo="Código do e-mail"
        placeholder="000000"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus
        maxLength={MAXIMO_DIGITOS}
        tamanho={tamanho}
        value={codigo}
        onChangeText={(t) => setCodigo(t.replace(/\D/g, '').slice(0, MAXIMO_DIGITOS))}
        onSubmitEditing={confirmar}
        style={{ letterSpacing: 8, fontVariant: ['tabular-nums'] }}
      />

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {aviso ? <Aviso tipo="info" mensagem={aviso} /> : null}
    </Tela>
  );
}
