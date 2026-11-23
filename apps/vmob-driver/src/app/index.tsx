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
    <Tela rodape={<Botao rotulo="Entrar com meu e-mail" tamanho="motorista" onPress={() => router.push('/entrar')} />}>
      <Logo style={{ alignSelf: 'center', marginTop: tokens.space.s8 }} />

      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          VMob Driver
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          75% de cada corrida vai para você. Para sua segurança, são no máximo 12 horas online a cada 24
          horas, com 11 horas de descanso e folga depois de 6 dias trabalhados.
        </Texto>
      </View>

      <View style={{ gap: tokens.space.s3 }}>
        <Texto variante="titleS">Onde a VMob roda</Texto>
        <ListaCidades estado={estado} aoTentarDeNovo={tentarDeNovo} />
      </View>
    </Tela>
  );
}
