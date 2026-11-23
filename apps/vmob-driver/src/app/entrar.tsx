import { TelaEmail } from '@vmob/acesso';
import { router } from 'expo-router';

import { supabase } from '../lib/supabase';

export default function Entrar() {
  return (
    <TelaEmail
      cliente={supabase}
      titulo="Entre com seu e-mail de motorista"
      tamanho={'motorista'}
      aoEnviarCodigo={(email) => router.push({ pathname: '/codigo', params: { email } })}
    />
  );
}
