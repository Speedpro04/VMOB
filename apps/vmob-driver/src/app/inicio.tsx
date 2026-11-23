import { Aviso, Botao, Tela, Texto, tokens } from '@vmob/tema';
import { type Href, Redirect } from 'expo-router';

// O gerador de rotas tipadas lista o índice da pasta como /cadastro/index; o endereço é /cadastro.
const CADASTRO = '/cadastro' as Href;
import { View } from 'react-native';

import { useFicha } from '../lib/ficha';

/** Depois do login: leva ao cadastro, mostra a análise ou o início do motorista aprovado. */
export default function Inicio() {
  const { usuarioId, carregando, erro, ficha, recarregar } = useFicha();

  if (carregando) return null;
  if (!usuarioId) return <Redirect href="/" />;

  if (erro) {
    return (
      <Tela>
        <Aviso tipo="erro" mensagem={erro} acao={{ rotulo: 'Tentar de novo', aoTocar: () => void recarregar() }} />
      </Tela>
    );
  }

  if (!ficha || ficha.status === 'draft' || ficha.status === 'rejected') return <Redirect href={CADASTRO} />;

  if (ficha.status === 'submitted') {
    return (
      <Tela
        rodape={<Botao tamanho="motorista" rotulo="Atualizar situação" onPress={() => void recarregar()} />}
      >
        <View style={{ gap: tokens.space.s2 }}>
          <Texto variante="titleL" accessibilityRole="header">
            Cadastro em análise
          </Texto>
          <Texto variante="bodyM" cor="textMuted">
            A equipe da VMob está conferindo seus documentos. A resposta aparece aqui no app. Se algo precisar de
            ajuste, você vai ver o motivo e poderá corrigir.
          </Texto>
        </View>
      </Tela>
    );
  }

  // Aprovado. A próxima etapa do app traz o botão Ficar online, a jornada e as corridas.
  return (
    <Tela>
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          Cadastro aprovado
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          Em breve, o botão Ficar online, a jornada e as corridas aparecem aqui.
        </Texto>
      </View>
    </Tela>
  );
}
