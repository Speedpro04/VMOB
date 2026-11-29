import { formatarHora, limparEndereco } from '@vmob/supabase';
import { Texto, tokens } from '@vmob/tema';
import { useState } from 'react';
import { View } from 'react-native';

import { Cartao, Grade, Indicador, Linha, Secao, Vazio } from '../components/blocos';
import { FiltroCidade } from '../components/FiltroCidade';
import { CORES_DO_MAPA, MapaAoVivo } from '../components/MapaAoVivo';
import { Painel } from '../components/Painel';
import { Aviso } from '../components/ui';
import { type MapaAoVivo as Dados, useFuncaoDoPainel } from '../lib/painel';

const TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;

function Legenda() {
  const itens = [
    { cor: CORES_DO_MAPA.livre, texto: 'Motorista livre' },
    { cor: CORES_DO_MAPA.em_corrida, texto: 'Motorista em corrida' },
    { cor: CORES_DO_MAPA.sem_sinal, texto: 'Sem sinal há 3 min (última posição)' },
    { cor: CORES_DO_MAPA.pedido, texto: 'Pedido esperando, com o tempo de espera' },
    { cor: CORES_DO_MAPA.rota, texto: 'Corrida em curso (tracejado: indo buscar)', linha: true },
  ];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s4 }}>
      {itens.map((i) => (
        <View key={i.texto} style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.space.s2 }}>
          <View style={i.linha ? { width: 18, height: 3, backgroundColor: i.cor } : { width: 12, height: 12, borderRadius: 6, backgroundColor: i.cor }} />
          <Texto variante="labelS" cor="textMuted">{i.texto}</Texto>
        </View>
      ))}
    </View>
  );
}

export default function TelaMapa() {
  const [cidade, setCidade] = useState<number | null>(null);
  const { dados, erro } = useFuncaoDoPainel<Dados>('painel_mapa', { p_city_id: cidade });
  const livres = dados?.motoristas.filter((m) => m.situacao === 'online').length ?? 0;
  const emCorrida = dados?.motoristas.filter((m) => m.situacao === 'em_corrida').length ?? 0;
  const semSinal = dados?.motoristas.filter((m) => m.situacao === 'sem_sinal').length ?? 0;

  return (
    <Painel titulo="Mapa ao vivo">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.s6, alignItems: 'flex-end' }}>
        <FiltroCidade valor={cidade} aoEscolher={setCidade} />
        {dados ? (
          <Texto variante="bodyS" cor="textMuted" style={{ marginLeft: 'auto' }}>
            Atualizado às {formatarHora(dados.agora)} · a cada 30 s
          </Texto>
        ) : null}
      </View>
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}

      <Grade>
        <Indicador rotulo="Livres" valor={livres} tom="bom" />
        <Indicador rotulo="Em corrida" valor={emCorrida} tom="info" />
        <Indicador rotulo="Sem sinal" valor={semSinal} tom={semSinal ? 'atencao' : 'neutro'} />
        <Indicador rotulo="Pedidos esperando" valor={dados?.pedidos.length ?? 0} tom={dados?.pedidos.length ? 'perigo' : 'neutro'} />
      </Grade>

      {TOKEN?.startsWith('pk.') ? (
        <>
          <MapaAoVivo token={TOKEN} dados={dados} />
          <Legenda />
        </>
      ) : (
        <Aviso tipo="erro" mensagem="Falta o token público da Mapbox (EXPO_PUBLIC_MAPBOX_TOKEN) no .env.local do painel." />
      )}

      <Secao titulo="Pedidos esperando" apoio="Do mais antigo ao mais novo.">
        {!dados || dados.pedidos.length === 0 ? <Vazio texto="Nenhum pedido esperando agora." /> : (
          <Cartao tom="perigo">
            {dados.pedidos.map((p) => (
              <Linha key={p.id} colunas={[{ conteudo: `${p.espera_min} min` }, { conteudo: p.cidade, peso: 2 }, { conteudo: limparEndereco(p.embarque) ?? '–', peso: 6 }]} />
            ))}
          </Cartao>
        )}
      </Secao>
    </Painel>
  );
}
