import { TelaCodigo } from '@vmob/acesso';
import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { supabase } from '../lib/supabase';

export default function Codigo() {
  const { email } = useLocalSearchParams<{ email?: string }>();

  // Sem e-mail (link aberto direto), volta para o começo do acesso.
  if (!email) return <Redirect href="/entrar" />;

  return (
    <TelaCodigo
      cliente={supabase}
      email={email}
      tamanho={'motorista'}
      aoEntrar={() => router.replace('/inicio')}
      aoTrocarEmail={() => (router.canGoBack() ? router.back() : router.replace('/entrar'))}
    />
  );
}
