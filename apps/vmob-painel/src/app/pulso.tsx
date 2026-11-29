import { formatarHora, limparEndereco } from '@vmob/supabase';
import { Opcoes, Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

import { Cartao, Grade, Indicador, Linha, Secao, Vazio } from '../components/blocos';
import { FiltroCidade } from '../components/FiltroCidade';
import { Painel } from '../components/Painel';
import { Aviso } from '../components/ui';
import { percentual, type Pulso, useFuncaoDoPainel } from '../lib/painel';

/** Opções do tempo-limite da fila. O PRD não fixa esse número: fica a critério da operação. */
const LIMITES = [3, 5, 10, 15];

function segundosEmTexto(s: number | null): string {
  if (s == null) return '–';
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

export default function TelaPulso() {
  const [cidade, setCidade] = useState<number | null>(null);
  const [limite, setLimite] = useState(5);
  const { dados, erro } = useFuncaoDoPainel<Pulso>('painel_pulso', { p_city_id: cidade, p_limite_min: limite });

  return (
    <Painel titulo="Pulso da rua">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6, alignItems: 'flex-end' }}>
        <FiltroCidade valor={cidade} aoEscolher={setCidade} />
        <Opcoes<number>
          rotulo="Limite da fila"
          opcoes={LIMITES.map((m) => ({ valor: m, rotulo: `${m} min` }))}
          valor={limite}
          aoEscolher={setLimite}
        />
        {dados ? (
          <Texto variante="bodyS" cor="textMuted" style={{ marginLeft: 'auto' }}>
            Atualizado às {formatarHora(dados.agora)} · a cada 30 s
          </Texto>
        ) : null}
      </View>

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
      {dados ? <Conteudo p={dados} /> : null}
    </Painel>
  );
}

function Conteudo({ p }: { p: Pulso }) {
  const canceladas = p.hoje.canceladas_motorista + p.hoje.canceladas_passageiro + p.hoje.canceladas_outras;
  const alertas = p.fila_excedida.length + p.surtos.length;

  return (
    <>
      <Secao titulo="Alertas" apoio={alertas ? undefined : 'Nenhum alerta agora.'}>
        {p.fila_excedida.length ? (
          <Cartao tom="perigo">
            <Texto variante="labelM" cor="danger">
              Fila de espera excedida: {p.fila_excedida.length} {p.fila_excedida.length === 1 ? 'pedido' : 'pedidos'} há mais de {p.limite_min} min sem motorista
            </Texto>
            {p.fila_excedida.map((f) => (
              <Linha
                key={f.id}
                colunas={[
                  { conteudo: `${f.espera_min} min`, peso: 1 },
                  { conteudo: f.cidade, peso: 2 },
                  { conteudo: limparEndereco(f.embarque) ?? 'Embarque sem endereço', peso: 5 },
                ]}
              />
            ))}
          </Cartao>
        ) : null}
        {p.surtos.map((s) => (
          <Cartao key={s.cidade} tom="atencao">
            <Texto variante="labelM" cor="warning">Demanda acima da oferta em {s.cidade}</Texto>
            <Texto variante="bodyM">
              {s.aguardando} {s.aguardando === 1 ? 'pedido esperando' : 'pedidos esperando'} e {s.ociosos}{' '}
              {s.ociosos === 1 ? 'motorista livre' : 'motoristas livres'}.
            </Texto>
          </Cartao>
        ))}
      </Secao>

      <Secao titulo="Agora na rua" apoio={`${p.frota.aprovados} motoristas aprovados nesta seleção.`}>
        <Grade>
          <Indicador rotulo="Motoristas online" valor={p.frota.online} detalhe={p.frota.sem_sinal ? `${p.frota.sem_sinal} sem sinal de GPS há 3 min` : 'Todos com sinal'} tom={p.frota.sem_sinal ? 'atencao' : 'neutro'} />
          <Indicador rotulo="Em corrida" valor={p.frota.em_corrida} detalhe="Indo buscar ou levando" tom="info" />
          <Indicador rotulo="Livres" valor={p.frota.ociosos} detalhe="Online, prontos para aceitar" tom="bom" />
          <Indicador
            rotulo="Pedidos aguardando aceite"
            valor={p.hoje.aguardando}
            detalhe={p.hoje.aguardando > p.frota.ociosos ? 'Mais pedidos que motoristas livres' : 'Oferta dá conta'}
            tom={p.hoje.aguardando > p.frota.ociosos ? 'perigo' : 'neutro'}
          />
        </Grade>
        <Texto variante="bodyS" cor="textMuted">
          De folga hoje: {p.frota.folga} · Em descanso obrigatório: {p.frota.descanso}
        </Texto>
      </Secao>

      <Secao titulo="Hoje" apoio="Desde a meia-noite, no horário de São Paulo.">
        <Grade>
          <Indicador rotulo="Corridas concluídas" valor={p.hoje.concluidas} detalhe={`${p.hoje.pedidas} pedidas, ${p.hoje.andamento} em andamento`} tom="bom" />
          <Indicador
            rotulo="Canceladas pelo passageiro"
            valor={p.hoje.canceladas_passageiro}
            detalhe={`${percentual(p.hoje.canceladas_passageiro, p.hoje.pedidas)} dos pedidos`}
          />
          <Indicador
            rotulo="Canceladas pelo motorista"
            valor={p.hoje.canceladas_motorista}
            detalhe={`${percentual(p.hoje.canceladas_motorista, p.hoje.pedidas)} dos pedidos`}
            tom={p.hoje.canceladas_motorista ? 'atencao' : 'neutro'}
          />
          <Indicador rotulo="Tempo médio de aceite" valor={segundosEmTexto(p.hoje.aceite_medio_seg)} detalhe="Do pedido ao aceite" />
        </Grade>
        {p.hoje.canceladas_outras ? (
          <Texto variante="bodyS" cor="textMuted">Outras {p.hoje.canceladas_outras} canceladas sem origem registrada ({canceladas} no total).</Texto>
        ) : null}
        {p.hoje.pedidas === 0 ? <Vazio texto="Nenhum pedido hoje nesta seleção." /> : null}
      </Secao>
    </>
  );
}
