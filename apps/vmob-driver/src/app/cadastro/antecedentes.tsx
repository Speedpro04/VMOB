import { Aviso, Tela, Texto, tokens } from '@vmob/tema';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EnvioDocumento } from '../../components/EnvioDocumento';
import { NavegacaoCadastro } from '../../components/NavegacaoCadastro';
import { type Secao, secaoCompleta, useFicha } from '../../lib/ficha';

const NOMES: Record<Secao, string> = {
  dados: 'Seus dados',
  cnh: 'CNH',
  veiculo: 'Veículo',
  antecedentes: 'Antecedentes',
};

/**
 * Parte 4: certidão negativa de antecedentes criminais (Lei 13.640/2018, PRD 13.1).
 * Última etapa: o botão laranja envia o cadastro para a análise da equipe.
 */
export default function Antecedentes() {
  const { ficha, salvar, enviar } = useFicha();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const faltam = (Object.keys(NOMES) as Secao[]).filter((s) => !secaoCompleta(ficha, s));

  async function enviarParaAnalise() {
    if (faltam.length > 0) {
      setErro(`Falta completar: ${faltam.map((s) => NOMES[s]).join(', ')}.`);
      return;
    }
    setEnviando(true);
    setErro(null);
    const falha = await enviar();
    setEnviando(false);
    if (falha) setErro(falha);
    else router.replace('/inicio');
  }

  return (
    <Tela
      rodape={
        <NavegacaoCadastro
          aoVoltar={() => router.navigate('/cadastro/veiculo')}
          aoProsseguir={enviarParaAnalise}
          rotuloProsseguir="Enviar para análise"
          carregando={enviando}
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

      <Texto variante="bodyS" cor="textMuted">
        Depois do envio, a equipe da VMob confere seus documentos. A prefeitura da sua cidade pode pedir documentos a
        mais; se for o caso, avisamos antes da aprovação.
      </Texto>

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}
