import { paletas, TemaDoApp, useVersaoNova } from '@vmob/tema';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

/**
 * Painel operacional interno: centro gelo com blocos brancos (zona clara) e barra lateral
 * branca com detalhes em verde. A fonte é Arial, ligada no public/index.html; por isso aqui não se carrega a Inter.
 */
export default function Layout() {
  useVersaoNova();
  return (
    <TemaDoApp centro="clara">
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: paletas.clara.fundo },
          animation: 'none',
          title: 'VMob | Painel operacional',
        }}
      />
    </TemaDoApp>
  );
}
