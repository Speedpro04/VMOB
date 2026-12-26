import { temSessaoGuardada, useCidades, useSessao } from '@vmob/supabase';
import { Botao, ListaCidades, Tela, TelaCarregando, Texto, tokens } from '@vmob/tema';
import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { supabase } from '../lib/supabase';

export default function BoasVindas() {
  const sessao = useSessao(supabase);
  const { estado, tentarDeNovo } = useCidades(supabase);

  // Quem já entrou vai para o início, sem ver as boas-vindas nem o cabeçalho sumir no caminho.
  if (sessao || (sessao === undefined && temSessaoGuardada())) {
    return (
      <>
        {sessao ? <Redirect href="/inicio" /> : null}
        <TelaCarregando />
      </>
    );
  }

  return (
    <Tela rodape={<Botao rotulo="Entrar ou criar conta" onPress={() => router.push('/entrar')} />}>
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          A mobilidade urbana do Vale do Paraíba
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Feita para quem vive e trabalha nas cidades do Vale.
        </Texto>
      </View>

      <View style={{ gap: tokens.space.s3 }}>
        <Texto variante="titleS">Onde a VMob roda</Texto>
        <ListaCidades estado={estado} aoTentarDeNovo={tentarDeNovo} />
      </View>
    </Tela>
  );
}
