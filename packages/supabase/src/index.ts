export { criarCliente, PROJETO_VMOB } from './cliente';
export { listarCidades, type Cidade } from './cidades';
export { emailValido, normalizarEmail } from './email';
export {
  cpfValido,
  dataParaIso,
  formatarCpf,
  formatarData,
  isoParaData,
  normalizarPlaca,
  placaValida,
  soDigitos,
} from './documentos';
export { mensagemDeErro } from './erros';
export { chamarFuncao, type RespostaDaFuncao } from './funcoes';
export { useCidades } from './useCidades';
export { useSessao } from './useSessao';
export { temSessaoGuardada } from './sessaoGuardada';
// Telefone não é mais usado para entrar; fica para o cadastro (contato na corrida).
export { celularValido, digitosTelefone, formatarTelefone, telefoneE164 } from './telefone';
export { enderecoDeRetorno } from './retorno';
export { formatarDuracao, formatarHora, formatarHorario, formatarReais, limparEndereco } from './formatos';
export {
  LIMITE_DA_MENSAGEM,
  linksDoCelular,
  MENSAGENS_RAPIDAS_DO_MOTORISTA,
  type MensagemDaCorrida,
  useChatDaCorrida,
} from './chat';
