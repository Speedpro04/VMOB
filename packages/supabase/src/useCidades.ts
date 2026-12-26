import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';

import { listarCidades, type Cidade } from './cidades';
import { mensagemDeErro } from './erros';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; cidades: Cidade[] }
  | { tipo: 'erro'; mensagem: string };

/** Última lista lida nesta abertura do app: a tela seguinte mostra na hora e confere por trás. */
let guardadas: Cidade[] | null = null;

export function useCidades(cliente: SupabaseClient) {
  const [estado, setEstado] = useState<Estado>(() =>
    guardadas ? { tipo: 'pronto', cidades: guardadas } : { tipo: 'carregando' },
  );

  const carregar = useCallback(async () => {
    if (!guardadas) setEstado({ tipo: 'carregando' });
    try {
      const novas = await listarCidades(cliente);
      // Lista igual não troca de objeto: quem depende dela não refaz o trabalho à toa.
      if (JSON.stringify(novas) !== JSON.stringify(guardadas)) guardadas = novas;
      setEstado((atual) => (atual.tipo === 'pronto' && atual.cidades === guardadas ? atual : { tipo: 'pronto', cidades: guardadas! }));
    } catch (erro) {
      if (!guardadas) setEstado({ tipo: 'erro', mensagem: mensagemDeErro(erro) });
    }
  }, [cliente]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return { estado, tentarDeNovo: carregar };
}
