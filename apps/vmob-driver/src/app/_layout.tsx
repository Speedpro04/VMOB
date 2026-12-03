import { fontesDaMarca, paletas, TelaDeErro, TemaDoApp, useVersaoNova } from '@vmob/tema';
import { useFonts } from 'expo-font';
import { type ErrorBoundaryProps, router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { MenuDoMotorista } from '../components/MenuDoMotorista';
import { FichaProvider } from '../lib/ficha';

import { supabase } from '../lib/supabase';

void SplashScreen.preventAutoHideAsync();

/** Erro numa tela: mostra a tela de erro em vez de apagar o app (antes sobrava só o fundo azul). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  console.error('VMob Driver: erro na tela', error);
  return <TelaDeErro centro="escura" error={error} retry={retry} aoVoltarAoInicio={() => router.replace('/inicio')} />;
}

export default function Layout() {
  const [carregou, erro] = useFonts(fontesDaMarca);
  useVersaoNova();

  // Link de "Esqueci minha senha": a sessão chega pelo endereço e abre a tela de senha nova.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'PASSWORD_RECOVERY') router.push('/nova-senha');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (carregou || erro) void SplashScreen.hideAsync();
  }, [carregou, erro]);

  if (!carregou && !erro) return null;

  return (
    <TemaDoApp centro="escura">
      <FichaProvider>
        {/* O menu depende da ficha: Ganhos e Jornada só aparecem para o motorista aprovado. */}
        <MenuDoMotorista>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: paletas.escura.fundo },
              animation: 'slide_from_right',
            }}
          />
        </MenuDoMotorista>
      </FichaProvider>
    </TemaDoApp>
  );
}
