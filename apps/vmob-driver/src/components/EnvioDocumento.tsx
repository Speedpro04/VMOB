import { Aviso, Botao, Texto, tokens } from '@vmob/tema';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { type Arquivo, useFicha } from '../lib/ficha';

type EnvioDocumentoProps = {
  rotulo: string;
  ajuda: string;
  tipo: 'cnh' | 'crlv' | 'antecedentes';
  /** Caminho já salvo na ficha, se houver. */
  caminho: string | null;
  /** Grava o caminho na ficha. Devolve a mensagem de erro, se a gravação falhar. */
  aoEnviar: (caminho: string) => Promise<string | null>;
  /** Certidão costuma vir em PDF; a câmera não faz sentido aí. */
  permiteFoto?: boolean;
};

/** Envio de documento para o armazenamento privado, por foto ou por arquivo. */
export function EnvioDocumento({ rotulo, ajuda, tipo, caminho, aoEnviar, permiteFoto = true }: EnvioDocumentoProps) {
  const { enviarArquivo } = useFicha();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function subir(arquivo: Arquivo | null) {
    if (!arquivo) return;
    setEnviando(true);
    setErro(null);
    const r = await enviarArquivo(arquivo, tipo);
    setEnviando(false);
    if (r.erro) {
      setErro(r.erro);
      return;
    }
    if (r.caminho) {
      const falha = await aoEnviar(r.caminho);
      if (falha) setErro(falha);
    }
  }

  async function tirarFoto() {
    const permissao = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissao.granted) {
      setErro('Sem acesso à câmera. Libere nas configurações do celular ou escolha um arquivo.');
      return;
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled) return;
    const a = r.assets[0];
    await subir({ uri: a.uri, nome: a.fileName, tipo: a.mimeType });
  }

  async function escolherArquivo() {
    const r = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (r.canceled) return;
    const a = r.assets[0];
    await subir({ uri: a.uri, nome: a.name, tipo: a.mimeType });
  }

  const enviado = !!caminho;
  // No navegador a câmera vira seletor de arquivo; um botão basta.
  const mostrarFoto = permiteFoto && Platform.OS !== 'web';

  return (
    <View style={styles.caixa}>
      <View style={styles.topo}>
        <Texto variante="titleS">{rotulo}</Texto>
        <Texto variante="labelS" cor={enviado ? 'success' : 'textMuted'}>
          {enviado ? 'Enviado' : 'Pendente'}
        </Texto>
      </View>
      <Texto variante="bodyS" cor="textMuted">
        {ajuda}
      </Texto>
      {mostrarFoto ? (
        <Botao
          variante="secundario"
          tamanho="motorista"
          rotulo={enviado ? 'Tirar outra foto' : 'Tirar foto'}
          carregando={enviando}
          onPress={tirarFoto}
        />
      ) : null}
      <Botao
        variante="secundario"
        tamanho="motorista"
        rotulo={enviado ? 'Trocar arquivo' : 'Escolher arquivo'}
        carregando={enviando && !mostrarFoto}
        disabled={enviando}
        onPress={escolherArquivo}
      />
      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Fica dentro da seção do cadastro: separa por linha, sem card dentro de card.
  caixa: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.color.border,
    paddingTop: tokens.space.s4,
    gap: tokens.space.s3,
  },
  topo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
