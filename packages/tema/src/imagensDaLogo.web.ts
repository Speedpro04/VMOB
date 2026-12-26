/**
 * No navegador, a mesma logo em 408px de largura (3 vezes o maior tamanho no cabeçalho), em `public/marca` de
 * cada app. É o arquivo que o `public/index.html` já mostra enquanto o app carrega, então a logo não pisca
 * na troca: `defaultSource` a mantém na tela desde o primeiro desenho.
 */
function daPagina(nome: string) {
  const imagem = { uri: `/marca/${nome}.png` };
  return { source: imagem, defaultSource: imagem };
}

export const imagensDaLogo = {
  passageiro: daPagina('logo-passageiro-v1'),
  motorista: daPagina('logo-motorista-v1'),
};
