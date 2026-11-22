/**
 * Telefones do Brasil. O Supabase Auth espera o formato E.164: +5512991234567.
 */

/** Só os dígitos, sem o 55 do país, com no máximo 11 dígitos (DDD + número). */
export function digitosTelefone(entrada: string): string {
  let d = entrada.replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  return d.slice(0, 11);
}

/** Máscara de exibição: (12) 99123-4567. */
export function formatarTelefone(entrada: string): string {
  const d = digitosTelefone(entrada);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Celular válido: DDD de 11 a 99 e 9 dígitos começando com 9. */
export function celularValido(entrada: string): boolean {
  const d = digitosTelefone(entrada);
  return /^[1-9][1-9]9\d{8}$/.test(d);
}

export function telefoneE164(entrada: string): string {
  return `+55${digitosTelefone(entrada)}`;
}
