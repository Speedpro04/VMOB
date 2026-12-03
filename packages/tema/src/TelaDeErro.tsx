import { View } from 'react-native';

import { Botao } from './Botao';
import { Tela } from './Tela';
import { Texto } from './Texto';
import { tokens } from './tokens';
import { TemaDoApp, type Zona } from './zona';

type TelaDeErroProps = {
  /** Zona da área central do app (clara no VMob, escura no VMob Driver). */
  centro: Zona;
  error: Error;
  retry: () => Promise<void>;
  /** Volta para a tela inicial do app. */
  aoVoltarAoInicio: () => void;
};

/**
 * Tela de erro do app (02/12/2026). Sem ela, um erro numa tela apagava o app inteiro e
 * sobrava só o fundo marinho. A mensagem técnica fica pequena, para a equipe saber o que houve.
 */
export function TelaDeErro({ centro, error, retry, aoVoltarAoInicio }: TelaDeErroProps) {
  return (
    <TemaDoApp centro={centro}>
      <Tela
        rodape={
          <>
            <Botao rotulo="Tentar de novo" onPress={() => void retry()} />
            <Botao variante="secundario" rotulo="Voltar ao início" onPress={aoVoltarAoInicio} />
          </>
        }
      >
        <View style={{ gap: tokens.space.s2 }}>
          <Texto variante="titleL" accessibilityRole="header">
            Algo deu errado nesta tela
          </Texto>
          <Texto variante="bodyM" cor="textMuted">
            Seus dados e sua corrida continuam salvos. Toque em "Tentar de novo". Se repetir, mande um print desta tela
            para o suporte.
          </Texto>
        </View>
        <Texto variante="bodyS" cor="textMuted" selectable>
          Detalhe: {error?.message || String(error)}
        </Texto>
      </Tela>
    </TemaDoApp>
  );
}
