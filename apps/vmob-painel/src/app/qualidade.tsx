import { formatarHora } from '@vmob/supabase';
import { Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

import { Barras, Cartao, Grade, Indicador, Linha, Secao, Vazio } from '../components/blocos';
import { FiltroCidade } from '../components/FiltroCidade';
import { Painel } from '../components/Painel';
import { Aviso } from '../components/ui';
import { decimal, type Qualidade, useFuncaoDoPainel } from '../lib/painel';

/** Média abaixo de 4,6 é o primeiro degrau da escada de conduta: orientação (PRD 8.3). */
const LIMITE_ORIENTACAO = 4.6;

export default function TelaQualidade() {
  const [cidade, setCidade] = useState<number | null>(null);
  const { dados, erro } = useFuncaoDoPainel<Qualidade>('painel_qualidade', { p_city_id: cidade });

  return (
    <Painel titulo="Qualidade">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6, alignItems: 'flex-end' }}>
        <FiltroCidade valor={cidade} aoEscolher={setCidade} />
        {dados ? (
          <Texto variante="bodyS" cor="textMuted" style={{ marginLeft: 'auto' }}>
            Atualizado às {formatarHora(dados.agora)} · a cada 30 s
          </Texto>
        ) : null}
      </View>
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {dados ? <Conteudo q={dados} /> : null}
    </Painel>
  );
}

function Conteudo({ q }: { q: Qualidade }) {
  const media = q.resumo.media_motoristas_30d;
  const total5 = q.estrelas.reduce((s, e) => s + e.total, 0);
  return (
    <>
      <Secao titulo="Notas dos últimos 30 dias">
        <Grade>
          <Indicador
            rotulo="Nota média dos motoristas"
            valor={decimal(media, 2)}
            detalhe={`${q.resumo.avaliacoes_motoristas_30d} avaliações de passageiros`}
            tom={media == null ? 'neutro' : media < LIMITE_ORIENTACAO ? 'perigo' : 'bom'}
          />
          <Indicador
            rotulo="Nota média dos passageiros"
            valor={decimal(q.resumo.media_passageiros_30d, 2)}
            detalhe={`${q.resumo.avaliacoes_passageiros_30d} avaliações de motoristas`}
          />
          <Indicador rotulo="Média geral dos motoristas" valor={decimal(q.resumo.media_motoristas_geral, 2)} detalhe="Desde o início" />
        </Grade>
      </Secao>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6 }}>
        <View style={{ flex: 1, minWidth: 360 }}>
          <Secao titulo="Estrelas dadas aos motoristas" apoio="Últimos 30 dias.">
            <Cartao>
              {total5 === 0 ? <Vazio texto="Nenhuma avaliação no período." /> : (
                <Barras
                  itens={q.estrelas.map((e) => ({
                    rotulo: `${e.estrelas} ${e.estrelas === 1 ? 'estrela' : 'estrelas'}`,
                    valor: e.total,
                    detalhe: `${e.total} (${Math.round((e.total / total5) * 100)}%)`,
                  }))}
                />
              )}
            </Cartao>
          </Secao>
        </View>
        <View style={{ flex: 1, minWidth: 360 }}>
          <Secao titulo="Motivos mais citados" apoio="Marcados pelos passageiros nas notas baixas.">
            <Cartao>
              {q.motivos.length === 0 ? <Vazio texto="Nenhum motivo marcado no período." /> : (
                <Barras itens={q.motivos.map((m) => ({ rotulo: m.motivo, valor: m.total }))} cor={tokens.color.claroDanger} />
              )}
            </Cartao>
          </Secao>
        </View>
      </View>

      <Secao
        titulo="Abaixo de 4,6"
        apoio="Média geral abaixo de 4,6 é o primeiro degrau da escada de conduta: orientação (PRD 8.3). Poucas avaliações pesam muito: olhe o total antes de agir."
      >
        {q.abaixo_de_4_6.length === 0 ? <Vazio texto="Nenhum motorista abaixo de 4,6." /> : (
          <Cartao tom="atencao">
            {q.abaixo_de_4_6.map((m) => (
              <Linha key={m.id} colunas={[{ conteudo: m.nome ?? 'Sem nome', peso: 3 }, { conteudo: `nota ${decimal(m.media, 2)}`, alinhar: 'direita' }, { conteudo: `${m.total} avaliações`, alinhar: 'direita' }]} />
            ))}
          </Cartao>
        )}
      </Secao>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6 }}>
        <View style={{ flex: 1, minWidth: 360 }}>
          <Secao titulo="Destaques do mês" apoio="Maiores notas nos últimos 30 dias.">
            {q.destaques.length === 0 ? <Vazio texto="Sem avaliações no período." /> : (
              <Cartao tom="bom">
                {q.destaques.map((m, i) => (
                  <Linha key={m.id} colunas={[{ conteudo: `${i + 1}º` }, { conteudo: m.nome ?? 'Sem nome', peso: 4 }, { conteudo: decimal(m.media, 2), alinhar: 'direita' }, { conteudo: `${m.total} aval.`, alinhar: 'direita' }]} />
                ))}
              </Cartao>
            )}
          </Secao>
        </View>
        <View style={{ flex: 1, minWidth: 360 }}>
          <Secao titulo="Nota por cidade" apoio="Motoristas, últimos 30 dias.">
            {q.por_cidade.length === 0 ? <Vazio texto="Sem avaliações no período." /> : (
              <Cartao>
                {q.por_cidade.map((c) => (
                  <Linha key={c.cidade} colunas={[{ conteudo: c.cidade, peso: 3 }, { conteudo: decimal(c.media, 2), alinhar: 'direita' }, { conteudo: `${c.total} aval.`, alinhar: 'direita' }]} />
                ))}
              </Cartao>
            )}
          </Secao>
        </View>
      </View>
    </>
  );
}
