import { normalizarPlaca, placaValida, soDigitos } from '@vmob/supabase';
import { Aviso, Campo, Marcar, Tela, Texto, tokens } from '@vmob/tema';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EnvioDocumento } from '../../components/EnvioDocumento';
import { NavegacaoCadastro } from '../../components/NavegacaoCadastro';
import { anoMinimoDoVeiculo, IDADE_MAXIMA_DO_VEICULO as IDADE_MAXIMA, Requisitos } from '../../components/Requisitos';
import { useFicha } from '../../lib/ficha';

/** Parte 3: dados do veículo e CRLV. Até 15 anos de uso, ar-condicionado e 4 portas (24/11/2026). */
export default function Veiculo() {
  const { ficha, salvar } = useFicha();

  const [placa, setPlaca] = useState(ficha?.vehicle_plate ?? '');
  const [modelo, setModelo] = useState(ficha?.vehicle_model ?? '');
  const [cor, setCor] = useState(ficha?.vehicle_color ?? '');
  const [ano, setAno] = useState(ficha?.vehicle_year ? String(ficha.vehicle_year) : '');
  const [ar, setAr] = useState(ficha?.vehicle_has_ac ?? false);
  const [portas, setPortas] = useState(ficha?.vehicle_four_doors ?? false);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const anoNumero = Number(ano);
  const anoMaximo = new Date().getFullYear() + 1;
  const anoMinimo = anoMinimoDoVeiculo();
  const erros = {
    placa: !placaValida(placa) ? 'Placa inválida. Use o formato ABC1D23 ou ABC1234.' : null,
    modelo: modelo.trim().length < 2 ? 'Digite a marca e o modelo, por exemplo Chevrolet Onix.' : null,
    cor: cor.trim().length < 3 ? 'Digite a cor do veículo.' : null,
    ano:
      ano.length !== 4 || anoNumero < 1980 || anoNumero > anoMaximo
        ? 'Digite o ano do modelo com 4 números.'
        : anoNumero < anoMinimo
          ? `O carro pode ter no máximo ${IDADE_MAXIMA} anos de uso: ano do modelo ${anoMinimo} ou mais novo.`
          : null,
    ar: !ar ? 'Para dirigir pela VMob, o carro precisa ter ar-condicionado funcionando.' : null,
    portas: !portas ? 'Para dirigir pela VMob, o carro precisa ter 4 portas.' : null,
    crlv: !ficha?.crlv_file ? 'Envie o CRLV do veículo.' : null,
  };
  const valido = !Object.values(erros).some(Boolean);

  async function salvarVeiculo() {
    setTentou(true);
    if (!valido) return;
    setSalvando(true);
    setErro(null);
    const falha = await salvar({
      vehicle_plate: normalizarPlaca(placa),
      vehicle_model: modelo.trim(),
      vehicle_color: cor.trim(),
      vehicle_year: anoNumero,
      vehicle_has_ac: ar,
      vehicle_four_doors: portas,
    });
    setSalvando(false);
    if (falha) setErro(falha);
    else router.push('/cadastro/antecedentes');
  }

  return (
    <Tela
      rodape={
        <NavegacaoCadastro
          aoVoltar={() => router.navigate('/cadastro/cnh')}
          aoProsseguir={salvarVeiculo}
          carregando={salvando}
        />
      }
    >
      <View style={{ gap: tokens.space.s2, marginTop: tokens.space.s4 }}>
        <Texto variante="labelM" cor="textMuted">
          Parte 3 de 4
        </Texto>
        <Texto variante="titleL" accessibilityRole="header">
          Veículo
        </Texto>
      </View>

      <Requisitos grupo="veiculo" />

      <Campo
        rotulo="Placa"
        placeholder="ABC1D23"
        autoCapitalize="characters"
        autoCorrect={false}
        tamanho="motorista"
        value={placa}
        onChangeText={(t) => setPlaca(normalizarPlaca(t))}
        erro={tentou ? erros.placa : null}
      />
      <Campo
        rotulo="Marca e modelo"
        placeholder="Chevrolet Onix"
        tamanho="motorista"
        value={modelo}
        onChangeText={setModelo}
        erro={tentou ? erros.modelo : null}
      />
      <Campo
        rotulo="Cor"
        placeholder="Prata"
        tamanho="motorista"
        value={cor}
        onChangeText={setCor}
        erro={tentou ? erros.cor : null}
      />
      <Campo
        rotulo="Ano do modelo"
        placeholder="2021"
        keyboardType="number-pad"
        maxLength={4}
        tamanho="motorista"
        value={ano}
        onChangeText={(t) => setAno(soDigitos(t).slice(0, 4))}
        ajuda={`Modelo ${anoMinimo} ou mais novo (até ${IDADE_MAXIMA} anos de uso).`}
        erro={tentou ? erros.ano : null}
      />

      <View style={{ gap: tokens.space.s1 }}>
        <Marcar
          rotulo="Meu carro tem ar-condicionado funcionando"
          marcado={ar}
          aoMudar={setAr}
        />
        {tentou && erros.ar ? (
          <Texto variante="bodyS" cor="danger">
            Erro: {erros.ar}
          </Texto>
        ) : null}
      </View>

      <View style={{ gap: tokens.space.s1 }}>
        <Marcar rotulo="Meu carro tem 4 portas" marcado={portas} aoMudar={setPortas} />
        {tentou && erros.portas ? (
          <Texto variante="bodyS" cor="danger">
            Erro: {erros.portas}
          </Texto>
        ) : null}
      </View>

      <EnvioDocumento
        rotulo="CRLV"
        ajuda="Documento do veículo em dia: foto legível ou o PDF do CRLV digital."
        tipo="crlv"
        caminho={ficha?.crlv_file ?? null}
        aoEnviar={(caminho) => salvar({ crlv_file: caminho })}
      />
      {tentou && erros.crlv ? (
        <Texto variante="bodyS" cor="danger">
          Erro: {erros.crlv}
        </Texto>
      ) : null}

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}
