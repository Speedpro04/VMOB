import { createContext, type ReactNode, useContext } from 'react';

/** Uma opção do menu hambúrguer do cabeçalho. */
export type ItemMenu = {
  rotulo: string;
  aoTocar: () => void;
};

const MenuContexto = createContext<ItemMenu[]>([]);

/**
 * Opções do menu hambúrguer em todas as telas do app. Cada app monta a lista no layout raiz
 * (por exemplo, Entrar ou Sair conforme a sessão); uma tela pode trocar a lista no `Cabecalho`.
 */
export function MenuDoApp({ itens, children }: { itens: ItemMenu[]; children: ReactNode }) {
  return <MenuContexto.Provider value={itens}>{children}</MenuContexto.Provider>;
}

export function useItensDoMenu(): ItemMenu[] {
  return useContext(MenuContexto);
}
