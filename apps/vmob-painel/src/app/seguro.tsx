import { formatarHora, formatarHorario, mensagemDeErro } from '@vmob/supabase';
import { Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

import { Cartao, Colunas, Etiqueta, Grade, Indicador, Linha, Secao, Vazio } from '../components/blocos';
import { FiltroCidade } from '../components/FiltroCidade';
import { Painel } from '../components/Painel';
import { Aviso, Botao } from '../components/ui';
import {
  dataCurta,
  decimal,
  type IntegracaoSeguro,
  rotuloDe,
  type Seguro,
  STATUS_DE_OCORRENCIA,
  useFuncaoDoPainel,
} from '../lib/painel';
import { supabase } from '../lib/supabase';

const PERIODOS: Record<Seguro['periodos'][number]['periodo'], string> = {
  hoje: 'Hoje',
  '7_dias': 'Últimos 7 dias',
  mes: 'Este mês',
};

/** O que o PRD 3.2 já decidiu e o que segue em aberto. Texto fixo, igual ao documento. */
function Apolice() {
  return (
    <Cartao tom="info">
      <Texto variante="labelM">Seguro por corrida (PRD 3.2)</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s2 }}>
        <Etiqueta texto="Seguradora: 88i" tom="bom" />
        <Etiqueta texto="Modalidade: pay-per-use" tom="bom" />
        <Etiqueta texto="Custo em 3 partes iguais: passageiro, motorista e empresa" tom="bom" />
      </View>
      <Texto variante="bodyS" cor="textMuted">
        Em aberto no PRD: valor por corrida, coberturas da apólice (inclusive o seguro APP da Lei 13.640/2018) e a
        integração com a 88i. Por isso esta aba mostra a base da cobrança (corridas, km e tempo rodado), sem valor em reais.
      </Texto>
    </Cartao>
  );
}

/** Estado da ligação com a 88i: fila de eventos por corrida e os erros de envio. */
function Integracao() {
  const { dados, erro, recarregar } = useFuncaoDoPainel<IntegracaoSeguro>('painel_integracao_seguro');
  const [reenviando, setReenviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  if (erro) return <Aviso tipo="erro" mensagem={erro} />;
  if (!dados) return null;
  const c = dados.ultimos_30_dias;

  async function reenviar() {
    setReenviando(true);
    const { data, error } = await supabase.rpc('seguro_reenviar_erros');
    setReenviando(false);
    setAviso(error ? mensagemDeErro(error) : `${data} ${data === 1 ? 'evento voltou' : 'eventos voltaram'} para a fila.`);
    void recarregar();
  }

  return (
    <Secao
      titulo="Integração com a 88i"
      apoio="Cada corrida gera eventos de início (embarque), fim e interrupção. Um robô envia à 88i quando a integração estiver ligada."
    >
      <Grade>
        <Indicador
          rotulo="Integração"
          valor={dados.ligada ? 'Ligada' : 'Desligada'}
          detalhe={dados.ligada ? `Ambiente: ${dados.ambiente === 'producao' ? 'produção' : 'teste (sandbox)'}` : 'Esperando a documentação e as credenciais da 88i'}
          tom={dados.ligada ? 'bom' : 'atencao'}
        />
        <Indicador
          rotulo="Corridas sem seguro emitido"
          valor={c.sem_integracao}
          detalhe="Eventos com a integração desligada, 30 dias"
          tom={c.sem_integracao ? 'atencao' : 'neutro'}
        />
        <Indicador rotulo="Enviados à 88i" valor={c.enviado} detalhe={`${c.pendente + c.enviando} na fila agora`} tom="bom" />
        <Indicador rotulo="Com erro" valor={c.erro} detalhe="Depois de 5 tentativas" tom={c.erro ? 'perigo' : 'neutro'} />
      </Grade>
      {aviso ? <Aviso tipo="info" mensagem={aviso} /> : null}
      {dados.erros.length ? (
        <Cartao tom="perigo">
          <Texto variante="labelM" cor="danger">Últimos erros de envio</Texto>
          {dados.erros.map((e) => (
            <Linha
              key={e.id}
              colunas={[
                { conteudo: formatarHorario(e.quando), peso: 2 },
                { conteudo: e.tipo, peso: 1 },
                { conteudo: `${e.tentativas} tentativas`, peso: 1 },
                { conteudo: e.erro ?? '–', peso: 5 },
              ]}
            />
          ))}
          <View style={{ maxWidth: 270 }}>
            <Botao rotulo="Tentar de novo" onPress={() => void reenviar()} carregando={reenviando} />
          </View>
        </Cartao>
      ) : null}
    </Secao>
  );
}

export default function TelaSeguro() {
  const [cidade, setCidade] = useState<number | null>(null);
  const { dados, erro } = useFuncaoDoPainel<Seguro>('painel_seguro', { p_city_id: cidade });

  return (
    <Painel titulo="Seguro">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6, alignItems: 'flex-end' }}>
        <FiltroCidade valor={cidade} aoEscolher={setCidade} />
        {dados ? (
          <Texto variante="bodyS" cor="textMuted" style={{ marginLeft: 'auto' }}>
            Atualizado às {formatarHora(dados.agora)} · a cada 30 s
          </Texto>
        ) : null}
      </View>
      <Apolice />
      <Integracao />
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {dados ? <Conteudo s={dados} /> : null}
    </Painel>
  );
}

function Conteudo({ s }: { s: Seguro }) {
  return (
    <>
      <Secao titulo="Em curso agora" apoio="Corridas que estariam cobertas neste momento.">
        <Grade>
          <Indicador rotulo="Com passageiro a bordo" valor={s.em_curso.com_passageiro} detalhe="Corrida iniciada" tom="info" />
          <Indicador rotulo="Motorista indo buscar" valor={s.em_curso.indo_buscar} detalhe="Aceita, ainda sem embarque" />
        </Grade>
      </Secao>

      <Secao titulo="Base da cobrança" apoio="Conta pela hora do embarque. Interrompidas: canceladas depois de começar, com passageiro a bordo.">
        <Cartao>
          <Linha
            cabecalho
            colunas={[
              { conteudo: 'Período', peso: 2 },
              { conteudo: 'Embarques', alinhar: 'direita' },
              { conteudo: 'Concluídas', alinhar: 'direita' },
              { conteudo: 'Interrompidas', alinhar: 'direita' },
              { conteudo: 'Km rodados', alinhar: 'direita' },
              { conteudo: 'Horas rodadas', alinhar: 'direita' },
            ]}
          />
          {s.periodos.map((p) => (
            <Linha
              key={p.periodo}
              colunas={[
                { conteudo: PERIODOS[p.periodo], peso: 2 },
                { conteudo: p.iniciadas, alinhar: 'direita' },
                { conteudo: p.concluidas, alinhar: 'direita' },
                { conteudo: p.interrompidas, alinhar: 'direita' },
                { conteudo: decimal(p.km), alinhar: 'direita' },
                { conteudo: decimal(p.horas_rodadas), alinhar: 'direita' },
              ]}
            />
          ))}
        </Cartao>
      </Secao>

      <Secao titulo="Corridas concluídas por dia" apoio="Últimos 30 dias.">
        <Cartao>
          <Colunas itens={s.por_dia.map((d) => ({ rotulo: dataCurta(d.dia).slice(0, 2), valor: d.concluidas }))} />
        </Cartao>
      </Secao>

      <Secao titulo="Por cidade, este mês">
        {s.por_cidade_mes.length === 0 ? <Vazio texto="Nenhuma corrida concluída neste mês." /> : (
          <Cartao>
            {s.por_cidade_mes.map((c) => (
              <Linha key={c.cidade} colunas={[{ conteudo: c.cidade, peso: 2 }, { conteudo: `${c.concluidas} corridas`, alinhar: 'direita' }, { conteudo: `${decimal(c.km)} km`, alinhar: 'direita' }]} />
            ))}
          </Cartao>
        )}
      </Secao>

      <Secao titulo="Sinistros" apoio="Ocorrências do tipo Acidente nos últimos 90 dias. Registre em Motoristas > Ocorrências de rua.">
        {s.sinistros.length === 0 ? <Vazio texto="Nenhum acidente registrado nos últimos 90 dias." /> : null}
        {s.sinistros.map((x) => (
          <Cartao key={x.id} tom={x.status === 'resolvido' ? 'bom' : 'perigo'}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s3, alignItems: 'center' }}>
              <Texto variante="labelM">{x.cidade}</Texto>
              <Texto variante="bodyS" cor="textMuted">
                {x.local ? `${x.local} · ` : ''}{formatarHorario(x.criado_em)}
              </Texto>
              <Etiqueta texto={rotuloDe(STATUS_DE_OCORRENCIA, x.status)} tom={x.status === 'resolvido' ? 'bom' : 'perigo'} />
            </View>
            <Texto variante="bodyM">{x.descricao}</Texto>
          </Cartao>
        ))}
      </Secao>
    </>
  );
}
