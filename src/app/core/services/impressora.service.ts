import { Injectable, inject, signal } from '@angular/core';

import { DanfeNfce, Venda } from '../models/models';
import { LojaService } from './services';
import { TokenHelper } from '../interceptors/auth.interceptor';
import {
  EscPosBuilder, colunasDaBobina, linhaDuasColunas, moeda, quebrarTexto,
} from './escpos';

// ╔══════════════════════════════════════════════════════════╗
// ║  Impressora térmica — WebUSB / WebSerial / navegador     ║
// ║                                                          ║
// ║  WebUSB e WebSerial só existem no Chrome/Edge de         ║
// ║  computador, em página HTTPS (a Vercel já é HTTPS).      ║
// ║  Sem eles (Firefox, celular...), cai para a impressão    ║
// ║  do navegador com o cupom formatado em 58/80mm.          ║
// ╚══════════════════════════════════════════════════════════╝

export interface PreferenciasImpressora {
  larguraMm: 58 | 80;
  corteAutomatico: boolean;
  corteParcial: boolean;
  abrirGavetaAoImprimir: boolean;
  imprimirAoFinalizarVenda: boolean;
  conexaoPreferida: 'usb' | 'serial' | 'navegador';
  velocidadeSerial: number;
}

export const PREFERENCIAS_PADRAO: PreferenciasImpressora = {
  larguraMm: 80,
  corteAutomatico: true,
  corteParcial: true,
  abrirGavetaAoImprimir: false,
  imprimirAoFinalizarVenda: true,
  conexaoPreferida: 'usb',
  velocidadeSerial: 9600,
};

export type EstadoImpressora = 'desconectada' | 'usb' | 'serial';

export const MSG_SEM_CONEXAO =
  'Não consegui conectar na impressora. Confira o cabo e se ela está ligada.';

/** Uma linha do cupom, do jeito que os dois modos (térmica e navegador) entendem. */
export interface LinhaCupom {
  texto: string;
  negrito?: boolean;
  centro?: boolean;
  grande?: boolean;
  separador?: boolean;
  /** Conteúdo do QR Code (só a térmica desenha; no navegador vira texto). */
  qrCode?: string;
}

const FORMAS_PAGAMENTO: Record<string, string> = {
  DINHEIRO: 'Dinheiro', PIX: 'Pix', CARTAO_DEBITO: 'Cartão de débito',
  CARTAO_CREDITO: 'Cartão de crédito', MISTO: 'Misto',
};

@Injectable({ providedIn: 'root' })
export class ImpressoraService {
  private lojaService = inject(LojaService);

  estado = signal<EstadoImpressora>('desconectada');
  nomeDispositivo = signal('');
  preferencias = signal<PreferenciasImpressora>({ ...PREFERENCIAS_PADRAO });

  // Dispositivos (tipos WebUSB/WebSerial não vêm no TypeScript padrão)
  private usbDevice: any = null;
  private usbEndpointSaida = 0;
  private serialPort: any = null;
  private prefsCarregadasPara = '';

  // ─── Suporte do navegador ──────────────────────────────────
  get suportaUsb(): boolean { return typeof navigator !== 'undefined' && 'usb' in navigator; }
  get suportaSerial(): boolean { return typeof navigator !== 'undefined' && 'serial' in navigator; }
  get conectada(): boolean { return this.estado() !== 'desconectada'; }

  // ─── Preferências (localStorage por usuário + loja) ────────
  private chavePrefs(): string {
    const usuario = TokenHelper.getUser();
    const quem = usuario?.usuarioId ?? usuario?.id ?? usuario?.email ?? 'anonimo';
    const loja = this.lojaService.getLojaSelecionadaId() ?? 'sem-loja';
    return `mf_impressora_${quem}_${loja}`;
  }

  /** Recarrega as preferências se trocou usuário/loja. Chamar ao abrir telas de impressão. */
  carregarPreferencias(): PreferenciasImpressora {
    const chave = this.chavePrefs();
    if (chave !== this.prefsCarregadasPara) {
      this.prefsCarregadasPara = chave;
      try {
        const salvo = localStorage.getItem(chave);
        this.preferencias.set(salvo
          ? { ...PREFERENCIAS_PADRAO, ...JSON.parse(salvo) }
          : { ...PREFERENCIAS_PADRAO });
      } catch {
        this.preferencias.set({ ...PREFERENCIAS_PADRAO });
      }
    }
    return this.preferencias();
  }

  salvarPreferencias(prefs: PreferenciasImpressora): void {
    this.preferencias.set({ ...prefs });
    this.prefsCarregadasPara = this.chavePrefs();
    try { localStorage.setItem(this.prefsCarregadasPara, JSON.stringify(prefs)); } catch { /* sem espaço: segue com o valor em memória */ }
  }

  // ─── Conexão ───────────────────────────────────────────────

  /** Tenta reconectar num aparelho já autorizado antes, sem abrir janela de escolha. */
  async tentarReconectar(): Promise<boolean> {
    this.carregarPreferencias();
    if (this.conectada) return true;
    try {
      if (this.suportaUsb) {
        const aparelhos = await (navigator as any).usb.getDevices();
        if (aparelhos.length > 0) { await this.abrirUsb(aparelhos[0]); return true; }
      }
      if (this.suportaSerial) {
        const portas = await (navigator as any).serial.getPorts();
        if (portas.length > 0) { await this.abrirSerial(portas[0]); return true; }
      }
    } catch { /* segue desconectada; a tela mostra o botão de conectar */ }
    return false;
  }

  /** Abre a janela do Chrome/Edge para escolher a impressora USB. */
  async conectarUsb(): Promise<void> {
    if (!this.suportaUsb) {
      throw new Error('Este navegador não conecta impressora por USB. Use o Chrome ou o Edge no computador, ou imprima pelo navegador.');
    }
    let aparelho: any;
    try {
      aparelho = await (navigator as any).usb.requestDevice({ filters: [] });
    } catch {
      throw new Error('Nenhuma impressora foi escolhida. ' + MSG_SEM_CONEXAO);
    }
    await this.abrirUsb(aparelho);
  }

  /** Abre a janela do Chrome/Edge para escolher a porta serial (impressora COM/virtual). */
  async conectarSerial(): Promise<void> {
    if (!this.suportaSerial) {
      throw new Error('Este navegador não conecta impressora pela porta serial. Use o Chrome ou o Edge no computador, ou imprima pelo navegador.');
    }
    let porta: any;
    try {
      porta = await (navigator as any).serial.requestPort();
    } catch {
      throw new Error('Nenhuma porta foi escolhida. ' + MSG_SEM_CONEXAO);
    }
    await this.abrirSerial(porta);
  }

  async desconectar(): Promise<void> {
    try { await this.usbDevice?.close(); } catch { /* já fechada */ }
    try { await this.serialPort?.close(); } catch { /* já fechada */ }
    this.usbDevice = null;
    this.serialPort = null;
    this.estado.set('desconectada');
    this.nomeDispositivo.set('');
  }

  private async abrirUsb(aparelho: any): Promise<void> {
    try {
      await aparelho.open();
      if (!aparelho.configuration) await aparelho.selectConfiguration(1);

      // Acha a interface com endpoint de saída (bulk OUT), que é por onde o cupom vai.
      let interfaceNumero: number | null = null;
      let endpointSaida = 0;
      for (const iface of aparelho.configuration.interfaces) {
        for (const alt of iface.alternates) {
          const saida = alt.endpoints.find((e: any) => e.direction === 'out');
          if (saida) { interfaceNumero = iface.interfaceNumber; endpointSaida = saida.endpointNumber; break; }
        }
        if (interfaceNumero !== null) break;
      }
      if (interfaceNumero === null) throw new Error('sem-saida');
      await aparelho.claimInterface(interfaceNumero);

      this.usbDevice = aparelho;
      this.usbEndpointSaida = endpointSaida;
      this.estado.set('usb');
      this.nomeDispositivo.set(aparelho.productName || 'Impressora USB');
    } catch {
      this.usbDevice = null;
      this.estado.set('desconectada');
      throw new Error(MSG_SEM_CONEXAO +
        ' Se ela já estiver instalada como impressora do Windows, feche outros programas que possam estar usando a impressora.');
    }
  }

  private async abrirSerial(porta: any): Promise<void> {
    try {
      await porta.open({ baudRate: this.carregarPreferencias().velocidadeSerial });
      this.serialPort = porta;
      this.estado.set('serial');
      this.nomeDispositivo.set('Impressora serial');
    } catch {
      this.serialPort = null;
      this.estado.set('desconectada');
      throw new Error(MSG_SEM_CONEXAO +
        ' Confira também a velocidade da porta nas configurações da impressora.');
    }
  }

  private async enviar(bytes: Uint8Array): Promise<void> {
    try {
      if (this.estado() === 'usb' && this.usbDevice) {
        // Em pedaços: algumas impressoras engasgam com pacote muito grande.
        for (let i = 0; i < bytes.length; i += 1024) {
          await this.usbDevice.transferOut(this.usbEndpointSaida, bytes.slice(i, i + 1024));
        }
        return;
      }
      if (this.estado() === 'serial' && this.serialPort?.writable) {
        const writer = this.serialPort.writable.getWriter();
        try { await writer.write(bytes); } finally { writer.releaseLock(); }
        return;
      }
      throw new Error('desconectada');
    } catch {
      await this.desconectar();
      throw new Error('A impressora parou de responder. ' + MSG_SEM_CONEXAO);
    }
  }

  // ─── Impressão ─────────────────────────────────────────────

  /**
   * Imprime as linhas: na térmica se estiver conectada, senão
   * abre a impressão do navegador já formatada para a bobina.
   * Retorna onde imprimiu ('termica' | 'navegador').
   */
  async imprimir(linhas: LinhaCupom[], titulo = 'Cupom'): Promise<'termica' | 'navegador'> {
    const prefs = this.carregarPreferencias();
    if (this.conectada && prefs.conexaoPreferida !== 'navegador') {
      await this.enviar(this.montarEscPos(linhas, prefs));
      return 'termica';
    }
    this.imprimirNoNavegador(linhas, titulo, prefs.larguraMm);
    return 'navegador';
  }

  async imprimirTeste(nomeLoja = ''): Promise<'termica' | 'navegador'> {
    const colunas = colunasDaBobina(this.carregarPreferencias().larguraMm);
    const linhas: LinhaCupom[] = [
      { texto: nomeLoja || 'MercadoFácil', negrito: true, centro: true, grande: true },
      { texto: 'Teste de impressão', centro: true },
      { texto: new Date().toLocaleString('pt-BR'), centro: true },
      { texto: '', separador: true },
      { texto: 'Acentos: á à â ã ç é ê í ó ô õ ú' },
      { texto: linhaDuasColunas('Bobina', `${this.carregarPreferencias().larguraMm}mm (${colunas} colunas)`, colunas) },
      { texto: linhaDuasColunas('Conexão', this.estado() === 'usb' ? 'USB' : this.estado() === 'serial' ? 'Serial' : 'Navegador', colunas) },
      { texto: '', separador: true },
      { texto: 'Se você está lendo isto, a', centro: true },
      { texto: 'impressora está funcionando!', centro: true, negrito: true },
      { texto: 'QR Code de teste:', centro: true },
      { texto: '', qrCode: 'https://example.org/teste-impressora' },
    ];
    return this.imprimir(linhas, 'Teste de impressão');
  }

  async abrirGaveta(): Promise<void> {
    if (!this.conectada) {
      throw new Error('A gaveta abre pela impressora, que ainda não está conectada. Conecte na tela da impressora.');
    }
    await this.enviar(new EscPosBuilder().inicializar().abrirGaveta().build());
  }

  async imprimirComprovante(venda: Venda, nomeLoja = ''): Promise<'termica' | 'navegador'> {
    return this.imprimir(this.linhasComprovante(venda, nomeLoja), `Comprovante ${venda.numeroVenda}`);
  }

  async imprimirDanfe(danfe: DanfeNfce): Promise<'termica' | 'navegador'> {
    return this.imprimir(this.linhasDanfe(danfe), 'DANFE NFC-e');
  }

  // ─── Montagem dos cupons ───────────────────────────────────

  linhasComprovante(venda: Venda, nomeLoja = ''): LinhaCupom[] {
    const colunas = colunasDaBobina(this.carregarPreferencias().larguraMm);
    const linhas: LinhaCupom[] = [
      { texto: nomeLoja || 'MercadoFácil', negrito: true, centro: true, grande: true },
      { texto: 'Comprovante de venda', centro: true },
      { texto: `Cupom ${venda.numeroVenda}`, centro: true },
      { texto: this.formatarData(venda.criadoEm), centro: true },
      ...(venda.operadorNome ? [{ texto: `Operador: ${venda.operadorNome}`, centro: true } as LinhaCupom] : []),
      { texto: '', separador: true },
    ];

    for (const item of venda.itens ?? []) {
      for (const parte of quebrarTexto(item.produtoNome, colunas)) linhas.push({ texto: parte });
      linhas.push({
        texto: linhaDuasColunas(
          `  ${item.quantidade} x ${moeda(item.precoUnitario)}`,
          moeda(item.subtotal), colunas),
      });
    }

    linhas.push({ texto: '', separador: true });
    if (venda.valorDesconto > 0) {
      linhas.push({ texto: linhaDuasColunas('Subtotal', moeda(venda.valorSubtotal), colunas) });
      linhas.push({ texto: linhaDuasColunas('Desconto', '- ' + moeda(venda.valorDesconto), colunas) });
    }
    linhas.push({ texto: `TOTAL ${moeda(venda.valorTotal)}`, negrito: true, grande: true, centro: true });
    linhas.push({
      texto: linhaDuasColunas('Pagamento',
        FORMAS_PAGAMENTO[venda.formaPagamento] ?? venda.formaPagamento, colunas),
    });
    if (venda.valorRecebido > 0) {
      linhas.push({ texto: linhaDuasColunas('Recebido', moeda(venda.valorRecebido), colunas) });
    }
    if (venda.valorTroco > 0) {
      linhas.push({ texto: linhaDuasColunas('Troco', moeda(venda.valorTroco), colunas), negrito: true });
    }
    linhas.push({ texto: '', separador: true });
    linhas.push({ texto: 'Obrigado pela preferência!', centro: true });
    linhas.push({ texto: 'Este comprovante não é documento fiscal.', centro: true });
    return linhas;
  }

  linhasDanfe(danfe: DanfeNfce): LinhaCupom[] {
    const colunas = colunasDaBobina(this.carregarPreferencias().larguraMm);
    const linhas: LinhaCupom[] = [];

    if (danfe.ambiente === 'HOMOLOGACAO') {
      linhas.push({ texto: 'AMBIENTE DE HOMOLOGAÇÃO', negrito: true, centro: true });
      linhas.push({ texto: 'SEM VALOR FISCAL', negrito: true, centro: true });
    }
    if (danfe.contingencia) {
      linhas.push({ texto: 'EMITIDA EM CONTINGÊNCIA', negrito: true, centro: true });
      linhas.push({ texto: 'Pendente de autorização', centro: true });
    }

    linhas.push({ texto: danfe.nomeFantasia || danfe.razaoSocial || 'Emitente', negrito: true, centro: true, grande: true });
    if (danfe.cnpj) linhas.push({ texto: `CNPJ ${danfe.cnpj}`, centro: true });
    if (danfe.inscricaoEstadual) {
      linhas.push({ texto: `IE ${danfe.inscricaoEstadual}`, centro: true });
    }
    if (danfe.enderecoCompleto) {
      for (const parte of quebrarTexto(danfe.enderecoCompleto, colunas)) {
        linhas.push({ texto: parte, centro: true });
      }
    }
    linhas.push({ texto: 'DANFE NFC-e', negrito: true, centro: true });
    linhas.push({ texto: 'Documento Auxiliar da Nota Fiscal', centro: true });
    linhas.push({ texto: 'de Consumidor Eletrônica', centro: true });
    linhas.push({ texto: '', separador: true });

    for (const item of danfe.itens ?? []) {
      for (const parte of quebrarTexto(item.descricao, colunas)) linhas.push({ texto: parte });
      linhas.push({
        texto: linhaDuasColunas(
          `  ${item.quantidade} x ${moeda(item.valorUnitario)}`,
          moeda(item.valorTotal), colunas),
      });
    }

    linhas.push({ texto: '', separador: true });
    if (danfe.valorDesconto && danfe.valorDesconto > 0) {
      linhas.push({ texto: linhaDuasColunas('Subtotal', moeda(danfe.valorSubtotal ?? danfe.valorTotal), colunas) });
      linhas.push({ texto: linhaDuasColunas('Desconto', '- ' + moeda(danfe.valorDesconto), colunas) });
    }
    linhas.push({ texto: `TOTAL ${moeda(danfe.valorTotal)}`, negrito: true, grande: true, centro: true });
    if (danfe.formaPagamento) {
      linhas.push({
        texto: linhaDuasColunas(FORMAS_PAGAMENTO[danfe.formaPagamento] ?? danfe.formaPagamento,
          moeda(danfe.valorTotal), colunas),
      });
    }
    if (danfe.valorRecebido && danfe.valorRecebido > 0) {
      linhas.push({ texto: linhaDuasColunas('Recebido', moeda(danfe.valorRecebido), colunas) });
    }
    if (danfe.valorTroco && danfe.valorTroco > 0) {
      linhas.push({ texto: linhaDuasColunas('Troco', moeda(danfe.valorTroco), colunas) });
    }
    linhas.push({ texto: '', separador: true });

    if (danfe.numero !== undefined) {
      linhas.push({
        texto: `NFC-e nº ${danfe.numero}  Série ${danfe.serie ?? '-'}`, centro: true, negrito: true,
      });
    }
    if (danfe.emitidaEm) linhas.push({ texto: this.formatarData(danfe.emitidaEm), centro: true });
    if (danfe.protocoloAutorizacao) linhas.push({ texto: `Protocolo ${danfe.protocoloAutorizacao}`, centro: true });
    if (danfe.cpfDestinatario) {
      linhas.push({ texto: `Consumidor: ${danfe.cpfDestinatario}`, centro: true });
    } else {
      linhas.push({ texto: 'Consumidor não identificado', centro: true });
    }
    if (danfe.chaveAcesso) {
      linhas.push({ texto: 'Chave de acesso:', centro: true });
      for (const parte of quebrarTexto(danfe.chaveAcessoFormatada || this.agruparChave(danfe.chaveAcesso), colunas)) {
        linhas.push({ texto: parte, centro: true });
      }
    }
    if (danfe.urlConsulta) {
      linhas.push({ texto: 'Consulte em:', centro: true });
      for (const parte of quebrarTexto(danfe.urlConsulta, colunas)) {
        linhas.push({ texto: parte, centro: true });
      }
    }
    if (danfe.urlQrCode) {
      linhas.push({ texto: '', qrCode: danfe.urlQrCode });
    }
    if (danfe.municipioUf) linhas.push({ texto: danfe.municipioUf, centro: true });
    if (danfe.mensagem) {
      for (const parte of quebrarTexto(danfe.mensagem, colunas)) {
        linhas.push({ texto: parte, centro: true });
      }
    }
    return linhas;
  }

  private agruparChave(chave: string): string {
    return chave.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim() || chave;
  }

  private formatarData(iso: string | undefined): string {
    if (!iso) return new Date().toLocaleString('pt-BR');
    const data = new Date(iso);
    return isNaN(data.getTime()) ? iso : data.toLocaleString('pt-BR');
  }

  // ─── Renderizadores ────────────────────────────────────────

  private montarEscPos(linhas: LinhaCupom[], prefs: PreferenciasImpressora): Uint8Array {
    const colunas = colunasDaBobina(prefs.larguraMm);
    const b = new EscPosBuilder().inicializar();
    if (prefs.abrirGavetaAoImprimir) b.abrirGaveta();

    for (const linha of linhas) {
      if (linha.qrCode) {
        b.alinhar('centro').qrCode(linha.qrCode, prefs.larguraMm === 58 ? 5 : 7).quebra().normal();
        continue;
      }
      if (linha.separador) {
        b.normal().separador(colunas);
        continue;
      }
      b.alinhar(linha.centro ? 'centro' : 'esquerda')
        .negrito(!!linha.negrito)
        .tamanho(linha.grande ? 2 : 1, linha.grande ? 2 : 1);
      // Fonte grande ocupa o dobro da largura: quebra antes de imprimir.
      const larguraUtil = linha.grande ? Math.floor(colunas / 2) : colunas;
      for (const parte of quebrarTexto(linha.texto, larguraUtil)) b.linha(parte);
      b.normal();
    }

    b.avancar(2);
    if (prefs.corteAutomatico) b.cortar(prefs.corteParcial);
    return b.build();
  }

  /**
   * Fallback: janela de impressão do navegador com o cupom em
   * fonte monoespaçada na largura da bobina (58/80mm).
   * O QR Code aqui vira a URL/chave em texto (quem desenha o QR
   * é a impressora térmica); o resto sai igual.
   */
  private imprimirNoNavegador(linhas: LinhaCupom[], titulo: string, larguraMm: 58 | 80): void {
    const colunas = colunasDaBobina(larguraMm);
    const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const corpo = linhas.map(linha => {
      if (linha.qrCode) {
        return `<div class="centro quebra">${escapar(linha.qrCode)}</div>`;
      }
      if (linha.separador) return `<div>${'-'.repeat(colunas)}</div>`;
      const classes = [linha.centro ? 'centro' : '', linha.negrito ? 'negrito' : '', linha.grande ? 'grande' : '']
        .filter(Boolean).join(' ');
      return `<div class="${classes}">${escapar(linha.texto) || '&nbsp;'}</div>`;
    }).join('');

    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>${escapar(titulo)}</title><style>
  @page { size: ${larguraMm}mm auto; margin: 0; }
  body { width: ${larguraMm}mm; margin: 0; padding: 2mm; box-sizing: border-box;
         font-family: 'Courier New', monospace; font-size: ${larguraMm === 58 ? 10 : 12}px;
         line-height: 1.35; color: #000; white-space: pre-wrap; word-break: break-word; }
  .centro { text-align: center; } .negrito { font-weight: bold; }
  .grande { font-size: 1.5em; font-weight: bold; } .quebra { word-break: break-all; font-size: .85em; }
</style></head><body>${corpo}</body></html>`;

    const janela = window.open('', '_blank', 'width=420,height=640');
    if (!janela) {
      throw new Error('O navegador bloqueou a janela de impressão. Permita janelas pop-up para este site e tente de novo.');
    }
    janela.document.open();
    janela.document.write(html);
    janela.document.close();
    janela.focus();
    setTimeout(() => { janela.print(); }, 250);
  }
}
