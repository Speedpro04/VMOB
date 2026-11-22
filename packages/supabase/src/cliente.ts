import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/** Ref do projeto Supabase exclusivo da VMob. Qualquer outro é recusado. */
export const PROJETO_VMOB = 'perrnmuiqrgcsomsebzx';

/**
 * Cria o cliente do app. Recebe só a URL e a chave publishable (`sb_publishable_`).
 * A chave secreta (`sb_secret_`) nunca entra no app.
 */
export function criarCliente(url: string | undefined, chave: string | undefined): SupabaseClient {
  if (!url || !chave) {
    throw new Error(
      'Faltam EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY no .env.local do app.',
    );
  }
  if (!url.includes(PROJETO_VMOB)) {
    throw new Error(`O app só pode usar o projeto Supabase da VMob (${PROJETO_VMOB}).`);
  }
  if (chave.startsWith('sb_secret_')) {
    throw new Error('A chave secreta do Supabase não pode ir para o app. Use a chave publishable.');
  }

  const cliente = createClient(url, chave, {
    auth: {
      // No web, o supabase-js usa o localStorage do navegador.
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Renova a sessão só com o app em primeiro plano.
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (estado) => {
      if (estado === 'active') cliente.auth.startAutoRefresh();
      else cliente.auth.stopAutoRefresh();
    });
  }

  return cliente;
}
