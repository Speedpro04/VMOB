import { Tela } from './Tela';
import { Texto } from './Texto';

/**
 * Enquanto a sessão e os dados da conta chegam: o cabeçalho da marca e um aviso curto, em vez de tela vazia.
 * É o mesmo desenho que o `public/index.html` mostra antes de o app abrir, então um continua o outro.
 */
export function TelaCarregando() {
  return (
    <Tela>
      <Texto variante="bodyM" cor="textMuted" accessibilityLiveRegion="polite">
        Carregando...
      </Texto>
    </Tela>
  );
}
