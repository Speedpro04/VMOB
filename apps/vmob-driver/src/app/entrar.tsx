import { TelaTelefone } from '@vmob/acesso';
import { router } from 'expo-router';

import { supabase } from '../lib/supabase';

export default function Entrar() {
  return (
    <TelaTelefone
      cliente={supabase}
      titulo="Entre com seu celular de motorista"
      tamanho={'motorista'}
      aoEnviarCodigo={(telefone) => router.push({ pathname: '/codigo', params: { telefone } })}
    />
  );
}
