import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ConfigFiscalLoja, DanfeNfce, NotaFiscal } from '../models/models';
import { environment } from '../../../environments/environment';

const API = environment.apiUrl;

/**
 * Contrato de API assumido com o back-end (módulo fiscal NFC-e,
 * em construção em paralelo — ajustar aqui se o back fechar
 * nomes diferentes, o resto do front não muda):
 *
 *   GET    /fiscal/config                → ConfigFiscalLoja da loja do header X-Loja-Id
 *   PUT    /fiscal/config                → salva ConfigFiscalLoja (sem CSC/certificado)
 *   POST   /fiscal/vendas/{vendaId}/nfce → emite a NFC-e da venda → NotaFiscal
 *   GET    /fiscal/vendas/{vendaId}/nfce → NotaFiscal da venda (404 = ainda sem nota)
 *   GET    /fiscal/nfce/{notaId}/danfe   → DanfeNfce (JSON p/ imprimir)
 *   POST   /fiscal/nfce/{notaId}/cancelar
 *          { motivo, autorizacaoEmail?, autorizacaoSenha? } → NotaFiscal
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

  obterConfig(): Observable<ConfigFiscalLoja> {
    return this.http.get<ConfigFiscalLoja>(`${API}/fiscal/config`).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui carregar a configuração fiscal.'))),
    );
  }

  salvarConfig(config: ConfigFiscalLoja): Observable<ConfigFiscalLoja> {
    // Nunca mandar segredo do front: só os campos públicos da loja.
    const { cnpj, inscricaoEstadual, regimeTributario, serieNfce, ambiente } = config;
    return this.http.put<ConfigFiscalLoja>(`${API}/fiscal/config`, {
      cnpj, inscricaoEstadual, regimeTributario, serieNfce, ambiente,
    }).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui salvar a configuração fiscal. Confira os dados e tente de novo.'))),
    );
  }

  emitirNfce(vendaId: number): Observable<NotaFiscal> {
    return this.http.post<NotaFiscal>(`${API}/fiscal/vendas/${vendaId}/nfce`, {}).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui emitir a nota agora. Tente de novo em instantes.'))),
    );
  }

  /** Nota da venda, ou null quando ainda não há nota (404 aqui não é erro). */
  notaDaVenda(vendaId: number): Observable<NotaFiscal | null> {
    return new Observable<NotaFiscal | null>(subscriber => {
      const sub = this.http.get<NotaFiscal>(`${API}/fiscal/vendas/${vendaId}/nfce`).subscribe({
        next: nota => { subscriber.next(nota); subscriber.complete(); },
        error: (err: HttpErrorResponse) => {
          if (err.status === 404 || err.status === 501) {
            subscriber.next(null);
            subscriber.complete();
          } else {
            subscriber.error(this.erroLimpo(err, 'Não consegui consultar a nota desta venda.'));
          }
        },
      });
      return () => sub.unsubscribe();
    });
  }

  obterDanfe(notaId: number): Observable<DanfeNfce> {
    return this.http.get<DanfeNfce>(`${API}/fiscal/nfce/${notaId}/danfe`).pipe(
      catchError(err => throwError(() => this.erroLimpo(err, 'Não consegui carregar os dados da nota para imprimir.'))),
    );
  }

  cancelarNfce(notaId: number, motivo: string,
               autorizacao?: { email: string; senha: string }): Observable<NotaFiscal> {
    return this.http.post<NotaFiscal>(`${API}/fiscal/nfce/${notaId}/cancelar`, {
      motivo,
      ...(autorizacao
        ? { autorizacaoEmail: autorizacao.email, autorizacaoSenha: autorizacao.senha }
        : {}),
    }).pipe(
      catchError(err => throwError(() => this.erroLimpo(err,
        'Você não tem autorização para esta operação. Autorização do gerente necessária.'))),
    );
  }

  /** Traduz erro HTTP para mensagem limpa, sem código nem jargão. */
  private erroLimpo(err: HttpErrorResponse, padrao: string): Error {
    if (err.status === 404 || err.status === 501) return new Error(MSG_FISCAL_INDISPONIVEL);
    const doServidor = err.error?.message || err.error?.erro;
    // Só aproveita a mensagem do servidor se ela não trouxer código técnico.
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
    case 'DENEGADA':     return 'Nota denegada';
    default:             return 'Sem nota';
  }
}
