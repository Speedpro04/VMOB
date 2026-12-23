import { emailValido, mensagemDeErro, normalizarEmail, useSessao } from '@vmob/supabase';
import { Campo, Texto, tokens } from '@vmob/tema';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Assinatura, LogoPainel } from '../components/Painel';
import { Aviso, Botao, VISUAL } from '../components/ui';
import { supabase } from '../lib/supabase';

/**
 * Login do painel: só entrar, com a mesma conta de e-mail e senha da VMob. Não cria conta.
 * Quem entra e não é da equipe sai na hora, com o motivo na tela.
 */
export default function Entrar() {
  const sessao = useSessao(supabase);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [tentou, setTentou] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const erros = {
    email: !emailValido(email) ? 'Digite o e-mail completo.' : null,
    senha: senha.length === 0 ? 'Digite a senha.' : null,
  };

  async function entrar() {
    setTentou(true);
    if (erros.email || erros.senha || entrando) return;
    setEntrando(true);
    setErro(null);
    const { error } = await supabase.auth.signInWithPassword({ email: normalizarEmail(email), password: senha });
    if (error) {
      setEntrando(false);
      // Painel interno: o código do Supabase vai junto, para a equipe saber a causa exata.
      const codigo = error.code ?? error.message;
      const motivo =
        error.code === 'invalid_credentials'
          ? 'E-mail ou senha não conferem.'
          : error.code === 'email_not_confirmed'
            ? 'O e-mail dessa conta ainda não foi confirmado no Supabase.'
            : `${error.message}`.toLowerCase().includes('api key')
              ? 'A chave do Supabase no .env.local do painel está errada.'
              : mensagemDeErro(error);
      return setErro(`${motivo} (${codigo})`);
    }
    const { data: equipe } = await supabase.rpc('sou_da_equipe');
    if (!equipe) {
      await supabase.auth.signOut();
      setEntrando(false);
      return setErro('Essa conta não tem acesso ao painel. Só a equipe da VMob entra aqui.');
    }
    router.replace('/pulso');
  }

  if (sessao && !entrando) return <Redirect href="/pulso" />;

  return (
    <ScrollView style={styles.tela} contentContainerStyle={styles.centro}>
      <View style={styles.cartao}>
        <LogoPainel tamanho={140} />
        <View style={{ gap: tokens.space.s1 }}>
          <Texto variante="titleL" accessibilityRole="header">Painel operacional</Texto>
          <Texto variante="bodyS" cor="textMuted">Uso interno da equipe VMob.</Texto>
        </View>
        {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
        <Campo tamanho="compacto"
          rotulo="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          erro={tentou ? erros.email : null}
        />
        <Campo tamanho="compacto"
          rotulo="Senha"
          value={senha}
          onChangeText={setSenha}
          secureTextEntry
          autoComplete="current-password"
          onSubmitEditing={() => void entrar()}
          erro={tentou ? erros.senha : null}
        />
        <Botao rotulo="Entrar" onPress={() => void entrar()} carregando={entrando} />
      </View>
      <Assinatura />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: VISUAL.fundo,
  },
  centro: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: tokens.space.s6,
  },
  cartao: {
    width: '100%',
    maxWidth: 420,
    // 70px mais abaixo (fundador, 29/11/2026).
    marginTop: 70,
    backgroundColor: VISUAL.bloco,
    borderWidth: 1,
    borderColor: VISUAL.borda,
    borderTopWidth: 4,
    borderTopColor: VISUAL.destaque,
    borderRadius: VISUAL.raio,
    padding: tokens.space.s6,
    gap: tokens.space.s4,
  },
});
