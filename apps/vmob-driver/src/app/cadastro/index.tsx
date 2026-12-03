import { Aviso, Botao, Tela, Texto, tokens } from '@vmob/tema';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Requisitos } from '../../components/Requisitos';
import { type Secao, secaoCompleta, useFicha } from '../../lib/ficha';
import { supabase } from '../../lib/supabase';

const SECOES: { secao: Secao; titulo: string; detalhe: string; rota: Href }[] = [
  { secao: 'dados', titulo: 'Seus dados', detalhe: 'Nome, CPF, celular e cidade', rota: '/cadastro/dados' },
  { secao: 'cnh', titulo: 'CNH', detalhe: 'Categoria B ou superior, com atividade remunerada', rota: '/cadastro/cnh' },
  { secao: 'veiculo', titulo: 'Veículo', detalhe: 'Até 15 anos de uso, ar-condicionado e 4 portas', rota: '/cadastro/veiculo' },
  { secao: 'antecedentes', titulo: 'Antecedentes', detalhe: 'Certidão negativa de antecedentes criminais', rota: '/cadastro/antecedentes' },
];

/** Resumo do cadastro: quatro partes, cada uma numa tela. Dá para parar e continuar depois. */
export default function Cadastro() {
  const { ficha, email, enviar } = useFicha();
  const [enviando, setEnviando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const tudoPronto = SECOES.every((s) => secaoCompleta(ficha, s.secao));
  const proxima = SECOES.find((s) => !secaoCompleta(ficha, s.secao));
  const comecou = SECOES.some((s) => secaoCompleta(ficha, s.secao)) || !!ficha;

  async function enviarParaAnalise() {
    setEnviando(true);
    setErro(null);
    const falha = await enviar();
    setEnviando(false);
    if (falha) setErro(falha);
    else router.replace('/inicio');
  }

  /** Sai desta conta e abre a tela de entrar, para quem entrou com a conta errada (ex.: a de passageiro). */
  async function trocarDeConta() {
    setSaindo(true);
    await supabase.auth.signOut();
    setSaindo(false);
    router.replace('/entrar');
  }

  return (
    <Tela
      rodape={
        tudoPronto || !proxima ? (
          <Botao rotulo="Enviar para análise" tamanho="motorista" carregando={enviando} onPress={enviarParaAnalise} />
        ) : (
          <Botao
            rotulo={comecou ? 'Continuar cadastro' : 'Começar cadastro'}
            tamanho="motorista"
            onPress={() => router.push(proxima.rota)}
          />
        )
      }
    >
      <View style={{ gap: tokens.space.s2, marginTop: tokens.space.s4 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Seu cadastro de motorista
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          São quatro partes, uma de cada vez. Você pode parar e continuar depois: o que já foi salvo fica guardado.
        </Texto>
      </View>

      {email ? (
        <View style={styles.conta}>
          <Texto variante="bodyM">
            Você entrou como <Texto variante="titleS">{email}</Texto>
          </Texto>
          <Texto variante="bodyS" cor="textMuted">
            Já é motorista da VMob ou entrou com a conta de passageiro? Troque de conta e entre com a sua conta de
            motorista.
          </Texto>
          <Botao rotulo="Trocar de conta" tamanho="motorista" carregando={saindo} onPress={trocarDeConta} />
        </View>
      ) : null}

      <Requisitos />

      {ficha?.status === 'rejected' && ficha.review_note ? (
        <Aviso tipo="info" mensagem={`Seu cadastro precisa de ajuste: ${ficha.review_note}`} />
      ) : null}

      <View style={styles.lista}>
        {SECOES.map((s) => {
          const completa = secaoCompleta(ficha, s.secao);
          return (
            <Pressable
              key={s.secao}
              accessibilityRole="button"
              accessibilityLabel={`${s.titulo}, ${completa ? 'completo' : 'pendente'}`}
              onPress={() => router.push(s.rota)}
              style={({ pressed }) => [styles.linha, pressed && { backgroundColor: tokens.color.surfaceRaised }]}
            >
              <View style={styles.textos}>
                <Texto variante="titleS">{s.titulo}</Texto>
                <Texto variante="bodyS" cor="textMuted">
                  {s.detalhe}
                </Texto>
              </View>
              <Texto variante="labelS" cor={completa ? 'success' : 'textMuted'}>
                {completa ? 'Completo' : 'Pendente'}
              </Texto>
            </Pressable>
          );
        })}
      </View>

      <Texto variante="bodyS" cor="textMuted">
        A prefeitura da sua cidade pode pedir documentos a mais. Se for o caso, a equipe da VMob avisa antes da
        aprovação.
      </Texto>

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}

const styles = StyleSheet.create({
  conta: {
    backgroundColor: tokens.color.surface,
    borderRadius: tokens.radius.bloco,
    padding: tokens.space.s4,
    gap: tokens.space.s2,
  },
  lista: {
    backgroundColor: tokens.color.surface,
    borderRadius: tokens.radius.bloco,
    overflow: 'hidden',
  },
  linha: {
    minHeight: tokens.size.touchDriver,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.s3,
    paddingHorizontal: tokens.space.s4,
    paddingVertical: tokens.space.s3,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.border,
  },
  textos: {
    flex: 1,
    gap: tokens.space.s1,
  },
});
