import { Component, inject, signal, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator } from '@angular/material/paginator';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialogModule } from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, takeUntil, debounceTime, distinctUntilChanged } from 'rxjs';
import { ProdutoService, CategoriaService, LojaService } from '../../core/services/services';
import { FiscalService } from '../../core/services/fiscal.service';
import { Produto, Categoria, AlertasEstoque } from '../../core/models/models';
import { LojaSelectorComponent } from '../loja-selector/loja-selector.component';

@Component({
  selector: 'app-produtos',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatTableModule, MatPaginatorModule,
    MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule,
    MatDialogModule, MatSelectModule, MatSnackBarModule, MatChipsModule,
    MatTabsModule, MatTooltipModule, CurrencyPipe, DatePipe, LojaSelectorComponent],
  template: `
<div class="mf-page">
  <div class="mf-section-header">
    <div>
      <h1 class="mf-page-title">Produtos</h1>
      <p class="mf-page-subtitle">{{ totalElementos() }} produto(s) cadastrado(s)</p>
    </div>
    <button mat-flat-button color="primary" (click)="abrirForm()">
      <mat-icon>add</mat-icon> Novo Produto
    </button>
  </div>

  <!-- Alertas -->
  @if (alertas() && alertas()!.totalAlertas > 0) {
    <mat-tab-group class="alertas-tabs" style="margin-bottom:1rem">
      @if (alertas()!.estoqueZerado.length) {
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon color="warn">block</mat-icon>&nbsp;
            Zerados ({{ alertas()!.estoqueZerado.length }})
          </ng-template>
          <div class="alerta-list">
            @for (p of alertas()!.estoqueZerado; track p.id) {
              <div class="alerta-item danger">
                <strong>{{ p.nome }}</strong>
                <span class="mf-badge danger">Sem estoque</span>
              </div>
            }
          </div>
        </mat-tab>
      }
      @if (alertas()!.estoqueBaixo.length) {
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon style="color:var(--mf-amber)">warning</mat-icon>&nbsp;
            Estoque Baixo ({{ alertas()!.estoqueBaixo.length }})
          </ng-template>
          <div class="alerta-list">
            @for (p of alertas()!.estoqueBaixo; track p.id) {
              <div class="alerta-item warning">
                <strong>{{ p.nome }}</strong>
                <span>{{ p.quantidadeEstoque }} un</span>
              </div>
            }
          </div>
        </mat-tab>
      }
      @if (alertas()!.vencidos.length) {
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon color="warn">event_busy</mat-icon>&nbsp;
            Vencidos ({{ alertas()!.vencidos.length }})
          </ng-template>
          <div class="alerta-list">
            @for (p of alertas()!.vencidos; track p.id) {
              <div class="alerta-item danger">
                <strong>{{ p.nome }}</strong>
                <span>{{ p.dataValidade | date:'dd/MM/yyyy' }}</span>
              </div>
            }
          </div>
        </mat-tab>
      }
    </mat-tab-group>
  }

  <!-- Busca -->
  <div class="mf-card" style="margin-bottom:1rem;padding:1rem">
    <div style="display:flex;gap:.75rem;flex-wrap:wrap">
      <mat-form-field appearance="outline" style="flex:1;min-width:200px;margin-bottom:-1.25em">
        <mat-label>Buscar produto</mat-label>
        <input matInput (input)="onBusca($event)" placeholder="Nome ou código de barras">
        <mat-icon matSuffix>search</mat-icon>
      </mat-form-field>
      <mat-form-field appearance="outline" style="min-width:160px;margin-bottom:-1.25em">
        <mat-label>Categoria</mat-label>
        <mat-select (selectionChange)="onCategoria($event.value)">
          <mat-option [value]="null">Todas</mat-option>
          @for (c of categorias(); track c.id) {
            <mat-option [value]="c.id">{{ c.nome }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <app-loja-selector></app-loja-selector>
    </div>
  </div>

  <!-- Tabela -->
  <div class="mf-card" style="padding:0;overflow:hidden">
    <table mat-table [dataSource]="dataSource" class="w-full">

      <ng-container matColumnDef="nome">
        <th mat-header-cell *matHeaderCellDef>Produto</th>
        <td mat-cell *matCellDef="let p">
          <div class="prod-nome">{{ p.nome }}</div>
          <div class="prod-cat">{{ p.categoriaNome }}</div>
        </td>
      </ng-container>

      <ng-container matColumnDef="codigoBarras">
        <th mat-header-cell *matHeaderCellDef>Código</th>
        <td mat-cell *matCellDef="let p">
          <code style="font-size:.75rem;color:var(--mf-gray-500)">{{ p.codigoBarras || '—' }}</code>
        </td>
      </ng-container>

      <ng-container matColumnDef="estoque">
        <th mat-header-cell *matHeaderCellDef>Estoque</th>
        <td mat-cell *matCellDef="let p">
          <span [class]="p.estoqueZerado ? 'mf-badge danger' : p.estoqueBaixo ? 'mf-badge warning' : 'mf-badge success'">
            {{ p.quantidadeEstoque }} un
          </span>
        </td>
      </ng-container>

      <ng-container matColumnDef="precos">
        <th mat-header-cell *matHeaderCellDef>Custo / Venda</th>
        <td mat-cell *matCellDef="let p">
          <div class="preco-custo">{{ p.precoCusto | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</div>
          <div class="preco-venda">{{ p.precoVenda | currency:'BRL':'symbol':'1.2-2':'pt-BR' }}</div>
        </td>
      </ng-container>

      <ng-container matColumnDef="margem">
        <th mat-header-cell *matHeaderCellDef>Margem</th>
        <td mat-cell *matCellDef="let p">
          <span [style.color]="p.margem > 20 ? 'var(--mf-green)' : 'var(--mf-amber)'"
                style="font-weight:600;font-family:var(--mf-mono)">
            {{ p.margem | number:'1.1-1' }}%
          </span>
        </td>
      </ng-container>

      <ng-container matColumnDef="validade">
        <th mat-header-cell *matHeaderCellDef>Validade</th>
        <td mat-cell *matCellDef="let p">
          @if (p.dataValidade) {
            <span [class]="p.vencido ? 'mf-badge danger' : p.validadeProxima ? 'mf-badge warning' : 'mf-badge neutral'">
              {{ p.dataValidade | date:'dd/MM/yyyy' }}
            </span>
          } @else { <span style="color:var(--mf-gray-300)">—</span> }
        </td>
      </ng-container>

      <ng-container matColumnDef="acoes">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let p">
          <div style="display:flex;gap:4px;justify-content:flex-end">
            <button mat-icon-button (click)="abrirForm(p)" matTooltip="Editar">
              <mat-icon style="font-size:18px">edit</mat-icon>
            </button>
            <button mat-icon-button (click)="abrirAjuste(p)" matTooltip="Ajustar estoque">
              <mat-icon style="font-size:18px">tune</mat-icon>
            </button>
            <button mat-icon-button color="warn" (click)="desativar(p)" matTooltip="Desativar">
              <mat-icon style="font-size:18px">delete_outline</mat-icon>
            </button>
          </div>
        </td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols;" class="produto-row"></tr>
    </table>

    @if (loading()) {
      <div style="padding:3rem;text-align:center;color:var(--mf-gray-400)">
        Carregando produtos...
      </div>
    }
    @if (!loading() && dataSource.data.length === 0) {
      <div style="padding:3rem;text-align:center;color:var(--mf-gray-400)">
        <mat-icon style="font-size:48px;width:48px;height:48px;margin-bottom:.5rem">inventory_2</mat-icon>
        <p>Nenhum produto encontrado</p>
      </div>
    }

    <mat-paginator [length]="totalElementos()" [pageSize]="20"
                   (page)="onPage($event)" showFirstLastButtons></mat-paginator>
  </div>

  <!-- Form inline -->
  @if (showForm()) {
    <div class="form-overlay" (click)="fecharForm()"></div>
    <div class="form-drawer">
      <div class="drawer-header">
        <h2>{{ editingId() ? 'Editar Produto' : 'Novo Produto' }}</h2>
        <button mat-icon-button (click)="fecharForm()"><mat-icon>close</mat-icon></button>
      </div>
      <form [formGroup]="produtoForm" (ngSubmit)="salvar()" class="drawer-form">
        <mat-form-field appearance="outline" floatLabel="always"><mat-label>Nome</mat-label>
          <input matInput formControlName="nome">

@if (produtoForm.get('nome')?.hasError('required')) {
  <mat-error>Nome é obrigatório</mat-error>
}

@if (produtoForm.get('nome')?.hasError('minlength')) {
  <mat-error>Nome deve ter pelo menos 2 caracteres</mat-error>
}
        </mat-form-field>
        <mat-form-field appearance="outline" floatLabel="always"><mat-label>Código de Barras</mat-label>
          <input matInput formControlName="codigoBarras">
        </mat-form-field>
        <mat-form-field appearance="outline" floatLabel="always"><mat-label>Categoria</mat-label>
          <mat-select formControlName="categoriaId">
            <mat-option [value]="null">Sem categoria</mat-option>
            @for (c of categorias(); track c.id) {
              <mat-option [value]="c.id">{{ c.nome }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <div class="form-row">
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>Preço de Custo *</mat-label>
            <input matInput type="number" step="0.01" formControlName="precoCusto">
            <span matTextPrefix>R$&nbsp;</span>
          </mat-form-field>
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>Preço de Venda *</mat-label>
            <input matInput type="number" step="0.01" formControlName="precoVenda">
            <span matTextPrefix>R$&nbsp;</span>
          </mat-form-field>
        </div>
        <div class="form-row">
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>Qtd Estoque</mat-label>
            <input matInput type="number" formControlName="quantidadeEstoque">
          </mat-form-field>
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>Estoque Mínimo</mat-label>
            <input matInput type="number" formControlName="estoqueMinimo">
          </mat-form-field>
        </div>
        <mat-form-field appearance="outline" floatLabel="always"><mat-label>Data de Validade</mat-label>
          <input matInput type="date" formControlName="dataValidade">
        </mat-form-field>
        <mat-form-field appearance="outline" floatLabel="always"><mat-label>Descrição</mat-label>
          <textarea matInput formControlName="descricao" rows="2"></textarea>
        </mat-form-field>
        <h3 class="fiscal-titulo">Dados fiscais (NFC-e)</h3>
        <p class="fiscal-ajuda">
          Necessários para emitir a nota. Na dúvida dos códigos, confirme com o contador.
          Pode deixar vazio enquanto a loja não emite nota.
        </p>
        <div class="form-row">
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>NCM</mat-label>
            <input matInput formControlName="ncm" placeholder="0000.00.00" inputmode="numeric"
                   (input)="mascararNcm($event)">
            @if (produtoForm.get('ncm')?.hasError('pattern')) {
              <mat-error>NCM tem 8 números (ex.: 2202.10.00)</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>CFOP</mat-label>
            <input matInput formControlName="cfop" placeholder="5102" inputmode="numeric" maxlength="4"
                   (input)="soNumeros($event, 'cfop', 4)">
            @if (produtoForm.get('cfop')?.hasError('pattern')) {
              <mat-error>CFOP tem 4 números (venda dentro do estado costuma ser 5102)</mat-error>
            }
          </mat-form-field>
        </div>
        <div class="form-row">
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>CSOSN (Simples Nacional)</mat-label>
            <input matInput formControlName="csosn" placeholder="102" inputmode="numeric" maxlength="3"
                   (input)="soNumeros($event, 'csosn', 3)">
            @if (produtoForm.get('csosn')?.hasError('pattern')) {
              <mat-error>CSOSN tem 3 números (ex.: 102)</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>CST (outros regimes)</mat-label>
            <input matInput formControlName="cst" placeholder="00" inputmode="numeric" maxlength="3"
                   (input)="soNumeros($event, 'cst', 3)">
            @if (produtoForm.get('cst')?.hasError('pattern')) {
              <mat-error>CST tem 2 ou 3 números (ex.: 00)</mat-error>
            }
          </mat-form-field>
        </div>
        <mat-form-field appearance="outline" floatLabel="always"><mat-label>Origem da mercadoria</mat-label>
          <mat-select formControlName="origem">
            <mat-option [value]="null">Não informar</mat-option>
            <mat-option [value]="0">0 — Nacional</mat-option>
            <mat-option [value]="1">1 — Estrangeira (importação direta)</mat-option>
            <mat-option [value]="2">2 — Estrangeira (comprada no Brasil)</mat-option>
            <mat-option [value]="3">3 — Nacional com parte importada</mat-option>
            <mat-option [value]="4">4 — Nacional, processo produtivo básico</mat-option>
            <mat-option [value]="5">5 — Nacional com pouca importação</mat-option>
            <mat-option [value]="6">6 — Estrangeira sem similar nacional</mat-option>
            <mat-option [value]="7">7 — Estrangeira comprada no Brasil, sem similar</mat-option>
            <mat-option [value]="8">8 — Nacional com muita importação</mat-option>
          </mat-select>
        </mat-form-field>
        <div class="form-row">
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>Alíquota ICMS %</mat-label>
            <input matInput type="number" step="0.01" min="0" max="100" formControlName="aliquotaIcms">
          </mat-form-field>
          <mat-form-field appearance="outline" floatLabel="always"><mat-label>Alíquota PIS %</mat-label>
            <input matInput type="number" step="0.01" min="0" max="100" formControlName="aliquotaPis">
          </mat-form-field>
        </div>
        <mat-form-field appearance="outline" floatLabel="always"><mat-label>Alíquota COFINS %</mat-label>
          <input matInput type="number" step="0.01" min="0" max="100" formControlName="aliquotaCofins">
        </mat-form-field>

        <div style="display:flex;gap:.5rem;justify-content:flex-end;margin-top:.5rem">
          <button mat-stroked-button type="button" (click)="fecharForm()">Cancelar</button>
          <button mat-flat-button color="primary" type="submit" [disabled]="produtoForm.invalid || saving()">
            {{ saving() ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>
      </form>
    </div>
  }
</div>
  `,
  styles: [`
    .prod-nome { font-weight: 500; color: var(--mf-gray-800); }
    .prod-cat  { font-size: .75rem; color: var(--mf-gray-400); }
    .preco-custo { font-size: .75rem; color: var(--mf-gray-400); font-family: var(--mf-mono); }
    .preco-venda { font-size: .9rem; font-weight: 600; color: var(--mf-gray-800); font-family: var(--mf-mono); }
    .produto-row:hover { background: var(--mf-gray-50); }
    .alerta-list { padding: .75rem 1rem; display: flex; flex-direction: column; gap: .5rem; }
    .alerta-item {
      display: flex; justify-content: space-between; align-items: center;
      padding: .5rem .75rem; border-radius: 6px; font-size: .875rem;
      &.danger  { background: var(--mf-red-light);   color: var(--mf-red);   }
      &.warning { background: var(--mf-amber-light); color: var(--mf-amber); }
    }
    .form-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.3); z-index: 200; }
    .form-drawer {
      position: fixed; top: 0; right: 0; bottom: 0; width: 420px;
      background: white; z-index: 201; box-shadow: var(--mf-shadow-lg);
      display: flex; flex-direction: column; animation: slideIn .2s ease;
      @media (max-width: 480px) { width: 100%; }
    }
    @keyframes slideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
    .drawer-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 1.25rem 1.5rem; border-bottom: 1px solid var(--mf-border);
      h2 { font-size: 1rem; font-weight: 600; }
    }
    .drawer-form {
      padding: 1.25rem 1.5rem; overflow-y: auto; flex: 1;
      display: flex; flex-direction: column; gap: .1rem;
      mat-form-field { width: 100%; }
    }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
    .fiscal-titulo { font-size: .95rem; font-weight: 700; margin: 1rem 0 .25rem;
                     padding-top: 1rem; border-top: 1px solid var(--mf-border); }
    .fiscal-ajuda { font-size: .8rem; color: var(--mf-gray-500); margin: 0 0 .75rem; }
    .alertas-tabs ::ng-deep .mat-mdc-tab-body-wrapper { padding: 0; }
    .w-full { width: 100%; }
    @media (max-width: 1024px) {
  .mf-section-header {
    flex-direction: column;
    align-items: stretch !important;
    gap: 1rem;
  }

  .mf-section-header button {
    width: 100%;
  }
}

@media (max-width: 768px) {
  .mf-card {
    overflow-x: auto;
  }

  table {
    min-width: 760px;
  }

  mat-paginator {
    min-width: 760px;
  }

  .form-row {
    grid-template-columns: 1fr;
  }

  .drawer-header {
    padding: 1rem;
  }

  .drawer-form {
    padding: 1rem;
  }

  .alerta-item {
    flex-direction: column;
    align-items: flex-start;
    gap: .35rem;
  }
}
  `]
})
export class ProdutosComponent implements OnInit, OnDestroy {
  private produtoSvc   = inject(ProdutoService);
  private categoriaSvc = inject(CategoriaService);
  private lojaService  = inject(LojaService);
  private fiscalSvc    = inject(FiscalService);
  private snack        = inject(MatSnackBar);
  private fb           = inject(FormBuilder);
  private destroy$     = new Subject<void>();

  cols = ['nome', 'codigoBarras', 'estoque', 'precos', 'margem', 'validade', 'acoes'];
  dataSource = new MatTableDataSource<Produto>();

  loading        = signal(true);
  saving         = signal(false);
  showForm       = signal(false);
  editingId      = signal<number | null>(null);
  totalElementos = signal(0);
  categorias     = signal<Categoria[]>([]);
  alertas        = signal<AlertasEstoque | null>(null);

  private busca$         = new Subject<string>();
  private buscaAtual     = '';
  private categoriaAtual : number | null = null;
  private lojaAtual      : number | null = null;
  private paginaAtual    = 0;

  produtoForm = this.fb.group({
    nome:              ['', [Validators.required, Validators.minLength(2)]],
    codigoBarras:      ['',[Validators.maxLength(50)]],
    descricao:         ['', [Validators.maxLength(255)]],
    categoriaId:       this.fb.control<number | null>(null),
    quantidadeEstoque: [0,  [Validators.required, Validators.min(0)]],
    estoqueMinimo:     [10  ,[Validators.required, Validators.min(0)]],
    precoCusto:        [0,  [Validators.required, Validators.min(0.01)]],
    precoVenda:        [0,  [Validators.required, Validators.min(0.01)]],
    dataValidade:      [''],
    // Fiscais (opcionais): vazio = produto ainda sem dado fiscal
    ncm:           ['', [Validators.pattern(/^\d{4}\.?\d{2}\.?\d{2}$/)]],
    cfop:          ['', [Validators.pattern(/^\d{4}$/)]],
    csosn:         ['', [Validators.pattern(/^\d{3}$/)]],
    cst:           ['', [Validators.pattern(/^\d{2,3}$/)]],
    origem:        this.fb.control<number | null>(null),
    aliquotaIcms:  this.fb.control<number | null>(null, [Validators.min(0), Validators.max(100)]),
    aliquotaPis:   this.fb.control<number | null>(null, [Validators.min(0), Validators.max(100)]),
    aliquotaCofins: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(100)])
  });

  mascararNcm(event: Event): void {
    const input = event.target as HTMLInputElement;
    const d = input.value.replace(/\D/g, '').slice(0, 8);
    input.value = d.replace(/^(\d{4})(\d)/, '$1.$2').replace(/^(\d{4}\.\d{2})(\d)/, '$1.$2');
    this.produtoForm.get('ncm')?.setValue(input.value, { emitEvent: false });
    this.produtoForm.get('ncm')?.updateValueAndValidity({ emitEvent: false });
  }

  soNumeros(event: Event, campo: string, maximo: number): void {
    const input = event.target as HTMLInputElement;
    input.value = input.value.replace(/\D/g, '').slice(0, maximo);
    this.produtoForm.get(campo)?.setValue(input.value, { emitEvent: false });
    this.produtoForm.get(campo)?.updateValueAndValidity({ emitEvent: false });
  }

  ngOnInit() {
    this.carregarCategorias();

    this.busca$.pipe(debounceTime(400), distinctUntilChanged())
      .subscribe(b => { this.buscaAtual = b; this.paginaAtual = 0; this.carregarProdutos(); });

    // Recarrega automaticamente ao trocar de loja
    this.lojaService.lojaSelecionadaId$
      .pipe(takeUntil(this.destroy$))
      .subscribe(id => {
        if (id !== null) {
          this.lojaAtual  = id;
          this.paginaAtual = 0;
          this.carregarProdutos();
          this.carregarAlertas();
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  carregarProdutos() {
    this.loading.set(true);
    this.produtoSvc.listar(
      this.buscaAtual  || undefined,
      this.categoriaAtual ?? undefined,
      this.paginaAtual,
      20,
      this.lojaAtual   ?? undefined
    ).subscribe({
      next:  p  => { this.dataSource.data = p.content; this.totalElementos.set(p.totalElementos); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }

  carregarCategorias() { this.categoriaSvc.listar().subscribe(c => this.categorias.set(c)); }
  carregarAlertas()    { this.produtoSvc.getAlertas().subscribe(a => this.alertas.set(a)); }

  onBusca(e: Event)          { this.busca$.next((e.target as HTMLInputElement).value); }
  onCategoria(id: number | null) { this.categoriaAtual = id; this.paginaAtual = 0; this.carregarProdutos(); }
  onPage(e: any)             { this.paginaAtual = e.pageIndex; this.carregarProdutos(); }

  abrirForm(p?: Produto) {
    this.editingId.set(p?.id ?? null);
    if (p) {
      this.produtoForm.patchValue({
        ...p,
        dataValidade: p.dataValidade?.substring(0, 10) ?? '',
        ncm: '', cfop: '', csosn: '', cst: '', origem: null,
        aliquotaIcms: null, aliquotaPis: null, aliquotaCofins: null,
      });
      // Dados fiscais ficam em endpoint separado no back-end.
      this.fiscalSvc.obterProdutoFiscal(p.id).subscribe({
        next: pf => {
          if (!pf || this.editingId() !== p.id) return;
          this.produtoForm.patchValue({
            ncm: pf.ncm ? pf.ncm.replace(/\D/g, '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3') : '',
            cfop: pf.cfop ?? '', csosn: pf.csosnIcms ?? '', cst: pf.cstIcms ?? '',
            origem: pf.origem !== undefined && pf.origem !== null && pf.origem !== ''
              ? Number(pf.origem) : null,
            aliquotaIcms: pf.aliquotaIcms ?? null,
            aliquotaPis: pf.aliquotaPis ?? null,
            aliquotaCofins: pf.aliquotaCofins ?? null,
          });
        },
        error: () => { /* sem módulo fiscal: campos ficam vazios */ },
      });
    } else {
    this.produtoForm.reset({
  quantidadeEstoque: 0,
  estoqueMinimo: 10,
  precoCusto: 0,
  precoVenda: 0,
  ncm: '', cfop: '', csosn: '', cst: '', origem: null,
  aliquotaIcms: null, aliquotaPis: null, aliquotaCofins: null
});
    }
    this.showForm.set(true);
  }

  fecharForm() { this.showForm.set(false); }

  salvar() {
    if (this.produtoForm.invalid) {
  this.produtoForm.markAllAsTouched();
  return;
}
    this.saving.set(true);
    const req = { ...this.produtoForm.value } as any;
    // Fiscal é endpoint separado: tira do produto e salva depois, se preenchido.
    const fiscal = {
      ncm: String(req.ncm ?? '').replace(/\D/g, ''),
      cfop: String(req.cfop ?? '').replace(/\D/g, ''),
      csosnIcms: String(req.csosn ?? '').replace(/\D/g, '') || undefined,
      cstIcms: String(req.cst ?? '').replace(/\D/g, '') || undefined,
      origem: req.origem === null || req.origem === undefined ? '' : String(req.origem),
      aliquotaIcms: req.aliquotaIcms ?? undefined,
      aliquotaPis: req.aliquotaPis ?? undefined,
      aliquotaCofins: req.aliquotaCofins ?? undefined,
    };
    for (const campo of ['ncm', 'cfop', 'csosn', 'cst', 'origem',
                         'aliquotaIcms', 'aliquotaPis', 'aliquotaCofins']) {
      delete req[campo];
    }
    const obs = this.editingId()
      ? this.produtoSvc.atualizar(this.editingId()!, req)
      : this.produtoSvc.criar(req);
    obs.subscribe({
      next:  (produtoSalvo) => {
        const concluir = (msg: string) => {
          this.snack.open(msg, '', { duration: 4000 });
          this.fecharForm(); this.carregarProdutos(); this.carregarAlertas(); this.saving.set(false);
        };
        if (fiscal.ncm && fiscal.cfop && fiscal.origem !== '') {
          this.fiscalSvc.salvarProdutoFiscal(produtoSalvo.id, fiscal).subscribe({
            next: () => concluir('Produto e dados fiscais salvos com sucesso!'),
            error: (err: Error) => concluir(err.message),
          });
        } else if (fiscal.ncm || fiscal.cfop) {
          concluir('Produto salvo. Para a nota, complete NCM, CFOP e origem nos dados fiscais.');
        } else {
          concluir('Produto salvo com sucesso!');
        }
      },
      error: err => {
        this.snack.open(err.error?.message || 'Erro ao salvar produto', '', { duration: 4000 });
        this.saving.set(false);
      }
    });
  }

  abrirAjuste(p: Produto) {
    const qtd = parseInt(prompt(`Ajustar estoque de "${p.nome}" (atual: ${p.quantidadeEstoque})\nNova quantidade:`) ?? '', 10);
    if (isNaN(qtd) || qtd < 0) return;
    const motivo = prompt('Motivo do ajuste:');

if (!motivo || motivo.trim().length < 3) {
  this.snack.open('Motivo deve ter pelo menos 3 caracteres', '', {
    duration: 3000
  });
  return;
}
    this.produtoSvc.ajustarEstoque(p.id, { quantidade: qtd, tipo: 'AJUSTE_INVENTARIO', motivo }).subscribe({
      next:  () => { this.snack.open('Estoque ajustado!', '', { duration: 3000 }); this.carregarProdutos(); this.carregarAlertas(); },
      error: err => this.snack.open(err.error?.message || 'Erro ao ajustar', '', { duration: 4000 })
    });
  }

  desativar(p: Produto) {
    if (!confirm(
  `Tem certeza que deseja desativar "${p.nome}"?\n\nEssa ação pode impactar vendas e relatórios.`
)) {
  return;
}
    this.produtoSvc.desativar(p.id).subscribe({
      next:  () => { this.snack.open('Produto desativado', '', { duration: 3000 }); this.carregarProdutos(); },
      error: err => this.snack.open(err.error?.message || 'Erro', '', { duration: 4000 })
    });
  }
}