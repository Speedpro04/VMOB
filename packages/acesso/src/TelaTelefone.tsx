import type { SupabaseClient } from '@supabase/supabase-js';
import { celularValido, formatarTelefone, mensagemDeErro, telefoneE164 } from '@vmob/supabase';
import { Aviso, Botao, Campo, Tela, Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

type TelaTelefoneProps = {
  cliente: SupabaseClient;
  titulo: string;
  tamanho?: 'padrao' | 'motorista';
  /** Chamado depois que o código foi enviado, com o telefone em E.164. */
  aoEnviarCodigo: (telefone: string) => void;
};

export function TelaTelefone({ cliente, titulo, tamanho = 'padrao', aoEnviarCodigo }: TelaTelefoneProps) {
  const [telefone, setTelefone] = useState('');
  const [tocado, setTocado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  const valido = celularValido(telefone);
  const erroCampo = tocado && telefone.length > 0 && !valido ? 'Digite o DDD e os 9 dígitos do celular.' : null;

  async function enviar() {
    setTocado(true);
    if (!valido) return;
    setEnviando(true);
    setErroEnvio(null);
    const e164 = telefoneE164(telefone);
    const { error } = await cliente.auth.signInWithOtp({ phone: e164 });
    setEnviando(false);
    if (error) {
      setErroEnvio(mensagemDeErro(error));
      return;
    }
    aoEnviarCodigo(e164);
  }

  return (
    <Tela
      rodape={
        <Botao
          rotulo="Receber código por SMS"
          tamanho={tamanho}
          carregando={enviando}
          disabled={!valido}
          onPress={enviar}
        />
      }
    >
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          {titulo}
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Vamos mandar um código de 6 números por SMS para confirmar que o celular é seu.
        </Texto>
      </View>

      <Campo
        rotulo="Celular com DDD"
        placeholder="(12) 99123-4567"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        autoFocus
        tamanho={tamanho}
        value={formatarTelefone(telefone)}
        onChangeText={setTelefone}
        onBlur={() => setTocado(true)}
        onSubmitEditing={enviar}
        returnKeyType="send"
        erro={erroCampo}
      />

      {erroEnvio ? <Aviso tipo="erro" mensagem={erroEnvio} /> : null}
    </Tela>
  );
}
