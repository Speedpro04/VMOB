import { useSessao } from '@vmob/supabase';
import { Botao, Tela, Texto, tokens } from '@vmob/tema';
import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { supabase } from '../lib/supabase';

/**
 * Tela provisória depois do login. A próxima etapa troca por mapa, botão Ficar online e jornada.
 */
export default function Inicio() {
  const sessao = useSessao(supabase);

  if (sessao === undefined) return null;
  if (sessao === null) return <Redirect href="/" />;

  return (
    <Tela rodape={<Botao variante="secundario" rotulo="Sair" tamanho={'motorista'} onPress={() => supabase.auth.signOut()} />}>
      <View style={{ gap: tokens.space.s2, marginTop: tokens.space.s8 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Você entrou
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Em breve, o mapa e o botão Ficar online aparecem aqui.
        </Texto>
      </View>
    </Tela>
  );
}
