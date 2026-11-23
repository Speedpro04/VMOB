import { mensagemDeErro, useSessao } from '@vmob/supabase';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';

export type Perfil = {
  full_name: string | null;
  phone: string | null;
  birth_date: string | null;
  /** Cidade onde mora; nulo = outra cidade. */
  city_id: number | null;
};

/**
 * Cadastro do passageiro completo: nome, celular e data de nascimento (23/11/2026).
 * A cidade pode ficar vazia, para quem mora fora das cidades da VMob.
 */
export function perfilCompleto(perfil: Perfil | null): boolean {
  return !!perfil?.full_name && !!perfil.phone && !!perfil.birth_date;
}

/** Perfil do passageiro logado. `perfil` é undefined enquanto carrega. */
export function usePerfil() {
  const sessao = useSessao(supabase);
  const uid = sessao?.user.id ?? null;
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [vez, setVez] = useState(0);

  useEffect(() => {
    if (sessao === undefined) return;
    if (!uid) {
      setPerfil(null);
      return;
    }
    let ativo = true;
    supabase
      .from('profiles')
      .select('full_name, phone, birth_date, city_id')
      .eq('id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!ativo) return;
        if (error) setErro(mensagemDeErro(error));
        else {
          setErro(null);
          setPerfil((data as Perfil | null) ?? { full_name: null, phone: null, birth_date: null, city_id: null });
        }
      });
    return () => {
      ativo = false;
    };
  }, [sessao, uid, vez]);

  const salvar = useCallback(
    async (campos: Perfil): Promise<string | null> => {
      if (!uid) return 'Sua sessão terminou. Entre de novo.';
      const { error } = await supabase.from('profiles').update(campos).eq('id', uid);
      if (error) return mensagemDeErro(error);
      setPerfil(campos);
      return null;
    },
    [uid],
  );

  return { sessao, perfil, erro, salvar, recarregar: () => setVez((n) => n + 1) };
}
