import { Platform } from 'react-native';

/**
 * Para onde o link de acesso do e-mail leva. No web, volta para o próprio app
 * (vmob.online, motorista.vmob.online, localhost:8081 ou 8082).
 * A exceção é a moldura de celular local (localhost:8090), que repassa a sessão ao app.
 * Na página de teste publicada (vmob.online/teste.html), cada app volta para o próprio
 * site; como a moldura é do mesmo site, ela já aparece com o login feito.
 * Esses endereços precisam estar nas Redirect URLs do Supabase.
 * No celular, o link pede deep link do app, ainda não configurado.
 */
export function enderecoDeRetorno(): string | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  const dentroDeMoldura = window.self !== window.top && document.referrer;
  if (dentroDeMoldura) {
    try {
      const moldura = new URL(document.referrer);
      if (moldura.hostname === 'localhost' && moldura.port === '8090') return moldura.origin;
    } catch {
      // Sem a origem da moldura, volta para o próprio app.
    }
  }
  return window.location.origin;
}
