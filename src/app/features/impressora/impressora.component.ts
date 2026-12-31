import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import {
  ImpressoraService, PreferenciasImpressora,
} from '../../core/services/impressora.service';

@Component({
  selector: 'app-impressora',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, MatSnackBarModule],
  template: `
<div class="mf-page">
  <div class="mf-section-header">
    <div>
      <h1 class="mf-page-title">Impressora térmica</h1>
      <p class="mf-page-subtitle">Cupom da venda, DANFE da NFC-e e gaveta de dinheiro</p>
    </div>
  </div>

  <!-- Status -->
  <div class="mf-card bloco">
    <div class="status-linha">
      <span class="status-dot" [class.on]="impressora.conectada"></span>
      <div>
        <strong>
          @switch (impressora.estado()) {
            @case ('usb') { Conectada por USB }
            @case ('serial') { Conectada pela porta serial }
            @default { Não conectada }
          }
        </strong>
        <div class="ajuda">
          @if (impressora.conectada) {
            {{ impressora.nomeDispositivo() }} · bobina de {{ prefs.larguraMm }}mm
          } @else {
            Sem impressora conectada, o cupom abre na impressão do navegador.
          }
        </div>
      </div>
    </div>

    @if (!impressora.suportaUsb && !impressora.suportaSerial) {
      <p class="aviso">
        Este navegador não conecta impressora térmica direto. Para conectar por USB ou
        porta serial, abra o sistema no <strong>Chrome</strong> ou no <strong>Edge</strong>,
        no computador. Por aqui, o cupom ainda imprime pela janela do navegador.
      </p>
    }

    <div class="acoes">
      @if (!impressora.conectada) {
        <button mat-flat-button color="primary" (click)="conectarUsb()"
                [disabled]="ocupado() || !impressora.suportaUsb">
          <mat-icon>usb</mat-icon> Conectar por USB
        </button>
        <button mat-stroked-button (click)="conectarSerial()"
                [disabled]="ocupado() || !impressora.suportaSerial">
          <mat-icon>cable</mat-icon> Conectar pela porta serial
        </button>
      } @else {
        <button mat-stroked-button (click)="desconectar()" [disabled]="ocupado()">
          <mat-icon>link_off</mat-icon> Desconectar
        </button>
      }
      <button mat-stroked-button (click)="testar()" [disabled]="ocupado()">
        <mat-icon>print</mat-icon> Imprimir teste
      </button>
      <button mat-stroked-button (click)="abrirGaveta()" [disabled]="ocupado() || !impressora.conectada">
        <mat-icon>point_of_sale</mat-icon> Abrir gaveta
      </button>
    </div>
    <p class="ajuda">
      Ao conectar, o navegador mostra uma lista: escolha a impressora e confirme.
      Ela precisa estar ligada e com papel. Se o Windows já usa a impressora em outro
      programa, feche esse programa antes.
    </p>
  </div>

  <!-- Preferências -->
  <div class="mf-card bloco">
    <h2>Como imprimir</h2>

    <label class="campo">
      <span>Largura da bobina</span>
      <select [(ngModel)]="prefs.larguraMm" (ngModelChange)="salvar()">
        <option [ngValue]="80">80mm (padrão da maioria)</option>
        <option [ngValue]="58">58mm (impressora pequena)</option>
      </select>
    </label>

    <label class="campo">
      <span>Jeito preferido de imprimir</span>
      <select [(ngModel)]="prefs.conexaoPreferida" (ngModelChange)="salvar()">
        <option value="usb">Impressora térmica (USB/serial)</option>
        <option value="navegador">Sempre pela janela do navegador</option>
      </select>
    </label>

    <label class="campo">
      <span>Velocidade da porta serial (só se conectar por serial)</span>
      <select [(ngModel)]="prefs.velocidadeSerial" (ngModelChange)="salvar()">
        <option [ngValue]="9600">9600 (mais comum)</option>
        <option [ngValue]="19200">19200</option>
        <option [ngValue]="38400">38400</option>
        <option [ngValue]="57600">57600</option>
        <option [ngValue]="115200">115200</option>
      </select>
    </label>

    <label class="check">
      <input type="checkbox" [(ngModel)]="prefs.imprimirAoFinalizarVenda" (ngModelChange)="salvar()">
      Imprimir o comprovante sozinho ao finalizar a venda
      <small>(só quando a impressora térmica estiver conectada)</small>
    </label>
    <label class="check">
      <input type="checkbox" [(ngModel)]="prefs.corteAutomatico" (ngModelChange)="salvar()">
      Cortar o papel no fim do cupom
    </label>
    @if (prefs.corteAutomatico) {
      <label class="check recuo">
        <input type="checkbox" [(ngModel)]="prefs.corteParcial" (ngModelChange)="salvar()">
        Corte parcial (deixa uma pontinha presa, para não cair no chão)
      </label>
    }
    <label class="check">
      <input type="checkbox" [(ngModel)]="prefs.abrirGavetaAoImprimir" (ngModelChange)="salvar()">
      Abrir a gaveta de dinheiro ao imprimir
    </label>

    <p class="ajuda">Estas escolhas ficam salvas neste computador, para o seu usuário e a loja selecionada.</p>
  </div>
</div>
  `,
  styles: [`
    .bloco { padding: 1.25rem; margin-bottom: 1rem; display: flex; flex-direction: column; gap: 1rem; }
    .bloco h2 { font-size: 1rem; font-weight: 600; margin: 0; }
    .status-linha { display: flex; align-items: center; gap: .75rem; }
    .status-dot { width: 14px; height: 14px; border-radius: 50%; background: var(--mf-gray-300); flex-shrink: 0; }
    .status-dot.on { background: var(--mf-green); box-shadow: 0 0 0 4px var(--mf-green-light); }
    .ajuda { font-size: .82rem; color: var(--mf-gray-500); margin: 0; }
    .aviso { background: var(--mf-amber-light); color: #92400e; border-radius: 8px;
             padding: .75rem 1rem; font-size: .875rem; margin: 0; }
    .acoes { display: flex; gap: .5rem; flex-wrap: wrap; }
    .campo { display: flex; flex-direction: column; gap: .3rem; max-width: 420px;
             font-size: .85rem; font-weight: 600; color: var(--mf-gray-700); }
    .campo select { padding: .55rem .75rem; border: 1.5px solid var(--mf-border);
                    border-radius: 8px; font: inherit; background: white; }
    .check { display: flex; align-items: center; gap: .5rem; font-size: .9rem; cursor: pointer; }
    .check small { color: var(--mf-gray-500); }
    .check.recuo { margin-left: 1.6rem; }
    .check input { width: 18px; height: 18px; }
  `],
})
export class ImpressoraComponent implements OnInit {
  impressora = inject(ImpressoraService);
  private snack = inject(MatSnackBar);

  prefs: PreferenciasImpressora = { ...this.impressora.carregarPreferencias() };
  ocupado = signal(false);

  async ngOnInit(): Promise<void> {
    this.prefs = { ...this.impressora.carregarPreferencias() };
    await this.impressora.tentarReconectar();
  }

  salvar(): void {
    this.impressora.salvarPreferencias(this.prefs);
  }

  private async executar(acao: () => Promise<string>): Promise<void> {
    this.ocupado.set(true);
    try {
      this.snack.open(await acao(), '', { duration: 4000 });
    } catch (err: any) {
      this.snack.open(err?.message || 'Não deu certo. Tente de novo.', '', { duration: 6000 });
    } finally {
      this.ocupado.set(false);
    }
  }

  conectarUsb(): void {
    void this.executar(async () => {
      await this.impressora.conectarUsb();
      this.prefs.conexaoPreferida = 'usb';
      this.salvar();
      return 'Impressora conectada! Faça uma impressão de teste para conferir.';
    });
  }

  conectarSerial(): void {
    void this.executar(async () => {
      await this.impressora.conectarSerial();
      this.prefs.conexaoPreferida = 'usb';
      this.salvar();
      return 'Impressora conectada! Faça uma impressão de teste para conferir.';
    });
  }

  desconectar(): void {
    void this.executar(async () => {
      await this.impressora.desconectar();
      return 'Impressora desconectada.';
    });
  }

  testar(): void {
    void this.executar(async () => {
      const onde = await this.impressora.imprimirTeste();
      return onde === 'termica'
        ? 'Teste enviado para a impressora.'
        : 'Teste aberto na impressão do navegador (impressora térmica não conectada).';
    });
  }

  abrirGaveta(): void {
    void this.executar(async () => {
      await this.impressora.abrirGaveta();
      return 'Gaveta aberta.';
    });
  }
}
