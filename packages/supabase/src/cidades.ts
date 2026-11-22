import type { SupabaseClient } from '@supabase/supabase-js';

export type Cidade = {
  id: number;
  slug: string;
  name: string;
  /** Cidade em operação. No piloto, só Taubaté. */
  active: boolean;
};

/** As sete cidades da área da VMob. A tabela `cities` é a única que o visitante sem login pode ler. */
export async function listarCidades(cliente: SupabaseClient): Promise<Cidade[]> {
  const { data, error } = await cliente.from('cities').select('id, slug, name, active').order('id');
  if (error) throw error;
  return data ?? [];
}
