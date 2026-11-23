import { Botao, tokens } from '@vmob/tema';
import { StyleSheet, View } from 'react-native';

type NavegacaoCadastroProps = {
  aoVoltar: () => void;
  aoProsseguir: () => void;
  rotuloProsseguir?: string;
  carregando?: boolean;
  desativado?: boolean;
};

/**
 * Rodapé das partes do cadastro: Voltar (secundário) e Prosseguir (ação laranja),
 * lado a lado, com altura de 56px para quem está no carro.
 */
export function NavegacaoCadastro({
  aoVoltar,
  aoProsseguir,
  rotuloProsseguir = 'Prosseguir',
  carregando,
  desativado,
}: NavegacaoCadastroProps) {
  return (
    <View style={styles.linha}>
      <View style={styles.voltar}>
        <Botao variante="secundario" tamanho="motorista" rotulo="Voltar" onPress={aoVoltar} disabled={carregando} />
      </View>
      <View style={styles.prosseguir}>
        <Botao
          tamanho="motorista"
          rotulo={rotuloProsseguir}
          carregando={carregando}
          disabled={desativado}
          onPress={aoProsseguir}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    gap: tokens.space.s3,
  },
  voltar: {
    flex: 1,
  },
  prosseguir: {
    flex: 2,
  },
});
