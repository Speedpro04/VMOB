/** Validações e máscaras dos documentos do cadastro. Espelham as regras do banco. */

export function soDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}

/** CPF com dígitos verificadores, igual a private.cpf_valido no banco. */
export function cpfValido(entrada: string): boolean {
  const cpf = soDigitos(entrada);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const d = cpf.split('').map(Number);
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += d[i] * (n + 1 - i);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return d[9] === dv(9) && d[10] === dv(10);
}

/** 123.456.789-09 */
export function formatarCpf(entrada: string): string {
  const d = soDigitos(entrada).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Placa sem hífen e em maiúsculas: ABC1234 ou ABC1D23 (Mercosul). */
export function normalizarPlaca(entrada: string): string {
  return entrada.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
}

export function placaValida(entrada: string): boolean {
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizarPlaca(entrada));
}

/** Data digitada como DD/MM/AAAA. */
export function formatarData(entrada: string): string {
  const d = soDigitos(entrada).slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** DD/MM/AAAA para AAAA-MM-DD; null se a data não existir. */
export function dataParaIso(entrada: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(formatarData(entrada));
  if (!m) return null;
  const [, dd, mm, aaaa] = m;
  const data = new Date(Number(aaaa), Number(mm) - 1, Number(dd));
  if (data.getFullYear() !== Number(aaaa) || data.getMonth() !== Number(mm) - 1 || data.getDate() !== Number(dd)) {
    return null;
  }
  return `${aaaa}-${mm}-${dd}`;
}

/** AAAA-MM-DD para DD/MM/AAAA. */
export function isoParaData(iso: string | null | undefined): string {
  if (!iso) return '';
  const [aaaa, mm, dd] = iso.split('-');
  return `${dd}/${mm}/${aaaa}`;
}
