import { TelaCodigo } from '@vmob/acesso';
import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { supabase } from '../lib/supabase';

export default function Codigo() {
  const { telefone } = useLocalSearchParams<{ telefone?: string }>();

  // Sem telefone (link aberto direto), volta para o começo do acesso.
  if (!telefone) return <Redirect href="/entrar" />;

  return (
    <TelaCodigo
      cliente={supabase}
      telefone={telefone}
      tamanho={'motorista'}
      aoEntrar={() => router.replace('/inicio')}
      aoTrocarNumero={() => router.back()}
    />
  );
}
