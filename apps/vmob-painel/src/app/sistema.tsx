import { formatarHora, formatarHorario, mensagemDeErro } from '@vmob/supabase';
import { Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

import { Cartao, Colunas, Etiqueta, Grade, Indicador, Linha, Secao } from '../components/blocos';
import { Painel } from '../components/Painel';
import { Aviso, Botao } from '../components/ui';
import { dataCurta, haQuanto, type IntegracaoPagamento, type Sistema, useFuncaoDoPainel } from '../lib/painel';
import { supabase } from '../lib/supabase';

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
      <Pagamento />
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {dados ? <Conteudo s={dados} /> : null}
    </Painel>
  );
}

/** Recusas do Pay (contrato, seção 9) em português. Código novo aparece como veio. */
const RECUSAS: Record<string, string> = {
  driver_cancel_with_fee: 'Taxa em corrida cancelada pelo motorista',
  driver_required: 'Taxa sem motorista na corrida',
  fare_mismatch: 'Valor final diferente do combinado',
  fee_exceeds_fare: 'Taxa maior que o valor da corrida',
  fee_without_payment: 'Taxa sem o Pix pago',
  payment_not_held: 'Corrida concluída sem o Pix pago',
  ride_closed: 'A corrida já estava fechada no Pay',
  ride_not_found: 'A corrida nunca chegou ao Pay',
};

function motivoDoPay(envio: string | null, http: number | null, erro: string | null): string {
  if (envio === 'feito') return 'Fechada no Pay, falta a confirmação';
  if (envio === 'pendente' || envio === 'enviando') return http || erro ? 'Pay sem resposta, tentando de novo sozinho' : 'Na fila de envio';
  if (erro && RECUSAS[erro]) return RECUSAS[erro];
  if (http && http >= 400 && http < 500) return `Recusado pelo Pay: ${erro ?? http}`;
  return envio === 'erro' ? 'Pay sem resposta por 24 horas' : 'Sem envio na fila';
}

/**
 * Dinheiro parado entre a VMob e o Pay: corrida encerrada que o Pay ainda não fechou, com o Pix do
 * passageiro guardado. Mostra o estado, sem valores.
 */
function Pagamento() {
  const { dados, erro, recarregar } = useFuncaoDoPainel<IntegracaoPagamento>('painel_integracao_pagamento');
  const [reenviando, setReenviando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'info' | 'erro'; mensagem: string } | null>(null);
  if (erro) return <Aviso tipo="erro" mensagem={`Pagamento: ${erro}`} />;
  if (!dados) return null;

  const paradas = dados.paradas ?? [];
  const total = dados.total_paradas ?? paradas.length;
  const recusados = dados.erros.filter((e) => !paradas.some((p) => p.corrida === e.corrida));
  const linhas = [
    ...paradas.map((p) => ({
      chave: p.corrida,
      quando: p.encerrada_em,
      corrida: p.corrida,
      situacao: `${p.situacao === 'completed' ? 'Concluída' : 'Cancelada'}, ${p.forma === 'pix' ? 'Pix' : 'dinheiro'}`,
      motivo: motivoDoPay(p.envio, p.http, p.erro),
    })),
    ...recusados.map((e) => ({
      chave: `fila-${e.id}`,
      quando: e.quando,
      corrida: e.corrida,
      situacao: e.operacao === 'complete' ? 'Concluída' : 'Cancelada',
      motivo: motivoDoPay('erro', e.http, e.erro),
    })),
  ];
  const comErro = dados.erros.length > 0;

  async function reenviar() {
    setReenviando(true);
    const { data, error } = await supabase.rpc('pay_reenviar_erros');
    setReenviando(false);
    if (error) {
      setAviso({ tipo: 'erro', mensagem: error.code === '42501' ? 'Só quem é ops ou admin pode reenviar ao Pay.' : mensagemDeErro(error) });
    } else {
      setAviso({ tipo: 'info', mensagem: `${data} ${data === 1 ? 'fechamento voltou' : 'fechamentos voltaram'} para a fila. O envio sai em até 1 minuto.` });
    }
    void recarregar();
  }

  return (
    <Secao
      titulo="Pagamento pelo VMob Pay"
      apoio="Quando uma corrida encerra, o Pay fecha o dinheiro em cerca de 1 minuto: divide o valor ou devolve o Pix. O que ficar parado aparece aqui."
    >
      <Grade>
        <Indicador
          rotulo="Pagamento"
          valor={dados.ligada ? 'Ligado' : 'Desligado'}
          detalhe={dados.ligada ? (dados.so_piloto ? 'Só nas contas de teste' : 'Para todas as contas') : 'As corridas seguem sem o Pay'}
          tom={dados.ligada ? 'bom' : 'atencao'}
        />
        <Indicador
          rotulo="Corridas com o dinheiro parado"
          valor={total}
          detalhe="Encerradas há mais de 10 min"
          tom={total ? 'perigo' : 'bom'}
        />
        <Indicador
          rotulo="Fechamentos recusados"
          valor={dados.fila_30_dias.erro}
          detalhe={`30 dias · ${dados.fila_30_dias.feito} fechados`}
          tom={dados.fila_30_dias.erro ? 'perigo' : 'neutro'}
        />
        <Indicador rotulo="Último aviso do Pay" valor={haQuanto(dados.ultimo_aviso)} detalhe={`${dados.aguardando_pagamento} esperando o Pix agora`} />
      </Grade>
      {aviso ? <Aviso tipo={aviso.tipo} mensagem={aviso.mensagem} /> : null}
      {linhas.length ? (
        <Cartao tom="perigo">
          <Linha
            cabecalho
            colunas={[
              { conteudo: 'Encerrada em', peso: 2 },
              { conteudo: 'Corrida', peso: 4 },
              { conteudo: 'Situação', peso: 2 },
              { conteudo: 'Motivo', peso: 4 },
            ]}
          />
          {linhas.map((l) => (
            <Linha
              key={l.chave}
              colunas={[
                { conteudo: formatarHorario(l.quando), peso: 2 },
                { conteudo: l.corrida, peso: 4 },
                { conteudo: l.situacao, peso: 2 },
                { conteudo: l.motivo, peso: 4 },
              ]}
            />
          ))}
          {total > paradas.length ? (
            <Texto variante="bodyS" cor="textMuted">Mostrando as {paradas.length} mais recentes de {total}.</Texto>
          ) : null}
          {comErro ? (
            <>
              <Texto variante="bodyS" cor="textMuted">
                Tentar de novo resolve quando o Pay ficou fora do ar. Se voltar com o mesmo motivo, o conserto é técnico.
              </Texto>
              <View style={{ maxWidth: 270 }}>
                <Botao rotulo="Tentar de novo" onPress={() => void reenviar()} carregando={reenviando} />
              </View>
            </>
          ) : null}
        </Cartao>
      ) : null}
    </Secao>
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
