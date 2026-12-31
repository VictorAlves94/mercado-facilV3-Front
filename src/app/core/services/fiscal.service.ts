import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, map, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ConfigFiscalLoja, DanfeNfce, NotaFiscal, ProdutoFiscal } from '../models/models';
import { LojaService } from './services';
import { environment } from '../../../environments/environment';

const API = environment.apiUrl;

/**
 * Contrato real do back-end (módulo fiscal NFC-e, PR #6):
 *
 *   GET    /fiscal/lojas/{lojaId}/configuracao   → ConfigFiscalLoja
 *   PUT    /fiscal/lojas/{lojaId}/configuracao   → salva (sem CSC/certificado)
 *   GET    /fiscal/produtos/{produtoId}          → ProdutoFiscal
 *   PUT    /fiscal/produtos/{produtoId}          → salva ProdutoFiscal
 *   POST   /fiscal/vendas/{vendaId}/emitir       → emite a NFC-e → NotaFiscal
 *   GET    /fiscal/notas?lojaId=                 → notas da loja
 *   GET    /fiscal/notas/{notaId}/danfe          → DanfeNfce (JSON p/ imprimir)
 *   POST   /fiscal/notas/{notaId}/cancelar       → { justificativa } → NotaFiscal
 *          (só ADMIN/GERENTE logado; operador não cancela)
 *
 * Enquanto o back não tiver o módulo (404/501), tudo aqui vira a
 * mensagem limpa "O módulo fiscal ainda não está disponível." —
 * nada de código de erro na tela do operador.
 */
export const MSG_FISCAL_INDISPONIVEL =
  'O módulo fiscal ainda não está disponível. A venda continua normal, sem nota por enquanto.';

@Injectable({ providedIn: 'root' })
export class FiscalService {
  private http = inject(HttpClient);
  private lojaService = inject(LojaService);

  private lojaId(): number {
    const id = this.lojaService.getLojaSelecionadaId();
    if (id === null) throw new Error('Selecione uma loja para continuar.');
    return id;
  }

  obterConfig(): Observable<ConfigFiscalLoja> {
    return this.http.get<ConfigFiscalLoja>(`${API}/fiscal/lojas/${this.lojaId()}/configuracao`).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui carregar a configuração fiscal.'))),
    );
  }

  salvarConfig(config: ConfigFiscalLoja): Observable<ConfigFiscalLoja> {
    // Nunca mandar segredo do front: só os campos públicos da loja.
    const {
      cnpj, inscricaoEstadual, razaoSocial, nomeFantasia, logradouro,
      numeroEndereco, complemento, bairro, codigoMunicipioIbge, municipio,
      uf, cep, telefone, regimeTributario, serie, proximoNumero, ambiente, cscId,
    } = config;
    return this.http.put<ConfigFiscalLoja>(`${API}/fiscal/lojas/${this.lojaId()}/configuracao`, {
      cnpj, inscricaoEstadual, razaoSocial, nomeFantasia, logradouro,
      numeroEndereco, complemento, bairro, codigoMunicipioIbge, municipio,
      uf, cep, telefone, regimeTributario, serie, proximoNumero, ambiente, cscId,
    }).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui salvar a configuração fiscal. Confira os dados e tente de novo.'))),
    );
  }

  obterProdutoFiscal(produtoId: number): Observable<ProdutoFiscal | null> {
    return new Observable<ProdutoFiscal | null>(subscriber => {
      const sub = this.http.get<ProdutoFiscal>(`${API}/fiscal/produtos/${produtoId}`).subscribe({
        next: pf => { subscriber.next(pf); subscriber.complete(); },
        error: (err: HttpErrorResponse) => {
          if (err.status === 404 || err.status === 501) {
            subscriber.next(null);
            subscriber.complete();
          } else {
            subscriber.error(this.erroLimpo(err, 'Não consegui carregar os dados fiscais do produto.'));
          }
        },
      });
      return () => sub.unsubscribe();
    });
  }

  salvarProdutoFiscal(produtoId: number, dados: ProdutoFiscal): Observable<ProdutoFiscal> {
    return this.http.put<ProdutoFiscal>(`${API}/fiscal/produtos/${produtoId}`, dados).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Produto salvo, mas os dados fiscais não. Confira NCM, CFOP e origem com o contador.'))),
    );
  }

  emitirNfce(vendaId: number): Observable<NotaFiscal> {
    return this.http.post<NotaFiscal>(`${API}/fiscal/vendas/${vendaId}/emitir`, { contingencia: false }).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui emitir a nota agora. Tente de novo em instantes.'))),
    );
  }

  /** Nota mais recente da venda, ou null quando ainda não há nota. */
  notaDaVenda(vendaId: number): Observable<NotaFiscal | null> {
    const lojaId = this.lojaService.getLojaSelecionadaId();
    const url = lojaId !== null ? `${API}/fiscal/notas?lojaId=${lojaId}` : `${API}/fiscal/notas`;
    return this.http.get<NotaFiscal[]>(url).pipe(
      map(notas => notas.filter(n => n.vendaId === vendaId)
        .sort((a, b) => b.id - a.id)[0] ?? null),
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui consultar a nota desta venda.'))),
    );
  }

  obterDanfe(notaId: number): Observable<DanfeNfce> {
    return this.http.get<DanfeNfce>(`${API}/fiscal/notas/${notaId}/danfe`).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui carregar os dados da nota para imprimir.'))),
    );
  }

  cancelarNfce(notaId: number, justificativa: string): Observable<NotaFiscal> {
    return this.http.post<NotaFiscal>(`${API}/fiscal/notas/${notaId}/cancelar`, { justificativa }).pipe(
      catchError(err => throwError(() => this.erroLimpo(err,
        'Você não tem autorização para esta operação. Só gerente ou administrador logado pode cancelar a nota.'))),
    );
  }

  /** Traduz erro HTTP para mensagem limpa, sem código nem jargão. */
  private erroLimpo(err: HttpErrorResponse, padrao: string): Error {
    if (err.status === 404 || err.status === 501) return new Error(MSG_FISCAL_INDISPONIVEL);
    const doServidor = err.error?.message || err.error?.erro;
    if (typeof doServidor === 'string' && doServidor.trim() && !/\b(400|401|403|404|500)\b/.test(doServidor)) {
      return new Error(doServidor);
    }
    return new Error(padrao);
  }
}

/** Rótulo amigável do status da nota. */
export function rotuloStatusNota(status: string | undefined): string {
  switch (status) {
    case 'AUTORIZADA':   return 'Nota autorizada';
    case 'CONTINGENCIA': return 'Nota em contingência';
    case 'REJEITADA':    return 'Nota rejeitada';
    case 'CANCELADA':    return 'Nota cancelada';
    case 'PENDENTE':     return 'Nota aguardando retorno';
    default:             return 'Sem nota';
  }
}
