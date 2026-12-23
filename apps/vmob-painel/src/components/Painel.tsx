import { useSessao } from '@vmob/supabase';
import { Texto, tokens } from '@vmob/tema';
import { Redirect, router, usePathname } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { supabase } from '../lib/supabase';
import { Aviso, Botao, VISUAL } from './ui';

export const ABAS = [
  { rota: '/pulso', rotulo: 'Pulso da rua' },
  { rota: '/mapa', rotulo: 'Mapa ao vivo' },
  { rota: '/motoristas', rotulo: 'Motoristas' },
  { rota: '/passageiros', rotulo: 'Passageiros' },
  { rota: '/seguro', rotulo: 'Seguro' },
  { rota: '/qualidade', rotulo: 'Qualidade' },
  { rota: '/sistema', rotulo: 'Saúde do sistema' },
] as const;

export async function sair() {
  await supabase.auth.signOut();
  router.replace('/entrar');
}

/** Assinatura obrigatória em todas as telas do painel. */
export function Assinatura() {
  return (
    <Texto variante="labelS" cor="textMuted" style={styles.assinatura}>
      © 2026 VMob · Desenvolvido pela Axos Hub · CNPJ 26.998.571/0001-50
    </Texto>
  );
}

/**
 * Logo do painel (fundador, 22/12/2026): o ícone verde com volante, o mesmo das lojas de aplicativo
 * (axos-design/brand/logos/vmob-icone-motorista.svg). Substitui a logo laranja para fundo claro.
 */
export function LogoPainel({ tamanho = 120 }: { tamanho?: number }) {
  return (
    <Image
      source={require('../../assets/vmob-icone-motorista.png')}
      accessibilityRole="image"
      accessibilityLabel="VMob"
      resizeMode="contain"
      style={{ width: tamanho, height: tamanho, borderRadius: tokens.radius.item, alignSelf: 'center' }}
    />
  );
}

/** Barra lateral branca: logo, seções e, no pé, a conta e o Sair. A seção atual tem traço verde. */
function Lateral({ email }: { email: string }) {
  const atual = usePathname();
  return (
    <View style={styles.lateral}>
      {/* Logo 45px abaixo do topo e o menu no mesmo lugar (fundador, 29/11/2026). */}
      <View style={{ marginTop: 45, marginBottom: 30 }}>
        <LogoPainel />
      </View>
      <Texto variante="labelS" cor="textMuted" style={styles.rotuloLateral}>PAINEL OPERACIONAL</Texto>
      <View accessibilityRole="tablist" style={{ gap: tokens.space.s1 }}>
        {ABAS.map((a) => {
          const ativa = atual === a.rota;
          return (
            <Pressable
              key={a.rota}
              accessibilityRole="tab"
              accessibilityState={{ selected: ativa }}
              onPress={() => router.replace(a.rota)}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.item,
                (ativa || hovered) && { backgroundColor: VISUAL.lateralAtiva },
                ativa && styles.itemAtivo,
              ]}
            >
              <Texto variante="labelM" cor={ativa ? 'text' : 'textMuted'} peso={ativa ? 'semibold' : 'medium'}>{a.rotulo}</Texto>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.pe}>
        <Texto variante="labelS" cor="textMuted" numberOfLines={1}>{email}</Texto>
        <Pressable
          accessibilityRole="button"
          onPress={() => void sair()}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.item, styles.sair, hovered && { backgroundColor: VISUAL.lateralAtiva }]}
        >
          <Texto variante="labelM" cor="action">Sair</Texto>
        </Pressable>
      </View>
    </View>
  );
}

type Acesso = 'conferindo' | 'equipe' | 'negado' | { erro: string };

/**
 * Casca de toda tela do painel: exige login e papel de equipe (o banco recusa o resto de
 * qualquer jeito), com a barra lateral branca à esquerda e o conteúdo no gelo.
 */
export function Painel({ titulo, children }: { titulo: string; children: ReactNode }) {
  const sessao = useSessao(supabase);
  const [acesso, setAcesso] = useState<Acesso>('conferindo');

  useEffect(() => {
    if (!sessao) return;
    let vivo = true;
    supabase.rpc('sou_da_equipe').then(({ data, error }) => {
      if (!vivo) return;
      if (error) setAcesso({ erro: 'Não deu para conferir seu acesso. Confira a internet e recarregue a página.' });
      else setAcesso(data ? 'equipe' : 'negado');
    });
    return () => {
      vivo = false;
    };
  }, [sessao]);

  if (sessao === null) return <Redirect href="/entrar" />;

  if (sessao === undefined || acesso === 'conferindo') {
    return (
      <View style={[styles.tela, styles.centro]}>
        <ActivityIndicator color={VISUAL.destaque} accessibilityLabel="Carregando" />
      </View>
    );
  }

  if (acesso !== 'equipe') {
    return (
      <View style={[styles.tela, styles.centro]}>
        <View style={{ width: 420, gap: tokens.space.s4 }}>
          <Aviso
            tipo="erro"
            mensagem={
              acesso === 'negado'
                ? `A conta ${sessao.user.email ?? ''} não tem acesso ao painel. Só a equipe da VMob entra aqui.`
                : acesso.erro
            }
          />
          <Botao rotulo="Sair" onPress={() => void sair()} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.tela, { flexDirection: 'row' }]}>
      <Lateral email={sessao.user.email ?? ''} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.conteudo}>
        <View style={styles.limite}>
          <Texto variante="titleL" accessibilityRole="header">{titulo}</Texto>
          {children}
          <Assinatura />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: VISUAL.fundo,
  },
  centro: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  lateral: {
    width: 248,
    backgroundColor: VISUAL.lateral,
    borderRightWidth: 1,
    borderRightColor: VISUAL.borda,
    padding: tokens.space.s4,
    gap: tokens.space.s4,
  },
  rotuloLateral: {
    letterSpacing: 1,
    paddingHorizontal: tokens.space.s3,
  },
  item: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: tokens.space.s3,
    borderRadius: VISUAL.raio,
    borderLeftWidth: 4,
    borderLeftColor: 'transparent',
  },
  itemAtivo: {
    borderLeftColor: tokens.color.claroActionText,
  },
  pe: {
    marginTop: 'auto',
    gap: tokens.space.s2,
    paddingTop: tokens.space.s4,
    paddingHorizontal: tokens.space.s3,
    borderTopWidth: 1,
    borderTopColor: VISUAL.borda,
  },
  sair: {
    marginHorizontal: -tokens.space.s3,
  },
  conteudo: {
    flexGrow: 1,
    padding: tokens.space.s8,
  },
  limite: {
    flex: 1,
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
    gap: tokens.space.s6,
  },
  assinatura: {
    textAlign: 'center',
    marginTop: 'auto',
    paddingTop: tokens.space.s6,
  },
});
