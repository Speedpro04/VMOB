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
  if (texto.includes('phone_provider_disabled') || texto.includes('unsupported phone provider') || texto.includes('sms_send_failed')) {
    return 'O envio de código por SMS ainda não está ativo. Tente mais tarde.';
  }
  if (texto.includes('otp_expired') || texto.includes('token has expired') || texto.includes('invalid')) {
    return 'Código inválido ou vencido. Confira os números ou peça um código novo.';
  }
  if (texto.includes('over_sms_send_rate_limit') || texto.includes('rate limit') || e?.status === 429) {
    return 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.';
  }
  return 'Não foi possível concluir agora. Tente de novo em instantes.';
}
