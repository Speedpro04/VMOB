import { type ComponentRef, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Texto } from './Texto';
import { tokens } from './tokens';
import { usePaleta } from './zona';

export type MensagemNaTela = {
  id: string;
  texto: string;
  /** Mensagem de quem está com o app aberto: fica à direita. */
  minha: boolean;
  /** Hora já formatada, por exemplo 14:32. */
  hora: string;
};

type ConversaProps = {
  mensagens: MensagemNaTela[];
  /** Nome de quem está do outro lado, para o leitor de tela. */
  outroLado: string;
  vazio?: string;
};

/**
 * Lista de mensagens do chat da corrida. A diferença entre as suas e as do outro lado não fica
 * só na cor: as suas ficam à direita, com borda, e o leitor de tela diz quem mandou.
 */
export function Conversa({ mensagens, outroLado, vazio = 'Nenhuma mensagem ainda.' }: ConversaProps) {
  const p = usePaleta();
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);

  if (!mensagens.length) {
    return (
      <Texto variante="bodyM" cor="textMuted">
        {vazio}
      </Texto>
    );
  }

  return (
    <ScrollView
      ref={rolagem}
      style={styles.lista}
      contentContainerStyle={styles.conteudo}
      onContentSizeChange={() => rolagem.current?.scrollToEnd({ animated: false })}
      accessibilityLiveRegion="polite"
    >
      {mensagens.map((m) => (
        <View
          key={m.id}
          accessible
          accessibilityLabel={`${m.minha ? 'Você' : outroLado}, ${m.hora}: ${m.texto}`}
          style={[
            styles.balao,
            m.minha
              ? [styles.minha, { backgroundColor: p.surfaceRaised, borderColor: p.borderStrong }]
              : [styles.dele, { backgroundColor: p.surface, borderColor: p.border }],
          ]}
        >
          <Texto variante="bodyM">{m.texto}</Texto>
          <Texto variante="bodyS" cor="textMuted" style={m.minha ? styles.horaMinha : undefined}>
            {m.minha ? 'Você' : outroLado} · {m.hora}
          </Texto>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  lista: {
    maxHeight: 380,
  },
  conteudo: {
    gap: tokens.space.s2,
  },
  balao: {
    maxWidth: '85%',
    borderWidth: 1,
    borderRadius: tokens.radius.bloco,
    paddingHorizontal: tokens.space.s3,
    paddingVertical: tokens.space.s2,
    gap: tokens.space.s1,
  },
  minha: {
    alignSelf: 'flex-end',
  },
  dele: {
    alignSelf: 'flex-start',
  },
  horaMinha: {
    textAlign: 'right',
  },
});
