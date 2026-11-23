import { TelaNovaSenha } from '@vmob/acesso';
import { router } from 'expo-router';

import { supabase } from '../lib/supabase';

/** Aberta pelo link de "Esqueci minha senha". */
export default function NovaSenha() {
  return <TelaNovaSenha cliente={supabase} tamanho={'motorista'} aoSalvar={() => router.replace('/inicio')} />;
}
