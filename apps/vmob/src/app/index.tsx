import { useCidades, useSessao } from '@vmob/supabase';
import { Botao, ListaCidades, Logo, Tela, Texto, tokens } from '@vmob/tema';
import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { supabase } from '../lib/supabase';

export default function BoasVindas() {
  const sessao = useSessao(supabase);
  const { estado, tentarDeNovo } = useCidades(supabase);

  if (sessao) return <Redirect href="/inicio" />;

  return (
    <Tela rodape={<Botao rotulo="Entrar com meu e-mail" onPress={() => router.push('/entrar')} />}>
      <Logo style={{ alignSelf: 'center', marginTop: tokens.space.s8 }} />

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
