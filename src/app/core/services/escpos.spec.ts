import {
  EscPosBuilder, colunasDaBobina, linhaDuasColunas, moeda, quebrarTexto, textoParaBytes,
} from './escpos';

describe('ESC/POS', () => {
  it('inicializa e seleciona a codepage WPC1252', () => {
    const bytes = new EscPosBuilder().inicializar().build();
    expect(Array.from(bytes)).toEqual([0x1b, 0x40, 0x1b, 0x74, 16]);
  });

  it('converte acentos do português para WPC1252', () => {
    // á ç ã õ é
    expect(textoParaBytes('áçãõé')).toEqual([0xe1, 0xe7, 0xe3, 0xf5, 0xe9]);
    expect(textoParaBytes('—')).toEqual([0x97]);
    expect(textoParaBytes('😀')).toEqual([0x3f]);
  });

  it('negrito, alinhamento e tamanho geram os comandos certos', () => {
    const bytes = Array.from(new EscPosBuilder()
      .alinhar('centro').negrito(true).tamanho(2, 2).linha('TOTAL').build());
    expect(bytes.slice(0, 9)).toEqual([
      0x1b, 0x61, 1, // centro
      0x1b, 0x45, 1, // negrito
      0x1d, 0x21, 0x11, // 2x2
    ]);
    expect(bytes[bytes.length - 1]).toBe(0x0a);
  });

  it('QR Code nativo guarda os dados e manda imprimir', () => {
    const bytes = Array.from(new EscPosBuilder().qrCode('https://exemplo.br/nfce').build());
    // GS ( k ... 1 P 0 <dados> ... GS ( k 3 0 1 Q 0
    const texto = String.fromCharCode(...bytes);
    expect(texto).toContain('https://exemplo.br/nfce');
    expect(bytes.slice(-8)).toEqual([0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30]);
  });

  it('corte parcial/total e gaveta', () => {
    expect(Array.from(new EscPosBuilder().cortar(true).build()).slice(-4))
      .toEqual([0x1d, 0x56, 66, 0]);
    expect(Array.from(new EscPosBuilder().cortar(false).build()).slice(-4))
      .toEqual([0x1d, 0x56, 65, 0]);
    expect(Array.from(new EscPosBuilder().abrirGaveta().build()))
      .toEqual([0x1b, 0x70, 0, 25, 250]);
  });

  it('colunas por bobina e formatação de linhas', () => {
    expect(colunasDaBobina(58)).toBe(32);
    expect(colunasDaBobina(80)).toBe(48);
    expect(linhaDuasColunas('Troco', 'R$ 5,00', 20)).toBe('Troco        R$ 5,00');
    expect(quebrarTexto('um dois tres quatro', 7)).toEqual(['um dois', 'tres', 'quatro']);
    expect(moeda(1234.5)).toBe('R$ 1.234,50');
  });
});
