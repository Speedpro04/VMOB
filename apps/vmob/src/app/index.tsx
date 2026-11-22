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
    <Tela rodape={<Botao rotulo="Entrar com meu celular" onPress={() => router.push('/entrar')} />}>
      <Logo style={{ alignSelf: 'center', marginTop: tokens.space.s8 }} />

      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Corrida com preço fechado no Vale do Paraíba
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Você vê o valor antes de confirmar e ele não muda no caminho.
        </Texto>
      </View>

      <View style={{ gap: tokens.space.s3 }}>
        <Texto variante="titleS">Onde a VMob roda</Texto>
        <ListaCidades estado={estado} aoTentarDeNovo={tentarDeNovo} />
      </View>
    </Tela>
  );
}
