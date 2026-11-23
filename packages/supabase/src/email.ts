/** E-mail de login: sem espaços e em minúsculas, para não criar duas contas para a mesma pessoa. */
export function normalizarEmail(entrada: string): string {
  return entrada.trim().toLowerCase();
}

/** Checagem simples de formato. A confirmação de verdade é o código que chega na caixa de entrada. */
export function emailValido(entrada: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizarEmail(entrada));
}
