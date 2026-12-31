// ╔══════════════════════════════════════════════════════════╗
// ║  MercadoFácil — Core Models / Interfaces                ║
// ╚══════════════════════════════════════════════════════════╝

// ─── Auth ────────────────────────────────────────────────────
export interface LoginRequest { email: string; senha: string; }
export interface AuthResponse {
  token: string; tipo: string;
  usuarioId: number; nome: string; email: string; perfil: string;
}
export interface Usuario {
  id: number; nome: string; email: string;
  perfil: 'ADMIN' | 'GERENTE' | 'OPERADOR'; ativo: boolean; criadoEm: string;
}

// ─── Produto / Estoque ───────────────────────────────────────
export interface Categoria { id: number; nome: string; descricao: string; }

export interface Produto {
  id: number; codigoBarras: string; nome: string; descricao: string;
  categoriaId: number; categoriaNome: string;
  quantidadeEstoque: number; estoqueMinimo: number;
  precoCusto: number; precoVenda: number; margem: number;
  dataValidade: string;
  ativo: boolean; estoqueBaixo: boolean; estoqueZerado: boolean;
  validadeProxima: boolean; vencido: boolean;
  criadoEm: string; atualizadoEm: string;
}

export interface ProdutoRequest {
  codigoBarras?: string; nome: string; descricao?: string;
  categoriaId?: number; quantidadeEstoque: number; estoqueMinimo?: number;
  precoCusto: number; precoVenda: number; dataValidade?: string;
}

export interface AlertasEstoque {
  estoqueBaixo: Produto[]; estoqueZerado: Produto[];
  validadeProxima: Produto[]; vencidos: Produto[]; totalAlertas: number;
}

export interface Movimentacao {
  id: number; produtoId: number; produtoNome: string;
  tipo: string; quantidade: number;
  quantidadeAnterior: number; quantidadePosterior: number;
  motivo: string; usuario: string; criadoEm: string;
}

export interface AjusteEstoqueRequest {
  quantidade: number;
  tipo: 'ENTRADA' | 'AJUSTE_INVENTARIO' | 'SAIDA_AJUSTE';
  motivo: string;
}

// ─── Caixa ───────────────────────────────────────────────────
export interface Caixa {
  id: number; status: 'ABERTO' | 'FECHADO';
  valorAbertura: number; valorFechamento: number;
  totalDinheiro: number; totalPix: number;
  totalCartaoDebito: number; totalCartaoCredito: number;
  totalVendas: number; totalGeral: number;
  observacaoFechamento: string;
  abertoPorNome: string; fechadoPorNome: string;
  abertoEm: string; fechadoEm: string;
}

export interface ResumoFechamento {
  caixa: Caixa; totalEsperado: number; totalInformado: number;
  diferenca: number; quantidadeVendas: number; ticketMedio: number;
}

// ─── Vendas ──────────────────────────────────────────────────
export type FormaPagamento = 'DINHEIRO' | 'PIX' | 'CARTAO_DEBITO' | 'CARTAO_CREDITO' | 'MISTO';

export interface ItemVenda {
  id: number; produtoId: number; produtoNome: string; produtoCodigoBarras: string;
  quantidade: number; precoUnitario: number; desconto: number;
  subtotal: number; lucroItem: number; status: string;
}

export interface Venda {
  id: number; numeroVenda: string; caixaId: number; operadorNome: string;
  formaPagamento: FormaPagamento; status: 'ABERTA' | 'FINALIZADA' | 'CANCELADA';
  valorSubtotal: number; valorDesconto: number; valorTotal: number;
  valorRecebido: number; valorTroco: number;
  motivoCancelamento: string; itens: ItemVenda[];
  criadoEm: string; canceladoEm: string;
}

export interface ItemVendaRequest { produtoId: number; quantidade: number; desconto?: number; }
export interface VendaRequest {
  formaPagamento: FormaPagamento;
  itens: ItemVendaRequest[];
  descontoGeral?: number;
  valorRecebido?: number;
}

// ─── Financeiro ──────────────────────────────────────────────
export interface TipoDespesa { id: number; nome: string; descricao: string; ativo: boolean; }

export interface Despesa {
  id: number; tipoDespesaId: number; tipoDespesaNome: string;
  descricao: string; valor: number; dataDespesa: string;
  formaPagamento: string; observacao: string;
  registradoPorNome: string; criadoEm: string;
}

export interface DespesaRequest {
  tipoDespesaId: number; descricao: string; valor: number;
  dataDespesa: string; formaPagamento?: string; observacao?: string;
}

export interface SaldoDia {
  data: string; totalVendas: number; totalDespesas: number;
  saldo: number; situacao: 'POSITIVO' | 'NEGATIVO';
}

export interface RelatorioFinanceiro {
  dataInicio: string; dataFim: string;
  totalVendas: number; quantidadeVendas: number;
  totalDespesas: number;
  despesasPorCategoria: { tipoDespesa: string; total: number; quantidade: number }[];
  lucroLiquido: number; margemLucro: number;
  totalFiadoEmAberto: number; clientesFiadoAtivos: number;
  resumoDiario: { data: string; totalVendas: number; totalDespesas: number; lucro: number }[];
}

// ─── Fiado ───────────────────────────────────────────────────
export interface Fiado {
  id: number; nomeCliente: string; telefoneCliente: string;
  saldoDevedor: number; limiteCredito: number;
  status: 'ATIVO' | 'QUITADO' | 'BLOQUEADO';
  dataUltimoLancamento: string; registradoPorNome: string; criadoEm: string;
}

export interface LancamentoFiado {
  id: number; fiadoId: number; nomeCliente: string;
  tipo: 'DEBITO' | 'PAGAMENTO'; valor: number;
  descricao: string; vendaId: number;
  registradoPorNome: string; criadoEm: string;
}

// ─── Dashboard ───────────────────────────────────────────────
export interface DashboardData {
  totalVendasHoje: number; quantidadeVendasHoje: number; ticketMedioHoje: number;
  totalDespesasHoje: number; lucroEstimadoHoje: number;
  caixaAberto: boolean; caixaAtual: Caixa | null;
  produtosEstoqueBaixo: number; produtosEstoqueZerado: number;
  produtosValidadeProxima: number; produtosVencidos: number; totalAlertas: number;
}

// ─── Paginação ───────────────────────────────────────────────
export interface Page<T> {
  content: T[]; pagina: number; tamanhoPagina: number;
  totalElementos: number; totalPaginas: number;
  primeira: boolean; ultima: boolean;
}
// ─── Auditoria ───────────────────────────────────────────────
export interface AuditLog {
  id: number;
  usuarioNome: string;
  acao: string;
  descricao: string;
  entidade: string;
  entidadeId: number;
  entidadeReferencia: string;
  valorAnterior: string;
  valorPosterior: string;
  criadoEm: string;
}

// ─── Loja ────────────────────────────────────────────────────
export interface Loja {
  id: number;
  nome: string;
  codigo: string;
  endereco: string;
  telefone: string;
  cnpj: string;
  ativa: boolean;
  criadoEm: string;
}
// ─── sangria /suprimento ────────────────────────────────────────────────────
export interface MovimentacaoCaixa {
  id: number;
  tipo: 'SANGRIA' | 'SUPRIMENTO';
  valor: number;
  motivo: string;
  operadorNome: string;
  criadoEm: string;
}
// ─── Fiscal / NFC-e ──────────────────────────────────────────
// Contrato real do back-end (PR #6, módulo fiscal NFC-e).
// Segredos (CSC, certificado) NUNCA vêm para o front: ficam no servidor.

export type RegimeTributario = 'SIMPLES_NACIONAL' | 'LUCRO_PRESUMIDO' | 'LUCRO_REAL';
export type AmbienteFiscal = 'HOMOLOGACAO' | 'PRODUCAO';

export interface ConfigFiscalLoja {
  id?: number;
  lojaId?: number;
  cnpj?: string;
  inscricaoEstadual?: string;
  razaoSocial?: string;
  nomeFantasia?: string;
  logradouro?: string;
  numeroEndereco?: string;
  complemento?: string;
  bairro?: string;
  codigoMunicipioIbge?: string;
  municipio?: string;
  uf?: string;
  cep?: string;
  telefone?: string;
  regimeTributario?: RegimeTributario;
  serie?: number;
  proximoNumero?: number;
  ambiente?: AmbienteFiscal;
  /** Identificador do CSC (não é o CSC em si, que é segredo do servidor). */
  cscId?: string;
  cscConfigurado?: boolean;
  certificadoConfigurado?: boolean;
  modoSimulado?: boolean;
  ativa?: boolean;
}

/** Dados fiscais do produto (endpoint separado: /fiscal/produtos/{id}). */
export interface ProdutoFiscal {
  id?: number;
  produtoId?: number;
  ncm: string;
  cfop: string;
  cstIcms?: string;
  csosnIcms?: string;
  origem: string;
  aliquotaIcms?: number;
  cstPis?: string;
  aliquotaPis?: number;
  cstCofins?: string;
  aliquotaCofins?: number;
  unidadeTributavel?: string;
}

export type StatusNotaFiscal =
  | 'AUTORIZADA' | 'CONTINGENCIA' | 'REJEITADA' | 'CANCELADA' | 'PENDENTE';

export interface NotaFiscal {
  id: number;
  vendaId: number;
  lojaId: number;
  serie?: number;
  numero?: number;
  chaveAcesso?: string;
  status: StatusNotaFiscal;
  ambiente?: AmbienteFiscal;
  tipoEmissao?: number;
  cpfDestinatario?: string;
  valorTotal?: number;
  urlQrCode?: string;
  protocoloAutorizacao?: string;
  protocoloCancelamento?: string;
  codigoRetornoSefaz?: string;
  mensagemRetorno?: string;
  emitidaEm?: string;
  autorizadaEm?: string;
  canceladaEm?: string;
}

/** DANFE NFC-e em JSON, como o back-end entrega para imprimir. */
export interface DanfeNfce {
  razaoSocial?: string;
  nomeFantasia?: string;
  cnpj?: string;
  inscricaoEstadual?: string;
  enderecoCompleto?: string;
  municipioUf?: string;
  serie?: number;
  numero?: number;
  chaveAcesso?: string;
  chaveAcessoFormatada?: string;
  status?: string;
  ambiente?: AmbienteFiscal;
  contingencia?: boolean;
  emitidaEm?: string;
  protocoloAutorizacao?: string;
  cpfDestinatario?: string;
  itens: {
    descricao: string; codigoBarras?: string; quantidade: number;
    unidade?: string; valorUnitario: number; valorTotal: number;
  }[];
  valorSubtotal?: number;
  valorDesconto?: number;
  valorTotal: number;
  formaPagamento?: string;
  valorRecebido?: number;
  valorTroco?: number;
  urlQrCode?: string;
  urlConsulta?: string;
  mensagem?: string;
}
