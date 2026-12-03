import { mensagemDeErro, useSessao } from '@vmob/supabase';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { supabase } from './supabase';

/** Linha de public.driver_applications (migration 20261122000200). */
export type Ficha = {
  partner_id: string;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  full_name: string | null;
  cpf: string | null;
  phone: string | null;
  city_id: number | null;
  cnh_number: string | null;
  cnh_category: string | null;
  cnh_expires_on: string | null;
  cnh_paid_activity: boolean | null;
  cnh_file: string | null;
  vehicle_plate: string | null;
  vehicle_model: string | null;
  vehicle_color: string | null;
  vehicle_year: number | null;
  vehicle_has_ac: boolean | null;
  vehicle_four_doors: boolean | null;
  crlv_file: string | null;
  background_file: string | null;
  submitted_at: string | null;
  review_note: string | null;
};

/** Campos que o próprio motorista pode gravar (os demais são do servidor). */
export type CamposFicha = Partial<
  Omit<Ficha, 'partner_id' | 'status' | 'submitted_at' | 'review_note'>
>;

export const BUCKET_DOCUMENTOS = 'documentos-parceiros';

export type Secao = 'dados' | 'cnh' | 'veiculo' | 'antecedentes';

export function secaoCompleta(ficha: Ficha | null, secao: Secao): boolean {
  if (!ficha) return false;
  switch (secao) {
    case 'dados':
      return !!(ficha.full_name && ficha.cpf && ficha.phone && ficha.city_id);
    case 'cnh':
      return !!(ficha.cnh_number && ficha.cnh_category && ficha.cnh_expires_on && ficha.cnh_paid_activity && ficha.cnh_file);
    case 'veiculo':
      return !!(ficha.vehicle_plate && ficha.vehicle_model && ficha.vehicle_color && ficha.vehicle_year && ficha.vehicle_has_ac && ficha.vehicle_four_doors && ficha.crlv_file);
    case 'antecedentes':
      return !!ficha.background_file;
  }
}

/** Erros do banco traduzidos para a tela. As mensagens das funções já vêm em português. */
export function mensagemDaFicha(erro: unknown): string {
  const e = erro as { message?: string; code?: string } | null;
  const texto = e?.message ?? '';
  if (/driver_applications_cpf_idx/.test(texto)) return 'Esse CPF já tem um cadastro na VMob. Fale com o suporte.';
  if (/driver_applications_plate_idx/.test(texto)) return 'Essa placa já está em outro cadastro. Confira a placa ou fale com o suporte.';
  if (/cpf_check/.test(texto)) return 'CPF inválido. Confira os números.';
  if (/plate_check/.test(texto)) return 'Placa inválida. Use o formato ABC1D23 ou ABC1234.';
  if (/phone_check/.test(texto)) return 'Celular inválido. Digite o DDD e os 9 dígitos.';
  if (/documento fora da pasta/.test(texto)) return 'Não foi possível vincular o documento. Envie de novo.';
  if (/cadastro incompleto|atividade remunerada|vencida|já foi enviada/.test(texto)) return texto;
  return mensagemDeErro(erro);
}

type EstadoFicha = {
  carregando: boolean;
  erro: string | null;
  ficha: Ficha | null;
  usuarioId: string | null;
  /** E-mail da conta conectada, para o motorista ver com qual conta entrou. */
  email: string | null;
  recarregar: () => Promise<void>;
  salvar: (campos: CamposFicha) => Promise<string | null>;
  enviar: () => Promise<string | null>;
  enviarArquivo: (arquivo: Arquivo, tipo: 'cnh' | 'crlv' | 'antecedentes') => Promise<{ caminho?: string; erro?: string }>;
};

export type Arquivo = { uri: string; nome?: string | null; tipo?: string | null };

const Contexto = createContext<EstadoFicha | null>(null);

export function FichaProvider({ children }: { children: ReactNode }) {
  const sessao = useSessao(supabase);
  const usuarioId = sessao?.user.id ?? null;
  const email = sessao?.user.email ?? null;
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    if (!usuarioId) {
      setFicha(null);
      setCarregando(sessao === undefined);
      return;
    }
    setCarregando(true);
    setErro(null);
    const { data, error } = await supabase
      .from('driver_applications')
      .select('*')
      .eq('partner_id', usuarioId)
      .maybeSingle();
    if (error) setErro(mensagemDaFicha(error));
    else setFicha((data as Ficha | null) ?? null);
    setCarregando(false);
  }, [usuarioId, sessao]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const salvar = useCallback(
    async (campos: CamposFicha) => {
      if (!usuarioId) return 'Sua sessão terminou. Entre de novo.';
      // O banco só deixa gravar partner_id na criação; depois, só os campos da ficha.
      const consulta = ficha
        ? supabase.from('driver_applications').update(campos).eq('partner_id', usuarioId)
        : supabase.from('driver_applications').insert({ partner_id: usuarioId, ...campos });
      const { data, error } = await consulta.select('*').single();
      if (error) return mensagemDaFicha(error);
      setFicha(data as Ficha);
      return null;
    },
    [usuarioId, ficha],
  );

  const enviar = useCallback(async () => {
    const { data, error } = await supabase.rpc('submit_driver_application');
    if (error) return mensagemDaFicha(error);
    setFicha(data as Ficha);
    return null;
  }, []);

  const enviarArquivo = useCallback(
    async (arquivo: Arquivo, tipo: 'cnh' | 'crlv' | 'antecedentes') => {
      if (!usuarioId) return { erro: 'Sua sessão terminou. Entre de novo.' };
      try {
        const resposta = await fetch(arquivo.uri);
        const corpo = await resposta.arrayBuffer();
        const contentType = arquivo.tipo ?? resposta.headers.get('content-type') ?? 'application/octet-stream';
        const extensao = extensaoDe(arquivo.nome, contentType);
        // Pasta do próprio motorista: o banco e o armazenamento só aceitam <uid>/...
        const caminho = `${usuarioId}/${tipo}-${Date.now()}.${extensao}`;
        const { error } = await supabase.storage.from(BUCKET_DOCUMENTOS).upload(caminho, corpo, { contentType });
        if (error) return { erro: mensagemDeErroArquivo(error) };
        return { caminho };
      } catch (e) {
        return { erro: mensagemDeErro(e) };
      }
    },
    [usuarioId],
  );

  const valor = useMemo(
    () => ({ carregando, erro, ficha, usuarioId, email, recarregar, salvar, enviar, enviarArquivo }),
    [carregando, erro, ficha, usuarioId, email, recarregar, salvar, enviar, enviarArquivo],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useFicha(): EstadoFicha {
  const estado = useContext(Contexto);
  if (!estado) throw new Error('useFicha precisa estar dentro de FichaProvider.');
  return estado;
}

function extensaoDe(nome: string | null | undefined, tipo: string): string {
  const doNome = nome?.split('.').pop()?.toLowerCase();
  if (doNome && /^(jpe?g|png|heic|webp|pdf)$/.test(doNome)) return doNome;
  if (tipo.includes('pdf')) return 'pdf';
  if (tipo.includes('png')) return 'png';
  if (tipo.includes('heic')) return 'heic';
  if (tipo.includes('webp')) return 'webp';
  return 'jpg';
}

function mensagemDeErroArquivo(erro: unknown): string {
  const texto = String((erro as { message?: string })?.message ?? '').toLowerCase();
  if (texto.includes('payload too large') || texto.includes('maximum allowed size') || texto.includes('exceeded')) {
    return 'O arquivo passa de 10 MB. Tire uma foto nova ou envie um PDF menor.';
  }
  if (texto.includes('mime') || texto.includes('not supported')) {
    return 'Envie uma foto (JPG, PNG, HEIC ou WEBP) ou um PDF.';
  }
  if (texto.includes('bucket not found')) {
    return 'O envio de documentos ainda não está ativo. Tente mais tarde.';
  }
  return mensagemDeErro(erro);
}
