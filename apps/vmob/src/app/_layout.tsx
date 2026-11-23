import { useSessao } from '@vmob/supabase';
import { fontesDaMarca, type ItemMenu, MenuDoApp, paletas, TemaDoApp } from '@vmob/tema';
import { useFonts } from 'expo-font';
import { type Href, router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';

import { CorridaProvider } from '../lib/corrida';
import { supabase } from '../lib/supabase';

void SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const [carregou, erro] = useFonts(fontesDaMarca);
  const sessao = useSessao(supabase);

  // Menu hambúrguer do passageiro (23/11/2026).
  const menu = useMemo<ItemMenu[]>(() => {
    if (sessao === undefined) return [];
    const regras = [
      { rotulo: 'Cancelamento e estorno', aoTocar: () => router.push('/cancelamento') },
      { rotulo: 'Privacidade e seus dados', aoTocar: () => router.push('/privacidade') },
    ];
    if (!sessao) return [{ rotulo: 'Entrar com meu e-mail', aoTocar: () => router.push('/entrar') }, ...regras];
    return [
      { rotulo: 'Minhas corridas', aoTocar: () => router.push('/corridas') },
      { rotulo: 'Meus dados', aoTocar: () => router.push({ pathname: '/cadastro', params: { editar: '1' } } as unknown as Href) },
      ...regras,
      { rotulo: 'Sair', aoTocar: () => void supabase.auth.signOut() },
    ];
  }, [sessao]);

  useEffect(() => {
    if (carregou || erro) void SplashScreen.hideAsync();
  }, [carregou, erro]);

  if (!carregou && !erro) return null;

  return (
    <TemaDoApp centro="clara">
      <MenuDoApp itens={menu}>
        <CorridaProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: paletas.clara.fundo },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="destino" options={{ animation: 'slide_from_bottom' }} />
          </Stack>
        </CorridaProvider>
      </MenuDoApp>
    </TemaDoApp>
  );
}
