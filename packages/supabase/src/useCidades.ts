import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';

import { listarCidades, type Cidade } from './cidades';
import { mensagemDeErro } from './erros';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; cidades: Cidade[] }
  | { tipo: 'erro'; mensagem: string };

export function useCidades(cliente: SupabaseClient) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });

  const carregar = useCallback(async () => {
    setEstado({ tipo: 'carregando' });
    try {
      setEstado({ tipo: 'pronto', cidades: await listarCidades(cliente) });
    } catch (erro) {
      setEstado({ tipo: 'erro', mensagem: mensagemDeErro(erro) });
    }
  }, [cliente]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return { estado, tentarDeNovo: carregar };
}
