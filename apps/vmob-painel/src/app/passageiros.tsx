import { formatarHora, formatarHorario, formatarReais, limparEndereco, mensagemDeErro } from '@vmob/supabase';
import { Campo, Opcoes, Texto, tokens } from '@vmob/tema';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Cartao, Etiqueta, Linha, Secao, Vazio } from '../components/blocos';
import { Painel } from '../components/Painel';
import { Aviso, Botao } from '../components/ui';
import {
  type Atendimento,
  type Chamado,
  type ContextoDaCorrida,
  rotuloDe,
  STATUS_DE_CHAMADO,
  type StatusChamado,
  TIPOS_DE_CHAMADO,
  type TipoChamado,
  type Urgencia,
  URGENCIAS,
  useFuncaoDoPainel,
} from '../lib/painel';
import { supabase } from '../lib/supabase';

const STATUS_DA_CORRIDA: Record<string, string> = {
  requested: 'Aguardando',
  accepted: 'Aceita',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

type FiltroFila = 'abertos' | StatusChamado;

const FILTROS_FILA: { valor: FiltroFila; rotulo: string }[] = [
  { valor: 'abertos', rotulo: 'Abertos' },
  ...STATUS_DE_CHAMADO,
];

function tomDaUrgencia(u: Urgencia) {
  return u === 'alta' ? ('perigo' as const) : u === 'media' ? ('atencao' as const) : ('neutro' as const);
}

export default function TelaPassageiros() {
  const { dados, erro, recarregar } = useFuncaoDoPainel<Atendimento>('painel_atendimento');
  const [filtro, setFiltro] = useState<FiltroFila>('abertos');
  const [aberto, setAberto] = useState<string | null>(null);

  const fila = (dados?.chamados ?? []).filter((c) =>
    filtro === 'abertos' ? c.status !== 'resolvido' : c.status === filtro,
  );

  return (
    <Painel titulo="Passageiros">
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {dados ? (
        <Sinalizacao a={dados} />
      ) : null}

      <Secao
        titulo="Fila de chamados"
        apoio="Alta urgência primeiro. Resolvidos ficam 7 dias na lista."
        direita={dados ? <Texto variante="bodyS" cor="textMuted">Atualizado às {formatarHora(dados.agora)}</Texto> : null}
      >
        <Opcoes<FiltroFila> rotulo="Mostrar" opcoes={FILTROS_FILA} valor={filtro} aoEscolher={setFiltro} />
        {dados && fila.length === 0 ? <Vazio texto="Nenhum chamado nesta lista." /> : null}
        {fila.map((c) => (
          <ChamadoNaFila
            key={c.id}
            c={c}
            aberto={aberto === c.id}
            alternar={() => setAberto(aberto === c.id ? null : c.id)}
            aoMudar={() => void recarregar()}
          />
        ))}
      </Secao>

      <NovoChamado aoCriar={() => void recarregar()} />
    </Painel>
  );
}

function Sinalizacao({ a }: { a: Atendimento }) {
  if (!a.reincidentes.length && !a.elogiados.length) return null;
  return (
    <Secao titulo="Sinalização" apoio="Últimos 30 dias. Reclamação séria: avaliação por condução perigosa ou grosseria, ou reclamação feita à equipe (PRD 8.3).">
      {a.reincidentes.map((r) => (
        <Cartao key={r.motorista_id} tom="perigo">
          <Texto variante="labelM" cor="danger">Reincidência: {r.nome ?? 'Motorista sem nome'}</Texto>
          <Texto variante="bodyM">
            {r.reclamacoes} reclamações sérias em 30 dias. Pela escada de conduta, 3 levam à advertência e a próxima à suspensão. A equipe decide e aplica.
          </Texto>
        </Cartao>
      ))}
      {a.elogiados.length ? (
        <Cartao tom="bom">
          <Texto variante="labelM" cor="success">Elogios recorrentes</Texto>
          {a.elogiados.map((e) => (
            <Linha key={e.motorista_id} colunas={[{ conteudo: e.nome ?? 'Sem nome', peso: 4 }, { conteudo: `${e.elogios} elogios`, alinhar: 'direita' }]} />
          ))}
        </Cartao>
      ) : null}
    </Secao>
  );
}

type Nota = { id: number; note: string; created_at: string };

function ChamadoNaFila({ c, aberto, alternar, aoMudar }: { c: Chamado; aberto: boolean; alternar: () => void; aoMudar: () => void }) {
  return (
    <Cartao tom={c.status === 'resolvido' ? 'bom' : tomDaUrgencia(c.urgencia)}>
      <Linha
        aoTocar={alternar}
        colunas={[
          { conteudo: <Etiqueta texto={rotuloDe(TIPOS_DE_CHAMADO, c.tipo)} tom={c.tipo === 'elogio' ? 'bom' : 'neutro'} />, peso: 2 },
          { conteudo: <Etiqueta texto={`Urgência ${rotuloDe(URGENCIAS, c.urgencia).toLowerCase()}`} tom={tomDaUrgencia(c.urgencia)} />, peso: 2 },
          { conteudo: c.passageiro ?? 'Passageiro sem nome', peso: 3 },
          { conteudo: c.motorista ? `Motorista: ${c.motorista}` : 'Sem motorista', peso: 3 },
          { conteudo: rotuloDe(STATUS_DE_CHAMADO, c.status), peso: 2 },
          { conteudo: formatarHorario(c.criado_em), peso: 2, alinhar: 'direita' },
        ]}
      />
      {aberto ? <DetalheDoChamado c={c} aoMudar={aoMudar} /> : (
        <Texto variante="bodyS" cor="textMuted" numberOfLines={1}>{c.descricao}</Texto>
      )}
    </Cartao>
  );
}

function DetalheDoChamado({ c, aoMudar }: { c: Chamado; aoMudar: () => void }) {
  const [contexto, setContexto] = useState<ContextoDaCorrida | null>(null);
  const [notas, setNotas] = useState<Nota[]>([]);
  const [nova, setNova] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  const carregarNotas = useCallback(async () => {
    const { data, error } = await supabase
      .from('support_ticket_notes')
      .select('id, note, created_at')
      .eq('ticket_id', c.id)
      .order('created_at');
    if (error) setErro(mensagemDeErro(error));
    else setNotas((data as Nota[]) ?? []);
  }, [c.id]);

  useEffect(() => {
    void carregarNotas();
    if (c.corrida) {
      supabase.rpc('painel_contexto_da_corrida', { p_ride_id: c.corrida }).then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error));
        else setContexto(data as ContextoDaCorrida);
      });
    }
  }, [c.corrida, carregarNotas]);

  async function mudar(campos: Partial<{ status: StatusChamado; urgency: Urgencia }>) {
    const { error } = await supabase.from('support_tickets').update(campos).eq('id', c.id);
    if (error) setErro(mensagemDeErro(error));
    aoMudar();
  }

  async function anotar() {
    if (!nova.trim() || gravando) return;
    setGravando(true);
    const { error } = await supabase.from('support_ticket_notes').insert({ ticket_id: c.id, note: nova.trim() });
    setGravando(false);
    if (error) return setErro(mensagemDeErro(error));
    setNova('');
    void carregarNotas();
    aoMudar();
  }

  return (
    <View style={{ gap: tokens.space.s4 }}>
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      <Texto variante="bodyM">{c.descricao}</Texto>
      {contexto ? <ContextoDaCorridaBloco k={contexto} /> : c.corrida ? null : <Texto variante="bodyS" cor="textMuted">Chamado sem corrida ligada.</Texto>}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6 }}>
        <Opcoes<StatusChamado> rotulo="Situação" opcoes={STATUS_DE_CHAMADO} valor={c.status} aoEscolher={(s) => void mudar({ status: s })} />
        <Opcoes<Urgencia> rotulo="Urgência" opcoes={URGENCIAS} valor={c.urgencia} aoEscolher={(u) => void mudar({ urgency: u })} />
      </View>

      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="labelM" cor="textMuted">Histórico de providências</Texto>
        {notas.length === 0 ? <Vazio texto="Nenhuma anotação ainda." /> : null}
        {notas.map((n) => (
          <Linha key={n.id} colunas={[{ conteudo: formatarHorario(n.created_at), peso: 1 }, { conteudo: n.note, peso: 5 }]} />
        ))}
        <Campo tamanho="compacto" rotulo="Nova anotação interna" value={nova} onChangeText={setNova} multiline maxLength={2000} />
        <View style={{ maxWidth: 270 }}>
          <Botao rotulo="Anotar" onPress={() => void anotar()} carregando={gravando} disabled={!nova.trim()} />
        </View>
      </View>
    </View>
  );
}

function ContextoDaCorridaBloco({ k }: { k: ContextoDaCorrida }) {
  return (
    <View style={{ gap: tokens.space.s1 }}>
      <Texto variante="labelM" cor="textMuted">Corrida</Texto>
      <Texto variante="bodyS">
        {STATUS_DA_CORRIDA[k.status] ?? k.status} em {k.cidade} · pedida {formatarHorario(k.pedida_em)}
        {k.terminada_em ? ` · terminou ${formatarHora(k.terminada_em)}` : ''}
        {k.valor_centavos ? ` · ${formatarReais(k.valor_centavos)}` : ''}
        {k.distancia_km ? ` · ${String(k.distancia_km).replace('.', ',')} km` : ''}
        {k.chuva ? ' · tarifa de chuva' : ''}
      </Texto>
      <Texto variante="bodyS">De: {limparEndereco(k.embarque) ?? '–'}</Texto>
      <Texto variante="bodyS">Para: {limparEndereco(k.destino) ?? '–'}</Texto>
      {k.motivo_cancelamento ? <Texto variante="bodyS" cor="warning">Cancelamento: {k.motivo_cancelamento}</Texto> : null}
      <Texto variante="bodyS">
        Passageiro: {k.passageiro.nome ?? 'sem nome'} · {k.passageiro.corridas_30d} corridas em 30 dias · {k.passageiro.chamados} chamados no total
      </Texto>
      {k.motorista ? (
        <Texto variante="bodyS">
          Motorista: {k.motorista.nome ?? 'sem nome'}
          {k.motorista.carro ? ` · ${k.motorista.carro}` : ''}
          {k.motorista.placa ? ` · placa ${k.motorista.placa}` : ''} · {k.motorista.chamados} chamados no total
        </Texto>
      ) : null}
      {k.recentes.length ? (
        <Texto variante="bodyS" cor="textMuted">
          Corridas anteriores: {k.recentes.map((r) => `${formatarHorario(r.pedida_em)} ${STATUS_DA_CORRIDA[r.status] ?? r.status}`).join(' · ')}
        </Texto>
      ) : null}
    </View>
  );
}

type CorridaEncontrada = {
  id: string;
  status: string;
  requested_at: string;
  origin_label: string | null;
  quoted_price_cents: number | null;
  passageiro: { full_name: string | null } | null;
  motorista: { full_name: string | null } | null;
};

function NovoChamado({ aoCriar }: { aoCriar: () => void }) {
  const [busca, setBusca] = useState('');
  const [corridas, setCorridas] = useState<CorridaEncontrada[] | null>(null);
  const [corrida, setCorrida] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoChamado | null>(null);
  const [urgencia, setUrgencia] = useState<Urgencia>('media');
  const [descricao, setDescricao] = useState('');
  const [tentou, setTentou] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);

  async function buscar() {
    setErro(null);
    let q = supabase
      .from('rides')
      .select(
        'id, status, requested_at, origin_label, quoted_price_cents, ' +
          'passageiro:profiles!rides_passenger_id_fkey!inner(full_name), motorista:profiles!rides_driver_id_fkey(full_name)',
      )
      .order('requested_at', { ascending: false })
      .limit(15);
    const termo = busca.trim().replace(/[%,()]/g, '');
    if (termo) q = q.ilike('passageiro.full_name', `%${termo}%`);
    const { data, error } = await q;
    if (error) return setErro(mensagemDeErro(error));
    setCorridas((data as unknown as CorridaEncontrada[]) ?? []);
  }

  const falta = {
    corrida: corrida == null ? 'Escolha a corrida do chamado.' : null,
    tipo: tipo == null ? 'Escolha o tipo.' : null,
    descricao: descricao.trim().length < 3 ? 'Escreva o relato do passageiro.' : null,
  };

  async function registrar() {
    setTentou(true);
    setFeito(false);
    if (falta.corrida || falta.tipo || falta.descricao || gravando) return;
    setGravando(true);
    setErro(null);
    const { error } = await supabase
      .from('support_tickets')
      .insert({ ride_id: corrida, kind: tipo, urgency: urgencia, description: descricao.trim() });
    setGravando(false);
    if (error) return setErro(mensagemDeErro(error));
    setCorrida(null);
    setTipo(null);
    setUrgencia('media');
    setDescricao('');
    setTentou(false);
    setFeito(true);
    aoCriar();
  }

  return (
    <Secao titulo="Novo chamado" apoio="Ache a corrida pelo nome do passageiro. Motorista, cidade e passageiro vêm da corrida.">
      <Cartao>
        {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
        {feito ? <Aviso tipo="info" mensagem="Chamado registrado. Ele já está na fila." /> : null}
        <View style={{ flexDirection: 'row', gap: tokens.space.s3, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 260 }}>
            <Campo tamanho="compacto"
              rotulo="Nome do passageiro"
              value={busca}
              onChangeText={setBusca}
              placeholder="Deixe vazio para ver as últimas corridas"
              onSubmitEditing={() => void buscar()}
            />
          </View>
          <View style={{ width: 200 }}>
            <Botao rotulo="Buscar corridas" onPress={() => void buscar()} />
          </View>
        </View>
        {corridas && corridas.length === 0 ? <Vazio texto="Nenhuma corrida encontrada." /> : null}
        {corridas?.map((r) => (
          <Linha
            key={r.id}
            selecionada={corrida === r.id}
            aoTocar={() => setCorrida(r.id)}
            colunas={[
              { conteudo: corrida === r.id ? 'Escolhida' : '', peso: 1 },
              { conteudo: formatarHorario(r.requested_at), peso: 2 },
              { conteudo: r.passageiro?.full_name ?? 'Sem nome', peso: 3 },
              { conteudo: r.motorista?.full_name ?? 'Sem motorista', peso: 3 },
              { conteudo: limparEndereco(r.origin_label) ?? '–', peso: 4 },
              { conteudo: STATUS_DA_CORRIDA[r.status] ?? r.status, peso: 2 },
              { conteudo: r.quoted_price_cents ? formatarReais(r.quoted_price_cents) : '–', peso: 2, alinhar: 'direita' },
            ]}
          />
        ))}
        {tentou && falta.corrida ? <Texto variante="bodyS" cor="danger">{falta.corrida}</Texto> : null}

        <Opcoes<TipoChamado> rotulo="Tipo" opcoes={TIPOS_DE_CHAMADO} valor={tipo} aoEscolher={setTipo} />
        {tentou && falta.tipo ? <Texto variante="bodyS" cor="danger">{falta.tipo}</Texto> : null}
        <Opcoes<Urgencia> rotulo="Urgência" opcoes={URGENCIAS} valor={urgencia} aoEscolher={setUrgencia} />
        <Campo tamanho="compacto"
          rotulo="Relato"
          value={descricao}
          onChangeText={setDescricao}
          multiline
          maxLength={2000}
          erro={tentou ? falta.descricao : null}
        />
        <View style={{ maxWidth: 270 }}>
          <Botao rotulo="Registrar chamado" onPress={() => void registrar()} carregando={gravando} />
        </View>
      </Cartao>
    </Secao>
  );
}
