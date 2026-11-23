import {
  celularValido,
  cpfValido,
  digitosTelefone,
  formatarCpf,
  formatarTelefone,
  soDigitos,
  telefoneE164,
  useCidades,
} from '@vmob/supabase';
import { Aviso, Campo, Opcoes, Tela, Texto, tokens } from '@vmob/tema';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NavegacaoCadastro } from '../../components/NavegacaoCadastro';
import { useFicha } from '../../lib/ficha';
import { supabase } from '../../lib/supabase';

/** Parte 1: nome, CPF, celular para contato na corrida e cidade de trabalho. */
export default function Dados() {
  const { ficha, salvar } = useFicha();
  const { estado: cidades } = useCidades(supabase);

  const [nome, setNome] = useState(ficha?.full_name ?? '');
  const [cpf, setCpf] = useState(ficha?.cpf ?? '');
  // Celular gravado como +55DDD9XXXXXXXX; na tela, só DDD e número.
  const [celular, setCelular] = useState(ficha?.phone ? digitosTelefone(ficha.phone) : '');
  const [cidade, setCidade] = useState<number | null>(ficha?.city_id ?? null);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const erros = {
    nome: nome.trim().length < 3 ? 'Digite o nome completo, como está na CNH.' : null,
    cpf: !cpfValido(cpf) ? 'CPF inválido. Confira os 11 números.' : null,
    celular: !celularValido(celular) ? 'Digite o DDD e os 9 dígitos do celular.' : null,
    cidade: !cidade ? 'Escolha a cidade onde você vai trabalhar.' : null,
  };
  const valido = !Object.values(erros).some(Boolean);

  async function salvarDados() {
    setTentou(true);
    if (!valido) return;
    setSalvando(true);
    setErro(null);
    const falha = await salvar({
      full_name: nome.trim(),
      cpf: soDigitos(cpf),
      phone: telefoneE164(celular),
      city_id: cidade,
    });
    setSalvando(false);
    if (falha) setErro(falha);
    else router.push('/cadastro/cnh');
  }

  return (
    <Tela
      rodape={
        <NavegacaoCadastro
          aoVoltar={() => router.navigate('/cadastro' as Href)}
          aoProsseguir={salvarDados}
          carregando={salvando}
        />
      }
    >
      <View style={{ gap: tokens.space.s2, marginTop: tokens.space.s4 }}>
        <Texto variante="labelM" cor="textMuted">
          Parte 1 de 4
        </Texto>
        <Texto variante="titleL" accessibilityRole="header">
          Seus dados
        </Texto>
      </View>

      <Campo
        rotulo="Nome completo"
        placeholder="Como está na CNH"
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        tamanho="motorista"
        value={nome}
        onChangeText={setNome}
        erro={tentou ? erros.nome : null}
      />
      <Campo
        rotulo="CPF"
        placeholder="000.000.000-00"
        keyboardType="number-pad"
        tamanho="motorista"
        value={formatarCpf(cpf)}
        onChangeText={(t) => setCpf(soDigitos(t).slice(0, 11))}
        erro={tentou ? erros.cpf : null}
      />
      <Campo
        rotulo="Celular com DDD"
        ajuda="Usado para o passageiro e o suporte falarem com você durante a corrida."
        placeholder="(12) 99123-4567"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        tamanho="motorista"
        value={formatarTelefone(celular)}
        onChangeText={(t) => setCelular(digitosTelefone(t))}
        erro={tentou ? erros.celular : null}
      />

      {cidades.tipo === 'pronto' ? (
        <View style={{ gap: tokens.space.s2 }}>
          <Opcoes
            rotulo="Cidade onde você vai trabalhar"
            tamanho="motorista"
            opcoes={cidades.cidades.map((c) => ({ valor: c.id, rotulo: c.name }))}
            valor={cidade}
            aoEscolher={setCidade}
          />
          {cidade && cidades.cidades.find((c) => c.id === cidade && !c.active) ? (
            <Texto variante="bodyS" cor="textMuted">
              A VMob ainda não opera nessa cidade. Seu cadastro fica pronto e você começa quando ela for liberada.
            </Texto>
          ) : null}
          {tentou && erros.cidade ? (
            <Texto variante="bodyS" cor="danger">
              Erro: {erros.cidade}
            </Texto>
          ) : null}
        </View>
      ) : cidades.tipo === 'erro' ? (
        <Aviso tipo="erro" mensagem={cidades.mensagem} />
      ) : (
        <Texto variante="bodyS" cor="textMuted">
          Carregando cidades...
        </Texto>
      )}

      {erro ? <Aviso tipo="erro" mensagem={erro} /> : null}
    </Tela>
  );
}
