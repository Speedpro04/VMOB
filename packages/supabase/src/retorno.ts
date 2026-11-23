import { Platform } from 'react-native';

/**
 * Para onde o link de acesso do e-mail leva. No web, volta para o app aberto: se ele
 * está dentro da moldura de celular (tools/celular, localhost:8090), volta para a
 * moldura; senão, para o próprio app (8081 no passageiro, 8082 no motorista).
 * Esses endereços precisam estar nas Redirect URLs do Supabase (Authentication > URL
 * Configuration); se não estiverem, o Supabase usa o Site URL.
 * No celular, o link pede deep link do app, ainda não configurado.
 */
export function enderecoDeRetorno(): string | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  const dentroDaMoldura = window.self !== window.top && document.referrer;
  if (dentroDaMoldura) {
    try {
      return new URL(document.referrer).origin;
    } catch {
      // Sem a origem da moldura, volta para o próprio app.
    }
  }
  return window.location.origin;
}
