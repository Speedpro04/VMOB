/**
 * Mensagens de erro para a interface: dizem o que houve e o próximo passo,
 * sem culpar a pessoa e sem expor detalhe técnico.
 */
export function mensagemDeErro(erro: unknown): string {
  const e = erro as { message?: string; code?: string; status?: number } | null;
  const texto = `${e?.code ?? ''} ${e?.message ?? ''}`.toLowerCase();

  if (texto.includes('network request failed') || texto.includes('failed to fetch') || texto.includes('fetch failed')) {
    return 'Sem conexão com a internet. Confira o sinal e tente de novo.';
  }
  if (texto.includes('email_address_not_authorized') || texto.includes('not authorized')) {
    // Envio padrão do Supabase, sem serviço de e-mail próprio: só entrega para a equipe do projeto.
    return 'O envio de e-mail ainda está em modo de teste e só chega à equipe da VMob. Tente mais tarde.';
  }
  if (texto.includes('email_address_invalid') || texto.includes('invalid email') || texto.includes('unable to validate email')) {
    return 'Esse e-mail não parece válido. Confira se está escrito certo.';
  }
  if (texto.includes('signup_disabled') || texto.includes('signups not allowed')) {
    return 'Novos cadastros estão pausados no momento. Tente mais tarde.';
  }
  if (texto.includes('otp_expired') || texto.includes('token has expired') || texto.includes('invalid')) {
    return 'Código inválido ou vencido. Confira os números ou peça um código novo.';
  }
  if (texto.includes('rate limit') || texto.includes('over_email_send_rate_limit') || texto.includes('over_request_rate_limit') || e?.status === 429) {
    return 'Muitos pedidos de código seguidos. Aguarde alguns minutos e tente de novo.';
  }
  if (texto.includes('email_provider_disabled') || texto.includes('email logins are disabled')) {
    return 'A entrada por e-mail está desligada no momento. Tente mais tarde.';
  }
  return 'Não foi possível concluir agora. Tente de novo em instantes.';
}
