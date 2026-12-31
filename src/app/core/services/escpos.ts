// ╔══════════════════════════════════════════════════════════╗
// ║  ESC/POS — construtor de comandos (código próprio)       ║
// ║  Sem biblioteca externa: só os comandos padrão ESC/POS   ║
// ║  das impressoras térmicas de cupom (58mm e 80mm).        ║
// ╚══════════════════════════════════════════════════════════╝
//
// Acentos: selecionamos a codepage WPC1252 (ESC t 16), que cobre
// o português (á à â ã ç é ê í ó ô õ ú ü ª º R$...). Impressoras
// que não aceitarem essa página caem no texto convertido mesmo
// assim — por isso cada caractere é mapeado para o byte CP1252
// correspondente e o que não existir vira '?'.

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/** Caracteres fora do ASCII que existem na WPC1252, com seu byte. */
const CP1252_EXTRA: Record<string, number> = {
  '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
  'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96,
  '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c,
  'ž': 0x9e, 'Ÿ': 0x9f,
};

/** Converte texto (com acentos) para bytes WPC1252. */
export function textoParaBytes(texto: string): number[] {
  const bytes: number[] = [];
  for (const ch of texto) {
    const code = ch.codePointAt(0) ?? 0x3f;
    if (code < 0x80) {
      bytes.push(code);
    } else if (code >= 0xa0 && code <= 0xff) {
      // Latin-1 coincide com a WPC1252 nessa faixa (á, ç, ã, õ, ª, º...).
      bytes.push(code);
    } else if (CP1252_EXTRA[ch] !== undefined) {
      bytes.push(CP1252_EXTRA[ch]);
    } else {
      bytes.push(0x3f); // '?'
    }
  }
  return bytes;
}

export type Alinhamento = 'esquerda' | 'centro' | 'direita';

export class EscPosBuilder {
  private bytes: number[] = [];

  /** ESC @ — inicializa (limpa formatação) + codepage WPC1252. */
  inicializar(): this {
    this.bytes.push(ESC, 0x40);       // ESC @
    this.bytes.push(ESC, 0x74, 16);   // ESC t 16 → WPC1252
    return this;
  }

  texto(texto: string): this {
    this.bytes.push(...textoParaBytes(texto));
    return this;
  }

  /** Texto + quebra de linha. */
  linha(texto = ''): this {
    return this.texto(texto).quebra();
  }

  quebra(): this {
    this.bytes.push(LF);
    return this;
  }

  /** Avança N linhas (ESC d n). */
  avancar(linhas = 1): this {
    const n = Math.max(0, Math.min(255, Math.floor(linhas)));
    if (n > 0) this.bytes.push(ESC, 0x64, n);
    return this;
  }

  /** ESC E n — negrito liga/desliga. */
  negrito(ligar = true): this {
    this.bytes.push(ESC, 0x45, ligar ? 1 : 0);
    return this;
  }

  /** ESC - n — sublinhado (0 desliga, 1 fino, 2 grosso). */
  sublinhado(nivel: 0 | 1 | 2 = 1): this {
    this.bytes.push(ESC, 0x2d, nivel);
    return this;
  }

  /** ESC a n — alinhamento. */
  alinhar(alinhamento: Alinhamento): this {
    const n = alinhamento === 'centro' ? 1 : alinhamento === 'direita' ? 2 : 0;
    this.bytes.push(ESC, 0x61, n);
    return this;
  }

  /**
   * GS ! n — tamanho da fonte (largura e altura de 1 a 8).
   * Ex.: tamanho(2, 2) = fonte dobrada nos dois sentidos.
   */
  tamanho(largura = 1, altura = 1): this {
    const w = Math.max(1, Math.min(8, Math.floor(largura))) - 1;
    const h = Math.max(1, Math.min(8, Math.floor(altura))) - 1;
    this.bytes.push(GS, 0x21, (w << 4) | h);
    return this;
  }

  /** Fonte normal (tamanho 1x1, sem negrito/sublinhado, à esquerda). */
  normal(): this {
    return this.tamanho(1, 1).negrito(false).sublinhado(0).alinhar('esquerda');
  }

  /** Linha de separação com o caractere dado, na largura da bobina. */
  separador(colunas: number, caractere = '-'): this {
    return this.linha(caractere.repeat(Math.max(1, colunas)));
  }

  /**
   * QR Code nativo ESC/POS (GS ( k), o mesmo que a SEFAZ espera
   * no DANFE NFC-e: a impressora desenha o código, não é imagem.
   * tamanhoModulo: 1–16 (6–8 costuma ler bem em 80mm).
   */
  qrCode(conteudo: string, tamanhoModulo = 6): this {
    const dados = textoParaBytes(conteudo);
    const tamanho = Math.max(1, Math.min(16, Math.floor(tamanhoModulo)));

    // Modelo 2
    this.bytes.push(GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0);
    // Tamanho do módulo
    this.bytes.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, tamanho);
    // Correção de erro nível M (49)
    this.bytes.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 49);
    // Guarda os dados: pL pH = (len + 3) em little-endian
    const total = dados.length + 3;
    this.bytes.push(GS, 0x28, 0x6b, total & 0xff, (total >> 8) & 0xff, 0x31, 0x50, 0x30, ...dados);
    // Imprime
    this.bytes.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30);
    return this;
  }

  /**
   * GS V — corte do papel. Avança um pouco antes para o corte
   * não pegar em cima do texto. parcial deixa uma pontinha presa.
   */
  cortar(parcial = true): this {
    this.avancar(3);
    this.bytes.push(GS, 0x56, parcial ? 66 : 65, 0); // GS V 66/65 0 (corta após avançar)
    return this;
  }

  /** ESC p — pulso para abrir a gaveta de dinheiro (pino 2). */
  abrirGaveta(): this {
    this.bytes.push(ESC, 0x70, 0, 25, 250);
    return this;
  }

  /** Bytes prontos para enviar à impressora. */
  build(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

// ─── Formatação de linhas de cupom ───────────────────────────

/** Colunas de texto por largura de bobina (fonte padrão). */
export function colunasDaBobina(larguraMm: 58 | 80): number {
  return larguraMm === 58 ? 32 : 48;
}

/** Quebra um texto em linhas de no máximo `colunas` caracteres. */
export function quebrarTexto(texto: string, colunas: number): string[] {
  const linhas: string[] = [];
  for (const paragrafo of String(texto ?? '').split('\n')) {
    let resto = paragrafo.trim();
    if (!resto) { linhas.push(''); continue; }
    while (resto.length > colunas) {
      let corte = resto.lastIndexOf(' ', colunas);
      if (corte <= 0) corte = colunas;
      linhas.push(resto.slice(0, corte).trimEnd());
      resto = resto.slice(corte).trimStart();
    }
    linhas.push(resto);
  }
  return linhas;
}

/** "Rótulo ......... valor" alinhado nas duas pontas. */
export function linhaDuasColunas(esquerda: string, direita: string, colunas: number): string {
  const espaco = colunas - esquerda.length - direita.length;
  if (espaco >= 1) return esquerda + ' '.repeat(espaco) + direita;
  // Não cabe: esquerda quebrada e direita na última linha, à direita.
  const linhas = quebrarTexto(esquerda, colunas);
  const ultima = linhas[linhas.length - 1];
  if (ultima.length + 1 + direita.length <= colunas) {
    linhas[linhas.length - 1] =
      ultima + ' '.repeat(colunas - ultima.length - direita.length) + direita;
  } else {
    linhas.push(direita.padStart(colunas));
  }
  return linhas.join('\n');
}

/** Valor em reais no formato do cupom: "R$ 1.234,56". */
export function moeda(valor: number | null | undefined): string {
  const n = Number(valor ?? 0);
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
