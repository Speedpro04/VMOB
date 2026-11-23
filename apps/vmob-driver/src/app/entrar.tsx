import { TelaEmail } from '@vmob/acesso';
import { router } from 'expo-router';

import { supabase } from '../lib/supabase';

export default function Entrar() {
  return (
    <TelaEmail
      cliente={supabase}
      titulo="Entrar como motorista"
      tamanho={'motorista'}
      aoEnviarCodigo={(email) => router.push({ pathname: '/codigo', params: { email } })}
      aoEntrar={() => router.replace('/inicio')}
    />
  );
}
