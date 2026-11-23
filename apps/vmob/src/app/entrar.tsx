import { TelaEmail } from '@vmob/acesso';
import { router } from 'expo-router';

import { supabase } from '../lib/supabase';

export default function Entrar() {
  return (
    <TelaEmail
      cliente={supabase}
      titulo="Entre com seu e-mail"
      tamanho={'padrao'}
      aoEnviarCodigo={(email) => router.push({ pathname: '/codigo', params: { email } })}
    />
  );
}
