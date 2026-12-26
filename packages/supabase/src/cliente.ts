import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/** Ref do projeto Supabase exclusivo da VMob. Qualquer outro é recusado. */
export const PROJETO_VMOB = 'perrnmuiqrgcsomsebzx';

/**
 * Aparelho com o relógio atrasado acha que o acesso ainda vale quando o servidor já o recusa (401): no
 * teste de 26/12/2026 o app ficou 70 segundos sem ler nada, e isso se repetiria a cada hora. Aqui a
 * primeira recusa renova o acesso e repete o pedido, uma vez só.
 */
function buscarRenovando(acessoAtual: () => Promise<string | null>, renovar: () => Promise<string | null>): typeof fetch {
  let renovando: Promise<string | null> | null = null;
  let ultima = 0;
  return async (entrada, opcoes) => {
    const resposta = await fetch(entrada, opcoes);
    if (resposta.status !== 401) return resposta;
    const endereco = typeof entrada === 'string' ? entrada : 'href' in entrada ? entrada.href : entrada.url;
    const cabecalhos = new Headers(opcoes?.headers);
    const usado = cabecalhos.get('Authorization') ?? '';
    // Sem login, o pedido leva a chave do app, que não se renova. As telas de entrar cuidam do próprio erro.
    if (endereco.includes('/auth/v1/') || !usado.startsWith('Bearer ey')) return resposta;
    // Pedidos recusados juntos esperam a mesma renovação, e há no máximo uma a cada 30 segundos.
    if (!renovando && Math.abs(Date.now() - ultima) > 30_000) {
      ultima = Date.now();
      renovando = renovar()
        .catch(() => null)
        .finally(() => {
          renovando = null;
        });
    }
    const novo = await (renovando ?? acessoAtual());
    if (!novo || usado === `Bearer ${novo}`) return resposta;
    cabecalhos.set('Authorization', `Bearer ${novo}`);
    return fetch(entrada, { ...opcoes, headers: cabecalhos });
  };
}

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

  const cliente: SupabaseClient = createClient(url, chave, {
    global: {
      fetch: buscarRenovando(
        async () => (await cliente.auth.getSession()).data.session?.access_token ?? null,
        async () => (await cliente.auth.refreshSession()).data.session?.access_token ?? null,
      ),
    },
    auth: {
      // No web, o supabase-js usa o localStorage do navegador.
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      // No web, o link de acesso do e-mail volta para o app com a sessão no endereço.
      // O modelo de e-mail padrão do Supabase manda link, não código (plano gratuito).
      detectSessionInUrl: Platform.OS === 'web',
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
