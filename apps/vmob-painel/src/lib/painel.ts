import { mensagemDeErro } from '@vmob/supabase';
import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from './supabase';

/** O painel relê os dados sozinho a cada 30 segundos. */
export const INTERVALO_MS = 30_000;

export type CidadeDoPainel = { id: number; nome: string; ativa: boolean };

export type Pulso = {
  agora: string;
  limite_min: number;
  cidades: CidadeDoPainel[];
  frota: {
    aprovados: number;
    online: number;
    ociosos: number;
    em_corrida: number;
    sem_sinal: number;
    folga: number;
    descanso: number;
  };
  hoje: {
    pedidas: number;
    aguardando: number;
    andamento: number;
    concluidas: number;
    canceladas_passageiro: number;
    canceladas_motorista: number;
    canceladas_outras: number;
    aceite_medio_seg: number | null;
  };
  fila_excedida: { id: string; cidade: string; embarque: string | null; espera_min: number }[];
  surtos: { cidade: string; aguardando: number; ociosos: number }[];
} & ExtrasDoPulso;

export type ExtrasDoPulso = {
  clima: { cidade: string; chovendo: boolean | null; chance_pct: number | null; mm: number | null; lido_em: string | null; desatualizado: boolean }[];
  pedidos_por_hora: { hora: number; pedidos: number; concluidas: number }[];
  jornada_no_limite: { id: string; nome: string | null; cidade: string; situacao: Situacao; horas_24h: number; nivel: 'dez_horas' | 'onze_e_meia' }[];
};

export type Seguro = {
  agora: string;
  em_curso: { com_passageiro: number; indo_buscar: number };
  periodos: { periodo: 'hoje' | '7_dias' | 'mes'; iniciadas: number; concluidas: number; interrompidas: number; km: number; horas_rodadas: number }[];
  por_cidade_mes: { cidade: string; concluidas: number; km: number }[];
  por_dia: { dia: string; concluidas: number }[];
  sinistros: { id: string; cidade: string; descricao: string; local: string | null; status: StatusOcorrencia; corrida: string | null; criado_em: string }[];
};

export type IntegracaoSeguro = {
  ligada: boolean;
  ambiente: 'sandbox' | 'producao';
  seguradora: string;
  modalidade: string;
  atualizada_em: string;
  ultimos_30_dias: Record<'sem_integracao' | 'pendente' | 'enviando' | 'enviado' | 'erro', number>;
  erros: { id: number; corrida: string; tipo: string; tentativas: number; erro: string | null; quando: string }[];
};

export type MapaAoVivo = {
  agora: string;
  /** `teste`: motorista fictício (e-mail @vmob.invalid), sempre online para os testes. */
  motoristas: { id: string; nome: string | null; cidade: string; situacao: Situacao; lat: number; lng: number; ultimo_sinal: string; teste?: boolean }[];
  pedidos: { id: string; cidade: string; embarque: string | null; lat: number; lng: number; espera_min: number }[];
  corridas: { id: string; status: 'accepted' | 'in_progress'; motorista: string | null; de: [number, number]; para: [number, number] }[];
};

export type Qualidade = {
  agora: string;
  resumo: {
    media_motoristas_30d: number | null;
    avaliacoes_motoristas_30d: number;
    media_passageiros_30d: number | null;
    avaliacoes_passageiros_30d: number;
    media_motoristas_geral: number | null;
  };
  estrelas: { estrelas: number; total: number }[];
  motivos: { motivo: string; total: number }[];
  por_cidade: { cidade: string; media: number; total: number }[];
  abaixo_de_4_6: { id: string; nome: string | null; media: number; total: number }[];
  destaques: { id: string; nome: string | null; media: number; total: number }[];
};

export type Sistema = {
  agora: string;
  clima: { cidade: string; lido_em: string | null; minutos: number | null }[];
  jornada: { encerradas_7d: number; pela_equipe_7d: number; por_tempo_7d: number };
  privacidade: { abertos: number; mais_antigo_dias: number | null; copias_abertas: number; exclusoes_abertas: number };
  crescimento: { dia: string; passageiros: number; cadastros_motorista: number; aprovados: number }[];
  auditoria: { registros_24h: number; ultimo_selo: string | null; selos_nao_exportados: number };
};

type Fechamento = 'complete' | 'cancel';
type Envio = 'pendente' | 'enviando' | 'feito' | 'erro';

/** Ligação com o VMob Pay. Só o estado: valores e gráficos financeiros ficam no painel do Pay. */
export type IntegracaoPagamento = {
  ligada: boolean;
  pix: boolean;
  dinheiro: boolean;
  /** Vale só para as contas de teste. */
  so_piloto?: boolean;
  atualizada_em: string;
  aguardando_pagamento: number;
  fila_30_dias: Record<Envio, number>;
  erros: { id: number; corrida: string; operacao: Fechamento; tentativas: number; http: number | null; erro: string | null; quando: string }[];
  /** Encerradas há mais de 10 minutos sem o Pay fechar. Os campos faltam no banco anterior a 26/12/2026. */
  paradas?: {
    corrida: string;
    situacao: 'completed' | 'cancelled';
    forma: 'pix' | 'cash';
    encerrada_em: string;
    envio: Envio | null;
    tentativas: number | null;
    http: number | null;
    erro: string | null;
  }[];
  total_paradas?: number;
  ultimo_aviso: string | null;
};

/** "3,5" para números com vírgula. */
export function decimal(n: number | null | undefined, casas = 1): string {
  if (n == null) return '–';
  return Number(n).toFixed(casas).replace('.', ',');
}

export type Situacao = 'online' | 'em_corrida' | 'sem_sinal' | 'folga' | 'descanso' | 'fora_do_ar';

export type Frota = {
  agora: string;
  cadastros: { id: string; nome: string | null; cidade: string | null; enviado_em: string; dias: number }[];
  cotas: { cidade: string; ativa: boolean; cota: number | null; ativos: number; em_analise: number }[];
  motoristas: {
    id: string;
    nome: string | null;
    cidade: string;
    situacao: Situacao;
    ultimo_sinal: string | null;
    /** Motorista fictício (e-mail @vmob.invalid), sempre online para os testes. */
    teste?: boolean;
    aceitas_30d: number;
    concluidas_30d: number;
    canceladas_30d: number;
    nota: number | null;
    reclamacoes_30d: number;
    cnh_vence: string | null;
    cnh_alerta: 'vencida' | 'vence_logo' | null;
  }[];
};

export type Chamado = {
  id: string;
  tipo: TipoChamado;
  urgencia: Urgencia;
  status: StatusChamado;
  descricao: string;
  criado_em: string;
  resolvido_em: string | null;
  corrida: string | null;
  cidade: string | null;
  passageiro: string | null;
  motorista: string | null;
  motorista_id: string | null;
  notas: number;
};

export type Atendimento = {
  agora: string;
  chamados: Chamado[];
  reincidentes: { motorista_id: string; nome: string | null; reclamacoes: number }[];
  elogiados: { motorista_id: string; nome: string | null; elogios: number }[];
};

export type ContextoDaCorrida = {
  id: string;
  status: string;
  cidade: string;
  embarque: string | null;
  destino: string | null;
  pedida_em: string;
  aceita_em: string | null;
  iniciada_em: string | null;
  terminada_em: string | null;
  valor_centavos: number | null;
  distancia_km: number | null;
  chuva: boolean;
  motivo_cancelamento: string | null;
  passageiro: { id: string; nome: string | null; corridas_30d: number; chamados: number };
  motorista: { id: string; nome: string | null; placa: string | null; carro: string | null; chamados: number } | null;
  recentes: { id: string; status: string; pedida_em: string; valor_centavos: number | null }[];
};

export type TipoChamado = 'reclamacao' | 'elogio' | 'objeto_esquecido' | 'cobranca';
export type Urgencia = 'baixa' | 'media' | 'alta';
export type StatusChamado = 'novo' | 'em_analise' | 'resolvido';
export type CategoriaOcorrencia = 'bloqueio_via' | 'area_risco' | 'conflito_embarque' | 'falha_app' | 'acidente' | 'outro';
export type StatusOcorrencia = 'ativo' | 'em_analise' | 'resolvido';

export const TIPOS_DE_CHAMADO: { valor: TipoChamado; rotulo: string }[] = [
  { valor: 'reclamacao', rotulo: 'Reclamação' },
  { valor: 'elogio', rotulo: 'Elogio' },
  { valor: 'objeto_esquecido', rotulo: 'Objeto esquecido' },
  { valor: 'cobranca', rotulo: 'Cobrança ou tarifa' },
];

export const URGENCIAS: { valor: Urgencia; rotulo: string }[] = [
  { valor: 'baixa', rotulo: 'Baixa' },
  { valor: 'media', rotulo: 'Média' },
  { valor: 'alta', rotulo: 'Alta' },
];

export const STATUS_DE_CHAMADO: { valor: StatusChamado; rotulo: string }[] = [
  { valor: 'novo', rotulo: 'Novo' },
  { valor: 'em_analise', rotulo: 'Em análise' },
  { valor: 'resolvido', rotulo: 'Resolvido' },
];

export const CATEGORIAS_DE_OCORRENCIA: { valor: CategoriaOcorrencia; rotulo: string }[] = [
  { valor: 'bloqueio_via', rotulo: 'Bloqueio de via' },
  { valor: 'area_risco', rotulo: 'Área de risco' },
  { valor: 'conflito_embarque', rotulo: 'Conflito no embarque' },
  { valor: 'falha_app', rotulo: 'Falha no app' },
  { valor: 'acidente', rotulo: 'Acidente (sinistro)' },
  { valor: 'outro', rotulo: 'Outro' },
];

export const STATUS_DE_OCORRENCIA: { valor: StatusOcorrencia; rotulo: string }[] = [
  { valor: 'ativo', rotulo: 'Ativa' },
  { valor: 'em_analise', rotulo: 'Em análise' },
  { valor: 'resolvido', rotulo: 'Resolvida' },
];

export const SITUACOES: Record<Situacao, string> = {
  online: 'Livre',
  em_corrida: 'Em corrida',
  sem_sinal: 'Sem sinal',
  folga: 'Folga',
  descanso: 'Descanso',
  fora_do_ar: 'Offline',
};

export function rotuloDe<T extends string>(lista: { valor: T; rotulo: string }[], valor: T): string {
  return lista.find((x) => x.valor === valor)?.rotulo ?? valor;
}

/** "há 4 min", "há 2 h", "há 3 dias". */
export function haQuanto(iso: string | null, agora = Date.now()): string {
  if (!iso) return 'nunca';
  const min = Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

/** "25/11/2026" de "2026-11-25". */
export function dataCurta(iso: string | null): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

/** Percentual com uma casa: 0,125 → "12,5%". Sem base, um traço. */
export function percentual(parte: number, total: number): string {
  if (!total) return '–';
  return `${((parte / total) * 100).toFixed(1).replace('.', ',')}%`;
}

/**
 * Chama uma função do painel no banco e relê a cada 30 segundos. Devolve os dados, o erro
 * em português e `recarregar` para depois de uma gravação.
 */
export function useFuncaoDoPainel<T>(funcao: string, args: Record<string, unknown> = {}) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const chave = JSON.stringify(args);
  const ultima = useRef(0);

  const recarregar = useCallback(async () => {
    const pedido = ++ultima.current;
    setCarregando(true);
    const { data, error } = await supabase.rpc(funcao, JSON.parse(chave));
    if (pedido !== ultima.current) return; // chegou uma resposta mais nova antes
    if (error) setErro(mensagemDeErro(error));
    else {
      setErro(null);
      setDados(data as T);
    }
    setCarregando(false);
  }, [funcao, chave]);

  useEffect(() => {
    void recarregar();
    const id = setInterval(() => void recarregar(), INTERVALO_MS);
    return () => clearInterval(id);
  }, [recarregar]);

  return { dados, erro, carregando, recarregar };
}
