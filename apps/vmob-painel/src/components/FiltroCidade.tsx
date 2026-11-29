import { Opcoes } from '@vmob/tema';
import { useEffect, useState } from 'react';

import { supabase } from '../lib/supabase';

type Cidade = { id: number; name: string; active: boolean };

/** Filtro por cidade: "Todas" mais as cidades liberadas. `null` = todas. */
export function FiltroCidade({ valor, aoEscolher }: { valor: number | null; aoEscolher: (id: number | null) => void }) {
  const cidades = useCidadesLiberadas();

  return (
    <Opcoes<number>
      rotulo="Cidade"
      opcoes={[{ valor: 0, rotulo: 'Todas' }, ...cidades.map((c) => ({ valor: c.id, rotulo: c.name }))]}
      valor={valor ?? 0}
      aoEscolher={(v) => aoEscolher(v === 0 ? null : v)}
    />
  );
}

/** Lista das cidades liberadas, para formulários. */
export function useCidadesLiberadas() {
  const [cidades, setCidades] = useState<Cidade[]>([]);
  useEffect(() => {
    supabase
      .from('cities')
      .select('id, name, active')
      .eq('active', true)
      .order('name')
      .then(({ data }) => setCidades((data as Cidade[] | null) ?? []));
  }, []);
  return cidades;
}
