import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';

export type RespostaDaFuncao<T> = { dado: T; erro: null } | { dado: null; erro: string; codigo: string | null };

/** Acesso válido agora: o getSession renova sozinho quando o token já venceu. */
async function tokenAtual(cliente: SupabaseClient, renovar: boolean): Promise<string | null> {
  if (renovar) {
    const { data } = await cliente.auth.refreshSession();
    return data.session?.access_token ?? null;
  }
  const { data } = await cliente.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Chama uma Edge Function com a sessão do usuário (02/12/2026).
 * O token vai explícito, lido na hora: com o app em segundo plano o supabase-js às vezes
 * mandava um acesso vencido e o servidor respondia "Entre na sua conta de novo".
 * Se mesmo assim vier 401, renova a sessão uma vez e tenta de novo.
 */
export async function chamarFuncao<T>(
  cliente: SupabaseClient,
  nome: string,
  corpo: Record<string, unknown>,
  semConexao: string,
): Promise<RespostaDaFuncao<T>> {
  for (const renovar of [false, true]) {
    const token = await tokenAtual(cliente, renovar);
    const { data, error } = await cliente.functions.invoke(nome, {
      body: corpo,
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    });
    if (!error) return { dado: data as T, erro: null };

    let codigo: string | null = null;
    let mensagem = semConexao;
    if (error instanceof FunctionsHttpError) {
      if (!renovar && error.context.status === 401) continue;
      const j = (await error.context.json().catch(() => null)) as { erro?: string; mensagem?: string } | null;
      codigo = j?.erro ?? null;
      if (j?.mensagem) mensagem = j.mensagem;
    }
    return { dado: null, erro: mensagem, codigo };
  }
  return { dado: null, erro: 'Entre na sua conta de novo.', codigo: 'sem_sessao' };
}
