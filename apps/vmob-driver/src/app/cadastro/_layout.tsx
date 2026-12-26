import { TelaCarregando, tokens } from '@vmob/tema';
import { Redirect, Stack } from 'expo-router';

import { useFicha } from '../../lib/ficha';

/** Cadastro só para quem entrou. Ficha enviada ou aprovada não volta a ser editada aqui. */
export default function LayoutCadastro() {
  const { usuarioId, carregando, ficha } = useFicha();
  if (carregando) return <TelaCarregando />;
  if (!usuarioId) return <Redirect href="/" />;
  if (ficha && (ficha.status === 'submitted' || ficha.status === 'approved')) return <Redirect href="/inicio" />;
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tokens.color.canvas }, animation: 'slide_from_right' }}
    />
  );
}
