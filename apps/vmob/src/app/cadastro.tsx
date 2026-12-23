import {
  celularValido,
  dataParaIso,
  digitosTelefone,
  formatarData,
  formatarTelefone,
  isoParaData,
  telefoneE164,
  useCidades,
} from '@vmob/supabase';
import { Aviso, Botao, Campo, Opcoes, Tela, Texto, tokens } from '@vmob/tema';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { usePerfil } from '../lib/perfil';
import { supabase } from '../lib/supabase';

/** Valor da opção "Outra cidade": grava a cidade vazia. */
const OUTRA_CIDADE = 0;

/** Idade em anos completos na data de hoje. */
function idadeDe(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number);
  const hoje = new Date();
  let idade = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) idade -= 1;
  return idade;
}

/**
 * Cadastro do passageiro, logo depois do primeiro login. Pelo menu, a mesma tela vira
 * "Meus dados". Nome e celular servem para o motorista e o suporte falarem com ele;
 * data de nascimento e cidade, para a segurança das corridas e para ajudar em caso de
 * incidente (pedido do fundador, 23/11/2026).
 */
export default function Cadastro() {
  const { editar } = useLocalSearchParams<{ editar?: string }>();
  const editando = editar === '1';
  const { sessao, perfil, salvar } = usePerfil();
  const { estado: cidades } = useCidades(supabase);

  const [nome, setNome] = useState('');
  const [celular, setCelular] = useState('');
  const [nascimento, setNascimento] = useState('');
  /** undefined = ainda não escolheu; OUTRA_CIDADE = mora fora das cidades da VMob. */
  const [cidade, setCidade] = useState<number | undefined>(undefined);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Quem volta para corrigir encontra o que já salvou.
  useEffect(() => {
    if (!perfil) return;
    setNome((n) => n || perfil.full_name || '');
    setCelular((c) => c || (perfil.phone ? digitosTelefone(perfil.phone) : ''));
    setNascimento((v) => v || isoParaData(perfil.birth_date));
    setCidade((c) => c ?? (perfil.city_id ?? (perfil.birth_date ? OUTRA_CIDADE : undefined)));
  }, [perfil]);

  if (sessao === null) return <Redirect href="/" />;

  const nascimentoIso = dataParaIso(nascimento);
  const idade = nascimentoIso ? idadeDe(nascimentoIso) : null;
  const erros = {
    nome: nome.trim().length < 3 ? 'Digite seu nome e sobrenome.' : null,
    celular: !celularValido(celular) ? 'Digite o DDD e os 9 dígitos do celular.' : null,
    nascimento:
      !nascimentoIso || idade === null || idade < 0 || idade > 120
        ? 'Digite a data de nascimento no formato DD/MM/AAAA.'
        : null,
    cidade: cidade === undefined ? 'Escolha a cidade onde você mora.' : null,
  };
  const valido = !Object.values(erros).some(Boolean);

  async function continuar() {
    setTentou(true);
    if (!valido) return;
    setSalvando(true);
    setErro(null);
    const falha = await salvar({
      full_name: nome.trim(),
      phone: telefoneE164(celular),
      birth_date: nascimentoIso,
      city_id: cidade === OUTRA_CIDADE ? null : (cidade ?? null),
    });
    setSalvando(false);
    if (falha) setErro(falha);
    else if (editando) router.canGoBack() ? router.back() : router.replace('/inicio');
    else router.replace('/inicio');
  }

  return (
    <Tela rodape={<Botao rotulo={editando ? 'Salvar' : 'Continuar'} carregando={salvando} onPress={continuar} />}>
      <View style={{ gap: tokens.space.s2 }}>
        <Texto variante="titleL" accessibilityRole="header">
          {editando ? 'Meus dados' : 'Seu cadastro'}
        </Texto>
        <Texto variante="bodyM" cor="textMuted">
          O celular serve para o motorista e o suporte falarem com você durante a corrida. Data de nascimento e cidade
          ajudam na segurança das corridas e em caso de incidente.
        </Texto>
        {editando && sessao?.user.email ? (
          <Texto variante="bodyS" cor="textMuted">
            E-mail de acesso: {sessao.user.email}
          </Texto>
        ) : null}
      </View>

      <Campo
        rotulo="Nome completo"
        placeholder="Maria Souza"
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        value={nome}
        onChangeText={setNome}
        erro={tentou ? erros.nome : null}
      />
      <Campo
        rotulo="Celular com DDD"
        placeholder="(12) 99123-4567"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={formatarTelefone(celular)}
        onChangeText={(t) => setCelular(digitosTelefone(t))}
        erro={tentou ? erros.celular : null}
      />
      <Campo
        rotulo="Data de nascimento"
        placeholder="DD/MM/AAAA"
        keyboardType="number-pad"
        autoComplete="birthdate-full"
        value={formatarData(nascimento)}
        onChangeText={(t) => setNascimento(formatarData(t))}
        ajuda={idade !== null && !erros.nascimento ? `Você tem ${idade} ${idade === 1 ? 'ano' : 'anos'}.` : undefined}
        erro={tentou ? erros.nascimento : null}
      />

      {cidades.tipo === 'pronto' ? (
        <View style={{ gap: tokens.space.s2 }}>
          <Opcoes tamanho="motorista"
            rotulo="Cidade onde você mora"
            opcoes={[
              ...cidades.cidades.map((c) => ({ valor: c.id, rotulo: c.name })),
              { valor: OUTRA_CIDADE, rotulo: 'Outra cidade' },
            ]}
            valor={cidade}
            aoEscolher={setCidade}
          />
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
