import type { SupabaseClient } from '@supabase/supabase-js';
import { mensagemDeErro } from '@vmob/supabase';
import { Aviso, Botao, Campo, Tela, Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

import { SENHA_MINIMA } from './TelaEmail';

type TelaNovaSenhaProps = {
  cliente: SupabaseClient;
  tamanho?: 'padrao' | 'motorista';
  aoSalvar: () => void;
};

/** Aberta pelo link de "Esqueci minha senha": a pessoa já está logada e escolhe a senha nova. */
export function TelaNovaSenha({ cliente, tamanho = 'padrao', aoSalvar }: TelaNovaSenhaProps) {
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const erros = {
    senha: senha.length < SENHA_MINIMA ? `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` : null,
    confirmacao: confirmacao !== senha ? 'As duas senhas não são iguais.' : null,
  };

  async function salvar() {
    setTentou(true);
    if (erros.senha || erros.confirmacao) return;
    setSalvando(true);
    setErro(null);
    const { error } = await cliente.auth.updateUser({ password: senha });
    setSalvando(false);
    if (error) setErro(mensagemDeErro(error));
    else aoSalvar();
  }

  return (
    <Tela rodape={<Botao rotulo="Salvar senha nova" tamanho={tamanho} carregando={salvando} onPress={salvar} />}>
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Senha nova
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Escolha uma senha com pelo menos {SENHA_MINIMA} caracteres.
        </Texto>
      </View>
      <Campo
        rotulo="Senha nova"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
        autoCapitalize="none"
        autoFocus
        tamanho={tamanho}
        value={senha}
        onChangeText={setSenha}
        erro={tentou ? erros.senha : null}
      />
      <Campo
        rotulo="Confirme a senha nova"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
        autoCapitalize="none"
        tamanho={tamanho}
        value={confirmacao}
        onChangeText={setConfirmacao}
        onSubmitEditing={salvar}
        erro={tentou ? erros.confirmacao : null}
      />
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}
