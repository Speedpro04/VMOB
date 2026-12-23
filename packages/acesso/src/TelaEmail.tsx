import type { SupabaseClient } from '@supabase/supabase-js';
import { emailValido, enderecoDeRetorno, mensagemDeErro, normalizarEmail } from '@vmob/supabase';
import { Aviso, Botao, Campo, Tela, Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

/** Tamanho mínimo da senha (decisão do fundador, 23/11/2026). Igual ao configurado no Supabase. */
export const SENHA_MINIMA = 8;

type Modo = 'entrar' | 'criar' | 'esqueci';

type TelaEmailProps = {
  cliente: SupabaseClient;
  /** Título da tela de entrar; muda para "Criar conta" e "Esqueci minha senha" nos outros modos. */
  titulo: string;
  tamanho?: 'padrao' | 'motorista';
  /** Chamado quando a pessoa entra (ou cria a conta e já entra). */
  aoEntrar: () => void;
  /** Conta criada (ou ainda sem confirmação): leva à tela do código de 6 dígitos enviado por e-mail. */
  aoEnviarCodigo?: (email: string) => void;
};

/**
 * Acesso por e-mail e senha (decisão do fundador, 23/11/2026). Desde 24/11/2026 o e-mail sai
 * pelo SMTP próprio (Resend, vmob.online): criar conta manda um código de 6 dígitos para
 * confirmar o e-mail, e "Esqueci minha senha" manda um link.
 */
export function TelaEmail({ cliente, titulo, tamanho = 'padrao', aoEntrar, aoEnviarCodigo }: TelaEmailProps) {
  const [modo, setModo] = useState<Modo>('entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const erros = {
    email: !emailValido(email) ? 'Digite um e-mail completo, como nome@exemplo.com.' : null,
    senha: modo !== 'esqueci' && senha.length < SENHA_MINIMA ? `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` : null,
    confirmacao: modo === 'criar' && confirmacao !== senha ? 'As duas senhas não são iguais.' : null,
  };
  const valido = !erros.email && !erros.senha && !erros.confirmacao;

  function trocar(novo: Modo) {
    setModo(novo);
    setTentou(false);
    setErro(null);
    setAviso(null);
  }

  async function enviar() {
    setTentou(true);
    if (!valido || enviando) return;
    setEnviando(true);
    setErro(null);
    setAviso(null);
    const destino = normalizarEmail(email);

    if (modo === 'entrar') {
      const { error } = await cliente.auth.signInWithPassword({ email: destino, password: senha });
      if (error && /not confirmed/i.test(error.message) && aoEnviarCodigo) {
        // Conta criada sem confirmar o e-mail: manda um código novo e leva à tela do código.
        await cliente.auth.resend({ type: 'signup', email: destino, options: { emailRedirectTo: enderecoDeRetorno() } });
        setEnviando(false);
        aoEnviarCodigo(destino);
        return;
      }
      setEnviando(false);
      if (error) setErro(/invalid/i.test(error.message) ? 'E-mail ou senha não conferem.' : mensagemDeErro(error));
      else aoEntrar();
      return;
    }

    if (modo === 'criar') {
      const { data, error } = await cliente.auth.signUp({
        email: destino,
        password: senha,
        options: { emailRedirectTo: enderecoDeRetorno() },
      });
      setEnviando(false);
      if (error) {
        setErro(/already|registered/i.test(error.message) ? 'Esse e-mail já tem conta. Toque em Entrar.' : mensagemDeErro(error));
        return;
      }
      if (data.session) aoEntrar();
      else if (aoEnviarCodigo) aoEnviarCodigo(destino);
      else setAviso('Conta criada. Enviamos um código para confirmar seu e-mail.');
      return;
    }

    const { error } = await cliente.auth.resetPasswordForEmail(destino, { redirectTo: enderecoDeRetorno() });
    setEnviando(false);
    if (error) setErro(mensagemDeErro(error));
    else setAviso('Se esse e-mail tiver conta, chega um link para criar uma senha nova. Confira também o spam.');
  }

  const rotulo = modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Mandar link para nova senha';

  return (
    <Tela rodape={<Botao rotulo={rotulo} tamanho={tamanho} carregando={enviando} onPress={enviar} />}>
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          {modo === 'entrar' ? titulo : modo === 'criar' ? 'Criar conta' : 'Esqueci minha senha'}
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          {modo === 'entrar'
            ? 'Entre com seu e-mail e sua senha.'
            : modo === 'criar'
              ? `Escolha uma senha com pelo menos ${SENHA_MINIMA} caracteres.`
              : 'Digite o e-mail da sua conta. Mandamos um link para você criar uma senha nova.'}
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
          setErro(null);
        }}
        returnKeyType="next"
        erro={tentou ? erros.email : null}
      />

      {modo !== 'esqueci' ? (
        <Campo
          rotulo="Senha"
          secureTextEntry
          textContentType={modo === 'criar' ? 'newPassword' : 'password'}
          autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          autoCorrect={false}
          tamanho={tamanho}
          value={senha}
          onChangeText={(t) => {
            setSenha(t);
            setErro(null);
          }}
          onSubmitEditing={modo === 'entrar' ? enviar : undefined}
          returnKeyType={modo === 'entrar' ? 'go' : 'next'}
          ajuda={modo === 'criar' ? `Pelo menos ${SENHA_MINIMA} caracteres.` : undefined}
          erro={tentou ? erros.senha : null}
        />
      ) : null}

      {modo === 'criar' ? (
        <Campo
          rotulo="Confirme a senha"
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect={false}
          tamanho={tamanho}
          value={confirmacao}
          onChangeText={(t) => {
            setConfirmacao(t);
            setErro(null);
          }}
          onSubmitEditing={enviar}
          returnKeyType="go"
          erro={tentou ? erros.confirmacao : null}
        />
      ) : null}

      {aviso ? <Aviso tipo="info" mensagem={aviso} /> : null}
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}

      <View style={{ gap: tokens.space.s1 }}>
        {modo !== 'entrar' ? <Link texto="Já tenho conta: entrar" aoTocar={() => trocar('entrar')} /> : null}
        {modo !== 'criar' ? <Link texto="Não tenho conta: criar agora" aoTocar={() => trocar('criar')} /> : null}
        {modo === 'entrar' ? <Link texto="Esqueci minha senha" aoTocar={() => trocar('esqueci')} /> : null}
      </View>
    </Tela>
  );
}

/** Link da tela de entrar. Com o mouse em cima ou o dedo tocando, acende em verde com texto azul (fundador, 22/12/2026). */
function Link({ texto, aoTocar }: { texto: string; aoTocar: () => void }) {
  const [mouse, setMouse] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      onHoverIn={() => setMouse(true)}
      onHoverOut={() => setMouse(false)}
      style={{ alignSelf: 'flex-start', minHeight: tokens.size.touchMin, justifyContent: 'center' }}
    >
      {({ pressed }) => {
        const aceso = mouse || pressed;
        return (
          <View
            style={{
              // O recuo negativo mantém o texto alinhado com os campos; o verde é que passa da margem.
              marginLeft: -tokens.space.s2,
              paddingHorizontal: tokens.space.s2,
              paddingVertical: tokens.space.s1,
              borderRadius: tokens.radius.item,
              backgroundColor: aceso ? tokens.color.action : 'transparent',
            }}
          >
            <Texto variante="labelM" cor={aceso ? 'onBrand' : 'action'} style={{ textDecorationLine: 'underline' }}>
              {texto}
            </Texto>
          </View>
        );
      }}
    </Pressable>
  );
}
