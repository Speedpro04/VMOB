import { dataParaIso, formatarData, isoParaData, soDigitos } from '@vmob/supabase';
import { Aviso, Campo, Marcar, Opcoes, Tela, Texto, tokens } from '@vmob/tema';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EnvioDocumento } from '../../components/EnvioDocumento';
import { NavegacaoCadastro } from '../../components/NavegacaoCadastro';
import { useFicha } from '../../lib/ficha';

/** Categorias aceitas pela Lei 13.640/2018 para transporte de passageiro em carro (PRD 13.1). */
const CATEGORIAS = ['B', 'AB', 'C', 'AC', 'D', 'AD', 'E', 'AE'].map((c) => ({ valor: c, rotulo: c }));

function hojeIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Parte 2: dados e foto da CNH. */
export default function Cnh() {
  const { ficha, salvar } = useFicha();

  const [numero, setNumero] = useState(ficha?.cnh_number ?? '');
  const [categoria, setCategoria] = useState<string | null>(ficha?.cnh_category ?? null);
  const [validade, setValidade] = useState(isoParaData(ficha?.cnh_expires_on));
  const [ear, setEar] = useState(ficha?.cnh_paid_activity ?? false);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const validadeIso = dataParaIso(validade);
  const erros = {
    numero: soDigitos(numero).length !== 11 ? 'O número de registro da CNH tem 11 dígitos.' : null,
    categoria: !categoria ? 'Escolha a categoria da CNH.' : null,
    validade: !validadeIso
      ? 'Digite a validade no formato DD/MM/AAAA.'
      : validadeIso < hojeIso()
        ? 'A CNH está vencida. Renove antes de enviar o cadastro.'
        : null,
    ear: !ear ? 'Para dirigir pela VMob, a CNH precisa ter a observação EAR.' : null,
    foto: !ficha?.cnh_file ? 'Envie a foto da CNH.' : null,
  };
  const valido = !Object.values(erros).some(Boolean);

  async function salvarCnh() {
    setTentou(true);
    if (!valido) return;
    setSalvando(true);
    setErro(null);
    const falha = await salvar({
      cnh_number: soDigitos(numero),
      cnh_category: categoria,
      cnh_expires_on: validadeIso,
      cnh_paid_activity: ear,
    });
    setSalvando(false);
    if (falha) setErro(falha);
    else router.push('/cadastro/veiculo');
  }

  return (
    <Tela
      rodape={
        <NavegacaoCadastro
          aoVoltar={() => router.navigate('/cadastro/dados')}
          aoProsseguir={salvarCnh}
          carregando={salvando}
        />
      }
    >
      <View style={{ gap: tokens.space.s2, marginTop: tokens.space.s4 }}>
        <Texto variante="labelM" cor="textMuted">
          Parte 2 de 4
        </Texto>
        <Texto variante="titleL" accessibilityRole="header">
          CNH
        </Texto>
      </View>

      <Campo
        rotulo="Número de registro"
        ajuda="Os 11 números do campo nº de registro da CNH."
        placeholder="00000000000"
        keyboardType="number-pad"
        tamanho="motorista"
        maxLength={11}
        value={numero}
        onChangeText={(t) => setNumero(soDigitos(t).slice(0, 11))}
        erro={tentou ? erros.numero : null}
      />

      <View style={{ gap: tokens.space.s2 }}>
        <Opcoes rotulo="Categoria" tamanho="motorista" opcoes={CATEGORIAS} valor={categoria} aoEscolher={setCategoria} />
        {tentou && erros.categoria ? (
          <Texto variante="bodyS" cor="danger">
            Erro: {erros.categoria}
          </Texto>
        ) : null}
      </View>

      <Campo
        rotulo="Validade"
        placeholder="DD/MM/AAAA"
        keyboardType="number-pad"
        tamanho="motorista"
        value={validade}
        onChangeText={(t) => setValidade(formatarData(t))}
        erro={tentou ? erros.validade : null}
      />

      <View style={{ gap: tokens.space.s1 }}>
        <Marcar
          rotulo="Minha CNH tem a observação EAR"
          ajuda="EAR quer dizer que você exerce atividade remunerada. Ela aparece no campo de observações da CNH."
          marcado={ear}
          aoMudar={setEar}
        />
        {tentou && erros.ear ? (
          <Texto variante="bodyS" cor="danger">
            Erro: {erros.ear}
          </Texto>
        ) : null}
      </View>

      <EnvioDocumento
        rotulo="Foto da CNH"
        ajuda="Foto da CNH aberta, com todos os dados legíveis, ou o PDF da CNH digital."
        tipo="cnh"
        caminho={ficha?.cnh_file ?? null}
        aoEnviar={(caminho) => salvar({ cnh_file: caminho })}
      />
      {tentou && erros.foto ? (
        <Texto variante="bodyS" cor="danger">
          Erro: {erros.foto}
        </Texto>
      ) : null}

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}
