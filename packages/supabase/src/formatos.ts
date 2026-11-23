const FUSO = 'America/Sao_Paulo';

/** 27180 → "7 h 33 min". Sempre arredonda para baixo: o tempo trabalhado nunca aparece maior. */
export function formatarDuracao(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos / 60));
  const horas = Math.floor(total / 60);
  const minutos = total % 60;
  if (horas === 0) return `${minutos} min`;
  if (minutos === 0) return `${horas} h`;
  return `${horas} h ${minutos} min`;
}

/** Horário do servidor no fuso de São Paulo: "23/11 às 18:40". */
export function formatarHorario(iso: string): string {
  const data = new Date(iso);
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' }).format(data);
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hour12: false }).format(data);
  return `${dia} às ${hora}`;
}

/** Só a hora: "18:40". */
export function formatarHora(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hour12: false }).format(
    new Date(iso),
  );
}

/** 1380 → "R$ 13,80". */
export function formatarReais(centavos: number): string {
  const reais = Math.floor(Math.abs(centavos) / 100);
  const resto = String(Math.abs(centavos) % 100).padStart(2, '0');
  const milhar = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${centavos < 0 ? '-' : ''}R$ ${milhar},${resto}`;
}

/** Endereço para mostrar: corridas antigas gravavam "Minha localização, " antes do endereço do GPS. */
export function limparEndereco(endereco: string | null | undefined): string | null {
  if (!endereco) return null;
  return endereco.replace(/^Minha localização,\s*/, '');
}
