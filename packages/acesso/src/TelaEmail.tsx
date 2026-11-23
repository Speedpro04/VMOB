import type { SupabaseClient } from '@supabase/supabase-js';
import { emailValido, enderecoDeRetorno, mensagemDeErro, normalizarEmail } from '@vmob/supabase';
import { Aviso, Botao, Campo, Tela, Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

type TelaEmailProps = {
  cliente: SupabaseClient;
  titulo: string;
  tamanho?: 'padrao' | 'motorista';
  /** Chamado depois que o código foi enviado, com o e-mail já normalizado. */
  aoEnviarCodigo: (email: string) => void;
};

/** Entrada por e-mail: a pessoa recebe um código e digita na tela seguinte. Cria a conta no primeiro acesso. */
export function TelaEmail({ cliente, titulo, tamanho = 'padrao', aoEnviarCodigo }: TelaEmailProps) {
  const [email, setEmail] = useState('');
  const [tocado, setTocado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  const valido = emailValido(email);
  const erroCampo = tocado && email.length > 0 && !valido ? 'Digite um e-mail completo, como nome@exemplo.com.' : null;

  async function enviar() {
    setTocado(true);
    if (!valido || enviando) return;
    setEnviando(true);
    setErroEnvio(null);
    const destino = normalizarEmail(email);
    const { error } = await cliente.auth.signInWithOtp({
      email: destino,
      options: { shouldCreateUser: true, emailRedirectTo: enderecoDeRetorno() },
    });
    setEnviando(false);
    if (error) {
      setErroEnvio(mensagemDeErro(error));
      return;
    }
    aoEnviarCodigo(destino);
  }

  return (
    <Tela
      rodape={
        <Botao rotulo="Receber código por e-mail" tamanho={tamanho} carregando={enviando} disabled={!valido} onPress={enviar} />
      }
    >
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          {titulo}
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Vamos mandar um código para o seu e-mail. Não precisa criar senha.
        </Texto>
      </View>

      <Campo
        rotulo="E-mail"
        placeholder="nome@exemplo.com"
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        tamanho={tamanho}
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          setErroEnvio(null);
        }}
        onBlur={() => setTocado(true)}
        onSubmitEditing={enviar}
        returnKeyType="send"
        erro={erroCampo}
      />

      {erroEnvio ? <Aviso tipo="erro" mensagem={erroEnvio} /> : null}
    </Tela>
  );
}
