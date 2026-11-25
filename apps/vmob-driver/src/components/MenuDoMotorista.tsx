import { type ItemMenu, MenuDoApp } from '@vmob/tema';
import { router } from 'expo-router';
import { type ReactNode, useMemo } from 'react';

import { useFicha } from '../lib/ficha';
import { supabase } from '../lib/supabase';

/**
 * Menu hambúrguer do VMob Driver (fundador, 23/11/2026):
 *   aprovado         Ganhos, Jornada, Meu cadastro, Regras de conduta, Sair
 *   em cadastro      Meu cadastro, Regras de conduta, Sair
 *   sem login        Entrar ou criar conta
 */
export function MenuDoMotorista({ children }: { children: ReactNode }) {
  const { usuarioId, ficha, carregando } = useFicha();

  const itens = useMemo<ItemMenu[]>(() => {
    if (carregando) return [];
    if (!usuarioId) return [{ rotulo: 'Entrar ou criar conta', aoTocar: () => router.push('/entrar') }];

    const sair = { rotulo: 'Sair', aoTocar: () => void supabase.auth.signOut() };
    const cadastro = { rotulo: 'Meu cadastro', aoTocar: () => router.push('/inicio') };
    const regras = { rotulo: 'Regras de conduta', aoTocar: () => router.push('/regras') };
    if (ficha?.status !== 'approved') return [cadastro, regras, sair];
    return [
      { rotulo: 'Ganhos', aoTocar: () => router.push('/ganhos') },
      { rotulo: 'Jornada', aoTocar: () => router.push('/jornada') },
      cadastro,
      regras,
      sair,
    ];
  }, [carregando, usuarioId, ficha?.status]);

  return <MenuDoApp itens={itens}>{children}</MenuDoApp>;
}
