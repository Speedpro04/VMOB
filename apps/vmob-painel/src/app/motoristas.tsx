import { formatarHora, formatarHorario, mensagemDeErro } from '@vmob/supabase';
import { Campo, Opcoes, Texto, tokens } from '@vmob/tema';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Cartao, Etiqueta, Grade, Indicador, Linha, Secao, Vazio } from '../components/blocos';
import { FiltroCidade, useCidadesLiberadas } from '../components/FiltroCidade';
import { Painel } from '../components/Painel';
import { Aviso, Botao } from '../components/ui';
import {
  CATEGORIAS_DE_OCORRENCIA,
  type CategoriaOcorrencia,
  dataCurta,
  type Frota,
  haQuanto,
  percentual,
  rotuloDe,
  type Situacao,
  SITUACOES,
  STATUS_DE_OCORRENCIA,
  type StatusOcorrencia,
  useFuncaoDoPainel,
} from '../lib/painel';
import { supabase } from '../lib/supabase';

type FiltroSituacao = 'todos' | 'online' | 'em_corrida' | 'offline';

const FILTROS: { valor: FiltroSituacao; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'online', rotulo: 'Online' },
  { valor: 'em_corrida', rotulo: 'Em corrida' },
  { valor: 'offline', rotulo: 'Offline' },
];

function passaNoFiltro(s: Situacao, f: FiltroSituacao): boolean {
  if (f === 'todos') return true;
  if (f === 'online') return s === 'online' || s === 'sem_sinal';
  if (f === 'em_corrida') return s === 'em_corrida';
  return s === 'folga' || s === 'descanso' || s === 'fora_do_ar';
}

function tomDaSituacao(s: Situacao) {
  if (s === 'online') return 'bom' as const;
  if (s === 'em_corrida') return 'info' as const;
  if (s === 'sem_sinal') return 'atencao' as const;
  return 'neutro' as const;
}

export default function TelaMotoristas() {
  const [cidade, setCidade] = useState<number | null>(null);
  const [filtro, setFiltro] = useState<FiltroSituacao>('todos');
  const { dados, erro } = useFuncaoDoPainel<Frota>('painel_frota', { p_city_id: cidade });

  return (
    <Painel titulo="Motoristas">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6, alignItems: 'flex-end' }}>
        <FiltroCidade valor={cidade} aoEscolher={setCidade} />
        {dados ? (
          <Texto variante="bodyS" cor="textMuted" style={{ marginLeft: 'auto' }}>
            Atualizado às {formatarHora(dados.agora)} · a cada 30 s
          </Texto>
        ) : null}
      </View>
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {dados ? (
        <>
          <Cotas f={dados} />
          <Cadastros f={dados} />
          <Documentos f={dados} />
          <Lista f={dados} filtro={filtro} setFiltro={setFiltro} />
        </>
      ) : null}
      <Ocorrencias />
    </Painel>
  );
}

function Cotas({ f }: { f: Frota }) {
  return (
    <Secao titulo="Vagas ativas por cidade" apoio="Motoristas aprovados contra a cota da cidade. Sem cota, vale só o teto geral de 2.000.">
      <Grade>
        {f.cotas.map((c) => {
          const cheio = c.cota != null && c.ativos >= c.cota;
          const perto = c.cota != null && c.ativos >= c.cota * 0.9;
          return (
            <Indicador
              key={c.cidade}
              rotulo={c.cidade}
              valor={c.cota != null ? `${c.ativos} de ${c.cota}` : c.ativos}
              detalhe={`${cheio ? 'Cota cheia. ' : perto ? 'Perto da cota. ' : ''}${c.em_analise} ${c.em_analise === 1 ? 'cadastro' : 'cadastros'} em análise`}
              tom={cheio ? 'perigo' : perto ? 'atencao' : 'neutro'}
            />
          );
        })}
      </Grade>
    </Secao>
  );
}

function Cadastros({ f }: { f: Frota }) {
  return (
    <Secao
      titulo="Cadastros esperando análise"
      apoio="Do mais antigo ao mais novo. O prazo da análise ainda está em aberto no PRD; a aprovação é feita no fluxo de cadastro."
    >
      {f.cadastros.length === 0 ? (
        <Vazio texto="Nenhum cadastro esperando análise." />
      ) : (
        <Cartao tom={f.cadastros.some((c) => c.dias >= 3) ? 'atencao' : undefined}>
          {f.cadastros.map((c) => (
            <Linha
              key={c.id}
              colunas={[
                { conteudo: c.nome ?? 'Sem nome', peso: 3 },
                { conteudo: c.cidade ?? '–', peso: 2 },
                { conteudo: `enviado ${formatarHorario(c.enviado_em)}`, peso: 2 },
                { conteudo: c.dias === 0 ? 'hoje' : `${c.dias} ${c.dias === 1 ? 'dia' : 'dias'} esperando`, peso: 2, alinhar: 'direita' },
              ]}
            />
          ))}
        </Cartao>
      )}
    </Secao>
  );
}

function Documentos({ f }: { f: Frota }) {
  const alertas = f.motoristas.filter((m) => m.cnh_alerta);
  return (
    <Secao
      titulo="Documentos"
      apoio="CNH vencida ou vencendo em até 30 dias. CRLV e certidão ainda não têm validade gravada no cadastro."
    >
      {alertas.length === 0 ? (
        <Vazio texto="Nenhuma CNH vencida ou perto de vencer." />
      ) : (
        <Cartao tom="atencao">
          {alertas.map((m) => (
            <Linha
              key={m.id}
              colunas={[
                { conteudo: m.nome ?? 'Sem nome', peso: 3 },
                { conteudo: m.cidade, peso: 2 },
                { conteudo: <Etiqueta texto={m.cnh_alerta === 'vencida' ? 'CNH vencida' : 'CNH vence logo'} tom={m.cnh_alerta === 'vencida' ? 'perigo' : 'atencao'} />, peso: 2 },
                { conteudo: dataCurta(m.cnh_vence), peso: 1, alinhar: 'direita' },
              ]}
            />
          ))}
        </Cartao>
      )}
    </Secao>
  );
}

function Lista({ f, filtro, setFiltro }: { f: Frota; filtro: FiltroSituacao; setFiltro: (v: FiltroSituacao) => void }) {
  const lista = f.motoristas.filter((m) => passaNoFiltro(m.situacao, filtro));
  const agora = new Date(f.agora).getTime();
  return (
    <Secao
      titulo="Motoristas"
      apoio="Últimos 30 dias. Taxa de aceite ainda não existe: o app não registra corrida vista e recusada."
    >
      <Opcoes<FiltroSituacao> rotulo="Situação" opcoes={FILTROS} valor={filtro} aoEscolher={setFiltro} />
      <Cartao>
        <Linha
          cabecalho
          colunas={[
            { conteudo: 'Nome', peso: 3 },
            { conteudo: 'Cidade', peso: 2 },
            { conteudo: 'Situação', peso: 2 },
            { conteudo: 'Último sinal', peso: 2 },
            { conteudo: 'Concluídas', peso: 1, alinhar: 'direita' },
            { conteudo: 'Cancelou', peso: 1, alinhar: 'direita' },
            { conteudo: 'Nota', peso: 1, alinhar: 'direita' },
            { conteudo: 'Reclam. sérias', peso: 1, alinhar: 'direita' },
          ]}
        />
        {lista.length === 0 ? <Vazio texto="Nenhum motorista nesta seleção." /> : null}
        {lista.map((m) => (
          <Linha
            key={m.id}
            colunas={[
              {
                conteudo: m.teste ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Texto variante="bodyS">{m.nome ?? 'Sem nome'}</Texto>
                    <Etiqueta texto="Teste" />
                  </View>
                ) : (
                  m.nome ?? 'Sem nome'
                ),
                peso: 3,
              },
              { conteudo: m.cidade, peso: 2 },
              { conteudo: <Etiqueta texto={SITUACOES[m.situacao]} tom={tomDaSituacao(m.situacao)} />, peso: 2 },
              { conteudo: haQuanto(m.ultimo_sinal, agora), peso: 2 },
              { conteudo: m.concluidas_30d, peso: 1, alinhar: 'direita' },
              {
                conteudo: m.canceladas_30d ? `${m.canceladas_30d} (${percentual(m.canceladas_30d, m.aceitas_30d)})` : '0',
                peso: 1,
                alinhar: 'direita',
              },
              { conteudo: m.nota != null ? String(m.nota).replace('.', ',') : '–', peso: 1, alinhar: 'direita' },
              {
                conteudo: (
                  <Texto variante="bodyS" tabular cor={m.reclamacoes_30d >= 3 ? 'danger' : 'text'}>
                    {m.reclamacoes_30d}
                    {m.reclamacoes_30d >= 3 ? ' · advertência' : ''}
                  </Texto>
                ),
                peso: 1,
                alinhar: 'direita',
              },
            ]}
          />
        ))}
      </Cartao>
    </Secao>
  );
}

type Ocorrencia = {
  id: string;
  category: CategoriaOcorrencia;
  description: string;
  place: string | null;
  status: StatusOcorrencia;
  created_at: string;
  resolved_at: string | null;
  cities: { name: string } | null;
};

function Ocorrencias() {
  const cidades = useCidadesLiberadas();
  const [lista, setLista] = useState<Ocorrencia[]>([]);
  const [cidade, setCidade] = useState<number | null>(null);
  const [categoria, setCategoria] = useState<CategoriaOcorrencia | null>(null);
  const [local, setLocal] = useState('');
  const [descricao, setDescricao] = useState('');
  const [tentou, setTentou] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from('ops_incidents')
      .select('id, category, description, place, status, created_at, resolved_at, cities(name)')
      .or(`status.neq.resolvido,resolved_at.gt.${new Date(Date.now() - 2 * 86400000).toISOString()}`)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) setErro(mensagemDeErro(error));
    else setLista((data as unknown as Ocorrencia[]) ?? []);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const falta = {
    cidade: cidade == null ? 'Escolha a cidade.' : null,
    categoria: categoria == null ? 'Escolha o tipo.' : null,
    descricao: descricao.trim().length < 3 ? 'Conte o que aconteceu.' : null,
  };

  async function registrar() {
    setTentou(true);
    if (falta.cidade || falta.categoria || falta.descricao || gravando) return;
    setGravando(true);
    setErro(null);
    const { error } = await supabase.from('ops_incidents').insert({
      city_id: cidade,
      category: categoria,
      place: local.trim() || null,
      description: descricao.trim(),
    });
    setGravando(false);
    if (error) return setErro(mensagemDeErro(error));
    setLocal('');
    setDescricao('');
    setCategoria(null);
    setTentou(false);
    void carregar();
  }

  async function mudarStatus(id: string, status: StatusOcorrencia) {
    const { error } = await supabase.from('ops_incidents').update({ status }).eq('id', id);
    if (error) setErro(mensagemDeErro(error));
    void carregar();
  }

  return (
    <Secao titulo="Ocorrências de rua" apoio="Bloqueios, áreas de risco, conflitos no embarque e falhas no app. Resolvidas somem depois de 2 dias.">
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      <Cartao>
        <Texto variante="labelM">Registrar ocorrência</Texto>
        <Opcoes<number>
          rotulo="Cidade"
          opcoes={cidades.map((c) => ({ valor: c.id, rotulo: c.name }))}
          valor={cidade}
          aoEscolher={setCidade}
        />
        {tentou && falta.cidade ? <Texto variante="bodyS" cor="danger">{falta.cidade}</Texto> : null}
        <Opcoes<CategoriaOcorrencia> rotulo="Tipo" opcoes={CATEGORIAS_DE_OCORRENCIA} valor={categoria} aoEscolher={setCategoria} />
        {tentou && falta.categoria ? <Texto variante="bodyS" cor="danger">{falta.categoria}</Texto> : null}
        <Campo tamanho="compacto" rotulo="Local (opcional)" value={local} onChangeText={setLocal} placeholder="Rua, bairro ou ponto de referência" maxLength={200} />
        <Campo tamanho="compacto"
          rotulo="O que aconteceu"
          value={descricao}
          onChangeText={setDescricao}
          multiline
          maxLength={1000}
          erro={tentou ? falta.descricao : null}
        />
        <View style={{ maxWidth: 270 }}>
          <Botao rotulo="Registrar ocorrência" onPress={() => void registrar()} carregando={gravando} />
        </View>
      </Cartao>

      {lista.length === 0 ? <Vazio texto="Nenhuma ocorrência aberta." /> : null}
      {lista.map((o) => (
        <Cartao key={o.id} tom={o.status === 'resolvido' ? 'bom' : o.category === 'area_risco' ? 'perigo' : 'atencao'}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s3, alignItems: 'center' }}>
            <Texto variante="labelM">{rotuloDe(CATEGORIAS_DE_OCORRENCIA, o.category)}</Texto>
            <Texto variante="bodyS" cor="textMuted">
              {o.cities?.name}
              {o.place ? ` · ${o.place}` : ''} · {formatarHorario(o.created_at)}
            </Texto>
          </View>
          <Texto variante="bodyM">{o.description}</Texto>
          <Opcoes<StatusOcorrencia>
            rotulo="Situação"
            opcoes={STATUS_DE_OCORRENCIA}
            valor={o.status}
            aoEscolher={(s) => void mudarStatus(o.id, s)}
          />
        </Cartao>
      ))}
    </Secao>
  );
}
