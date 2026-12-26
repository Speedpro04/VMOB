import { Platform } from 'react-native';

import { PROJETO_VMOB } from './cliente';

/**
 * Já existe uma sessão guardada neste navegador? Responde na hora, antes de o Supabase conferir se ela vale.
 * Serve para quem já entrou ir direto ao início, sem ver a tela de boas-vindas piscar. Fora da web, responde não.
 */
export function temSessaoGuardada(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    return localStorage.getItem(`sb-${PROJETO_VMOB}-auth-token`) !== null;
  } catch {
    return false; // navegador com o armazenamento bloqueado
  }
}
