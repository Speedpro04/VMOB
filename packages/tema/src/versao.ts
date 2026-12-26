import { useEffect } from 'react';
import { Platform } from 'react-native';

const INTERVALO_MS = 5 * 60 * 1000;

/** Nome do pacote principal do app (entry-<hash>.js), que muda a cada deploy. */
function pacoteDe(texto: string): string | null {
  return /\/entry-[a-f0-9]+\.js/.exec(texto)?.[0] ?? null;
}

/**
 * Confere a página publicada e recarrega o app se ele já não é o mesmo desta aba. Devolve `true` quando
 * vai recarregar. Sem conexão, fora da web ou no servidor de desenvolvimento, não faz nada.
 */
export async function recarregarSeMudou(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const atual = Array.from(document.scripts)
    .map((s) => pacoteDe(s.src))
    .find(Boolean);
  if (!atual) return false; // servidor de desenvolvimento: sem pacote com hash
  try {
    const resposta = await fetch('/', { cache: 'no-store' });
    const publicado = pacoteDe(await resposta.text());
    if (!publicado || publicado === atual) return false;
  } catch {
    return false; // sem conexão: confere de novo na próxima vez
  }
  window.location.reload();
  return true;
}

/**
 * Recarrega o app na web quando sai versão nova (03/12/2026).
 *
 * Uma aba aberta antes do deploy continuava com o código antigo: no celular, o app antigo pedia
 * corrida sem a forma de pagamento e o servidor recusava. Ao voltar para a aba, e a cada 5 minutos,
 * o app confere a página publicada; se o pacote principal mudou, recarrega. O estado da corrida fica
 * no servidor, então recarregar não perde nada.
 */
export function useVersaoNova() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    let conferindo = false;
    async function conferir() {
      if (conferindo || document.visibilityState !== 'visible') return;
      conferindo = true;
      await recarregarSeMudou();
      conferindo = false;
    }

    document.addEventListener('visibilitychange', conferir);
    const relogio = setInterval(conferir, INTERVALO_MS);
    return () => {
      document.removeEventListener('visibilitychange', conferir);
      clearInterval(relogio);
    };
  }, []);
}
