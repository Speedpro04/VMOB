import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

/** Sessão atual. `undefined` enquanto lê o armazenamento; `null` sem login. */
export function useSessao(cliente: SupabaseClient): Session | null | undefined {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    let ativo = true;
    cliente.auth.getSession().then(({ data }) => {
      if (ativo) setSessao(data.session);
    });
    const { data } = cliente.auth.onAuthStateChange((_evento, nova) => setSessao(nova));
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, [cliente]);

  return sessao;
}
