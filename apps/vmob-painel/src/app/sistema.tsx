import { formatarHora, formatarHorario } from '@vmob/supabase';
import { Texto, tokens } from '@vmob/tema';
import { View } from 'react-native';

import { Cartao, Colunas, Etiqueta, Grade, Indicador, Linha, Secao } from '../components/blocos';
import { Painel } from '../components/Painel';
import { Aviso } from '../components/ui';
import { dataCurta, type Sistema, useFuncaoDoPainel } from '../lib/painel';

/** O clima é lido a cada 10 minutos; mais de 30 sem leitura quer dizer que a tarefa parou. */
const CLIMA_ATRASADO_MIN = 30;
/** LGPD, art. 19, II: a cópia completa dos dados sai em até 15 dias do pedido. */
const PRAZO_LGPD_DIAS = 15;

export default function TelaSistema() {
  const { dados, erro } = useFuncaoDoPainel<Sistema>('painel_sistema');
  return (
    <Painel titulo="Saúde do sistema">
      {dados ? (
        <Texto variante="bodyS" cor="textMuted">Atualizado às {formatarHora(dados.agora)} · a cada 30 s</Texto>
      ) : null}
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {dados ? <Conteudo s={dados} /> : null}
    </Painel>
  );
}

function Conteudo({ s }: { s: Sistema }) {
  const climaParado = s.clima.filter((c) => c.minutos == null || c.minutos > CLIMA_ATRASADO_MIN);
  const lgpdAtrasado = (s.privacidade.mais_antigo_dias ?? 0) >= PRAZO_LGPD_DIAS;
  const totais = s.crescimento.reduce(
    (t, d) => ({ p: t.p + d.passageiros, c: t.c + d.cadastros_motorista, a: t.a + d.aprovados }),
    { p: 0, c: 0, a: 0 },
  );

  return (
    <>
      <Secao titulo="Tarefas automáticas" apoio="O banco lê o clima a cada 10 minutos (tarifa de chuva) e encerra jornadas que passam do limite.">
        <Grade>
          <Indicador
            rotulo="Leitura do clima"
            valor={climaParado.length ? 'Atrasada' : 'Em dia'}
            detalhe={s.clima.map((c) => `${c.cidade}: ${c.minutos == null ? 'nunca' : `há ${c.minutos} min`}`).join(' · ')}
            tom={climaParado.length ? 'perigo' : 'bom'}
          />
          <Indicador
            rotulo="Jornadas encerradas pelo sistema"
            valor={s.jornada.encerradas_7d}
            detalhe={`Últimos 7 dias · ${s.jornada.pela_equipe_7d} pela equipe`}
            tom={s.jornada.encerradas_7d ? 'atencao' : 'neutro'}
          />
        </Grade>
        {climaParado.length ? (
          <Aviso tipo="erro" mensagem={`Sem leitura de clima há mais de ${CLIMA_ATRASADO_MIN} min em ${climaParado.map((c) => c.cidade).join(', ')}. A tarifa de chuva pode estar errada: confira a tarefa no Supabase (Integrations > Cron).`} />
        ) : null}
      </Secao>

      <Secao titulo="Privacidade (LGPD)" apoio={`Pedidos do titular feitos pelo app. A cópia completa dos dados tem prazo legal de ${PRAZO_LGPD_DIAS} dias (LGPD, art. 19). Quem atende é o encarregado (papel dpo).`}>
        <Grade>
          <Indicador
            rotulo="Pedidos abertos"
            valor={s.privacidade.abertos}
            detalhe={`${s.privacidade.copias_abertas} de cópia · ${s.privacidade.exclusoes_abertas} de exclusão`}
            tom={s.privacidade.abertos ? 'atencao' : 'bom'}
          />
          <Indicador
            rotulo="Mais antigo aberto"
            valor={s.privacidade.mais_antigo_dias == null ? '–' : `${s.privacidade.mais_antigo_dias} dias`}
            detalhe={lgpdAtrasado ? 'Passou do prazo legal' : 'Dentro do prazo'}
            tom={lgpdAtrasado ? 'perigo' : 'neutro'}
          />
        </Grade>
      </Secao>

      <Secao titulo="Crescimento" apoio="Últimos 14 dias.">
        <Grade>
          <Indicador rotulo="Novos passageiros" valor={totais.p} tom="info" />
          <Indicador rotulo="Cadastros de motorista enviados" valor={totais.c} />
          <Indicador rotulo="Motoristas aprovados" valor={totais.a} tom="bom" />
        </Grade>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6 }}>
          <Cartao style={{ flex: 1, minWidth: 360 }}>
            <Texto variante="labelM">Novos passageiros por dia</Texto>
            <Colunas altura={110} itens={s.crescimento.map((d) => ({ rotulo: dataCurta(d.dia).slice(0, 2), valor: d.passageiros }))} cor={tokens.color.claroInfo} />
          </Cartao>
          <Cartao style={{ flex: 1, minWidth: 360 }}>
            <Texto variante="labelM">Cadastros de motorista enviados por dia</Texto>
            <Colunas altura={110} itens={s.crescimento.map((d) => ({ rotulo: dataCurta(d.dia).slice(0, 2), valor: d.cadastros_motorista }))} />
          </Cartao>
        </View>
      </Secao>

      <Secao titulo="Auditoria" apoio="Registro encadeado de toda mudança no banco (ISO 27001). Os selos precisam ser exportados para guarda externa.">
        <Cartao>
          <Linha colunas={[{ conteudo: 'Registros nas últimas 24 h', peso: 3 }, { conteudo: s.auditoria.registros_24h, alinhar: 'direita' }]} />
          <Linha colunas={[{ conteudo: 'Último selo', peso: 3 }, { conteudo: s.auditoria.ultimo_selo ? formatarHorario(s.auditoria.ultimo_selo) : 'Nenhum ainda', alinhar: 'direita' }]} />
          <Linha
            colunas={[
              { conteudo: 'Selos sem exportar', peso: 3 },
              { conteudo: <Etiqueta texto={String(s.auditoria.selos_nao_exportados)} tom={s.auditoria.selos_nao_exportados ? 'atencao' : 'bom'} />, alinhar: 'direita' },
            ]}
          />
        </Cartao>
      </Secao>
    </>
  );
}
