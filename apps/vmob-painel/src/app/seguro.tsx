import { formatarHora, formatarHorario } from '@vmob/supabase';
import { Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

import { Cartao, Colunas, Etiqueta, Grade, Indicador, Linha, Secao, Vazio } from '../components/blocos';
import { FiltroCidade } from '../components/FiltroCidade';
import { Painel } from '../components/Painel';
import { Aviso } from '../components/ui';
import { dataCurta, decimal, rotuloDe, type Seguro, STATUS_DE_OCORRENCIA, useFuncaoDoPainel } from '../lib/painel';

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
