import { type ItemMenu, MenuDoApp } from '@vmob/tema';
import { router } from 'expo-router';
import { type ReactNode, useMemo } from 'react';

import { useFicha } from '../lib/ficha';
import { supabase } from '../lib/supabase';

/**
 * Menu hambúrguer do VMob Driver (fundador, 23/11/2026):
 *   aprovado         Ganhos, Jornada, Meu cadastro, Sair
 *   em cadastro      Meu cadastro, Sair
 *   sem login        Entrar com meu e-mail
 */
export function MenuDoMotorista({ children }: { children: ReactNode }) {
  const { usuarioId, ficha, carregando } = useFicha();

  const itens = useMemo<ItemMenu[]>(() => {
    if (carregando) return [];
    if (!usuarioId) return [{ rotulo: 'Entrar com meu e-mail', aoTocar: () => router.push('/entrar') }];

    const sair = { rotulo: 'Sair', aoTocar: () => void supabase.auth.signOut() };
    const cadastro = { rotulo: 'Meu cadastro', aoTocar: () => router.push('/inicio') };
    if (ficha?.status !== 'approved') return [cadastro, sair];
    return [
      { rotulo: 'Ganhos', aoTocar: () => router.push('/ganhos') },
      { rotulo: 'Jornada', aoTocar: () => router.push('/jornada') },
      cadastro,
      sair,
    ];
  }, [carregando, usuarioId, ficha?.status]);

  return <MenuDoApp itens={itens}>{children}</MenuDoApp>;
}
