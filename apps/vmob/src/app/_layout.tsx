import { fontesArchivo, tokens } from '@vmob/tema';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { CorridaProvider } from '../lib/corrida';

void SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const [carregou, erro] = useFonts(fontesArchivo);

  useEffect(() => {
    if (carregou || erro) void SplashScreen.hideAsync();
  }, [carregou, erro]);

  if (!carregou && !erro) return null;

  return (
    <CorridaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: tokens.color.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="destino" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
    </CorridaProvider>
  );
}
