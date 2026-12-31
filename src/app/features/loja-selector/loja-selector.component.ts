import {
  Component, OnInit, OnDestroy,
 inject,
  signal, computed
} from '@angular/core';
import { CommonModule, AsyncPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, takeUntil } from 'rxjs';
import { LojaService } from '../../core/services/services';
import { Loja } from '../../core/models/models';
import { TokenHelper } from '../../core/interceptors/auth.interceptor';

@Component({
  selector: 'app-loja-selector',
  standalone: true,
  imports: [
    CommonModule,
    AsyncPipe,
    MatButtonModule,
    MatMenuModule,
    MatIconModule,
    MatTooltipModule,
  ],
  template: `
    <div class="loja-selector-wrapper">

      <!-- ADMIN: botão ativo com menu -->
      @if (isAdmin()) {
        <button
          mat-raised-button
          color="primary"
          class="loja-btn"
          [matMenuTriggerFor]="menuLojas"
          [matTooltip]="lojaNomeAtual()"
          matTooltipPosition="below"
          aria-label="Selecionar loja"
        >
          <mat-icon>storefront</mat-icon>
          <span class="loja-nome">{{ lojaNomeAtual() }}</span>
          <mat-icon class="chevron">expand_more</mat-icon>
        </button>
      }

      <!-- GERENTE: botão desabilitado, mostra apenas a loja vinculada -->
      @if (!isAdmin()) {
        <button
          mat-raised-button
          class="loja-btn desabilitado"
          disabled
          matTooltip="Gerentes têm acesso apenas à sua loja"
          matTooltipPosition="below"
          aria-label="Loja vinculada"
        >
          <mat-icon>storefront</mat-icon>
          <span class="loja-nome">{{ lojaNomeAtual() }}</span>
          <mat-icon class="lock-icon">lock</mat-icon>
        </button>
      }

      <mat-menu #menuLojas="matMenu" xPosition="before">

        <div class="menu-header">
          <mat-icon>store</mat-icon>
          <span>Trocar Loja</span>
        </div>

        @for (loja of lojas(); track loja.id) {
          <button
            mat-menu-item
            (click)="selecionarLoja(loja)"
            [class.loja-ativa]="loja.id === (lojaService.lojaSelecionadaId$ | async)"
          >
            <mat-icon>
              {{ loja.id === (lojaService.lojaSelecionadaId$ | async)
                  ? 'check_circle'
                  : 'radio_button_unchecked' }}
            </mat-icon>
            <span>{{ loja.nome }}</span>
          </button>
        }

        @if (lojas().length === 0) {
          <button mat-menu-item disabled>
            <mat-icon>error_outline</mat-icon>
            <span>Nenhuma loja disponível</span>
          </button>
        }

      </mat-menu>
    </div>
  `,
  styles: [`
    .loja-selector-wrapper {
      display: flex;
      align-items: center;
    }

    .loja-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 40px;
      border-radius: 8px !important;
      font-weight: 600;
      font-size: 13px;
      letter-spacing: 0.3px;
      transition: box-shadow 0.2s ease;

      &:hover:not([disabled]) {
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18) !important;
      }

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        line-height: 18px;
      }
    }

    /* Botão desabilitado para GERENTE */
    .loja-btn.desabilitado {
      opacity: 0.65 !important;
      cursor: not-allowed !important;
      background: rgba(0,0,0,0.08) !important;
      color: rgba(0,0,0,0.45) !important;
      box-shadow: none !important;
    }

    .lock-icon {
      font-size: 14px !important;
      width: 14px !important;
      height: 14px !important;
      opacity: 0.5;
      margin-left: -2px;
    }

    .loja-nome {
      max-width: 130px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .chevron {
      font-size: 16px !important;
      width: 16px !important;
      height: 16px !important;
      margin-left: -4px;
      opacity: 0.7;
    }

    .menu-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 16px 8px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      opacity: 0.5;
      pointer-events: none;
      user-select: none;

      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
      }
    }

    ::ng-deep .loja-ativa {
      font-weight: 700 !important;
      background: rgba(21, 101, 192, 0.06) !important;
      mat-icon { color: #1565c0 !important; }
    }

    @media (max-width: 600px) {
      .loja-nome, .chevron { display: none; }
      .loja-btn {
        min-width: 40px !important;
        padding: 0 8px !important;
      }
    }
  `],
})
export class LojaSelectorComponent implements OnInit, OnDestroy {

  readonly lojaService = inject(LojaService);
  private readonly destroy$ = new Subject<void>();

  lojas         = signal<Loja[]>([]);
  lojaNomeAtual = signal('Selecionar Loja');

  // Só ADMIN pode trocar de loja
  isAdmin = computed(() => TokenHelper.getUser()?.perfil === 'ADMIN');

  ngOnInit(): void {
    this.lojaService.listar()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (lista) => {
          this.lojas.set(lista);

          const idSalvo = this.lojaService.getLojaSelecionadaId();
          const lojaSalva = lista.find(l => l.id === idSalvo);
          if (lojaSalva) {
            this.lojaNomeAtual.set(lojaSalva.nome);
          } else if (lista.length > 0) {
            // Sem loja salva (ou salva de outra conta): seleciona a primeira
            // da lista. Para GERENTE/OPERADOR a lista só traz a própria loja,
            // então eles já entram com a loja certa selecionada.
            this.lojaService.setLojaSelecionada(lista[0].id);
            this.lojaNomeAtual.set(lista[0].nome);
          }
        },
        error: () => console.error('[LojaSelector] Falha ao carregar lojas.')
      });

    this.lojaService.lojaSelecionadaId$
      .pipe(takeUntil(this.destroy$))
      .subscribe((id: number | null) => {
        const loja = this.lojas().find(l => l.id === id);
        this.lojaNomeAtual.set(loja?.nome ?? 'Selecionar Loja');
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  selecionarLoja(loja: Loja): void {
    // Dupla proteção — só executa se for ADMIN
    if (!this.isAdmin()) return;
    this.lojaService.setLojaSelecionada(loja.id);
    this.lojaNomeAtual.set(loja.nome);
  }
}