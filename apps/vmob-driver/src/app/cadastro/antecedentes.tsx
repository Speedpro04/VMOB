import { Botao, Tela, Texto, tokens } from '@vmob/tema';
import { router } from 'expo-router';
import { View } from 'react-native';

import { EnvioDocumento } from '../../components/EnvioDocumento';
import { useFicha } from '../../lib/ficha';

/** Parte 4: certidão negativa de antecedentes criminais (Lei 13.640/2018, PRD 13.1). */
export default function Antecedentes() {
  const { ficha, salvar } = useFicha();
  const enviado = !!ficha?.background_file;

  return (
    <Tela
      rodape={
        <Botao
          rotulo={enviado ? 'Concluir' : 'Voltar'}
          variante={enviado ? 'acao' : 'secundario'}
          tamanho="motorista"
          onPress={() => router.back()}
        />
      }
    >
      <View style={{ gap: tokens.space.s2, marginTop: tokens.space.s4 }}>
        <Texto variante="labelM" cor="textMuted">
          Parte 4 de 4
        </Texto>
        <Texto variante="titleL" accessibilityRole="header">
          Antecedentes
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Envie a certidão negativa de antecedentes criminais emitida em seu nome. A lei exige essa certidão para
          quem transporta passageiros por aplicativo.
        </Texto>
      </View>

      <EnvioDocumento
        rotulo="Certidão de antecedentes"
        ajuda="PDF da certidão ou foto legível do documento impresso."
        tipo="antecedentes"
        caminho={ficha?.background_file ?? null}
        aoEnviar={(caminho) => salvar({ background_file: caminho })}
      />
    </Tela>
  );
}
