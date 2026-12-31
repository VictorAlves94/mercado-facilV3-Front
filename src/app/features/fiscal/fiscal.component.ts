import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { FiscalService, MSG_FISCAL_INDISPONIVEL } from '../../core/services/fiscal.service';
import { ConfigFiscalLoja } from '../../core/models/models';

/** CNPJ válido (dígitos verificadores). Aceita com ou sem máscara. */
export function cnpjValido(valor: string): boolean {
  const d = (valor ?? '').replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const digito = (base: string, pesos: number[]) => {
    const soma = pesos.reduce((s, p, i) => s + p * Number(base[i]), 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[12])
      && digito(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[13]);
}

export function mascararCnpj(valor: string): string {
  const d = (valor ?? '').replace(/\D/g, '').slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

@Component({
  selector: 'app-fiscal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatButtonModule, MatIconModule, MatSnackBarModule],
  template: `
<div class="mf-page">
  <div class="mf-section-header">
    <div>
      <h1 class="mf-page-title">Configuração fiscal da loja</h1>
      <p class="mf-page-subtitle">Dados para emitir a NFC-e (nota fiscal do consumidor) desta loja</p>
    </div>
  </div>

  @if (indisponivel()) {
    <div class="aviso">
      <mat-icon>info</mat-icon>
      <span>{{ msgIndisponivel }} Você já pode deixar os dados preenchidos aqui na tela;
      salvar só vai funcionar quando o módulo fiscal estiver no ar.</span>
    </div>
  }

  <div class="mf-card bloco">
    <form [formGroup]="form" (ngSubmit)="salvar()">
      <div class="grade">
        <label class="campo">
          <span>CNPJ da loja *</span>
          <input formControlName="cnpj" placeholder="00.000.000/0000-00" inputmode="numeric"
                 (input)="aoDigitarCnpj($event)">
          @if (form.get('cnpj')?.touched && form.get('cnpj')?.invalid) {
            <small class="erro">Confira o CNPJ: são 14 números, com os dígitos certos.</small>
          }
        </label>

        <label class="campo">
          <span>Inscrição estadual (IE) *</span>
          <input formControlName="inscricaoEstadual" placeholder="Só números, como está no cadastro da SEFAZ"
                 inputmode="numeric" (input)="soNumeros($event, 'inscricaoEstadual')">
          @if (form.get('inscricaoEstadual')?.touched && form.get('inscricaoEstadual')?.invalid) {
            <small class="erro">Informe a inscrição estadual da loja.</small>
          }
        </label>

        <label class="campo">
          <span>Razão social *</span>
          <input formControlName="razaoSocial" placeholder="Nome da empresa no CNPJ">
        </label>

        <label class="campo">
          <span>Nome fantasia</span>
          <input formControlName="nomeFantasia" placeholder="Nome da loja na fachada">
        </label>

        <label class="campo">
          <span>Logradouro *</span>
          <input formControlName="logradouro" placeholder="Rua, avenida...">
        </label>

        <label class="campo">
          <span>Número *</span>
          <input formControlName="numeroEndereco" placeholder="Número do endereço">
        </label>

        <label class="campo">
          <span>Complemento</span>
          <input formControlName="complemento" placeholder="Loja, sala... (se tiver)">
        </label>

        <label class="campo">
          <span>Bairro *</span>
          <input formControlName="bairro">
        </label>

        <label class="campo">
          <span>Município *</span>
          <input formControlName="municipio">
        </label>

        <label class="campo">
          <span>UF *</span>
          <input formControlName="uf" maxlength="2" placeholder="DF" style="text-transform:uppercase">
        </label>

        <label class="campo">
          <span>Código do município (IBGE) *</span>
          <input formControlName="codigoMunicipioIbge" placeholder="7 números (ex.: 5300108)"
                 inputmode="numeric" (input)="soNumeros($event, 'codigoMunicipioIbge', 7)">
          <small class="ajuda">O contador informa esse código; ele identifica a cidade na nota.</small>
        </label>

        <label class="campo">
          <span>CEP *</span>
          <input formControlName="cep" placeholder="00000-000" inputmode="numeric">
        </label>

        <label class="campo">
          <span>Telefone</span>
          <input formControlName="telefone" inputmode="tel">
        </label>

        <label class="campo">
          <span>Identificador do CSC</span>
          <input formControlName="cscId" placeholder="Ex.: 000001" inputmode="numeric">
          <small class="ajuda">Só o identificador. O CSC em si é segredo e fica no servidor.</small>
        </label>

        <label class="campo">
          <span>Regime tributário *</span>
          <select formControlName="regimeTributario">
            <option value="SIMPLES_NACIONAL">Simples Nacional</option>
            <option value="LUCRO_PRESUMIDO">Lucro Presumido</option>
            <option value="LUCRO_REAL">Lucro Real</option>
          </select>
          <small class="ajuda">Na dúvida, confirme com o contador. Loja pequena costuma ser Simples Nacional.</small>
        </label>

        <label class="campo">
          <span>Série da NFC-e *</span>
          <input type="number" formControlName="serie" min="1" max="999">
          <small class="ajuda">Normalmente 1. Só muda se a SEFAZ/contador pedir outra série.</small>
          @if (form.get('serie')?.touched && form.get('serie')?.invalid) {
            <small class="erro">A série vai de 1 a 999.</small>
          }
        </label>

        <label class="campo">
          <span>Ambiente *</span>
          <select formControlName="ambiente">
            <option value="HOMOLOGACAO">Homologação (teste, sem valor fiscal)</option>
            <option value="PRODUCAO">Produção (nota de verdade)</option>
          </select>
          <small class="ajuda">Comece em homologação para testar. Só mude para produção quando estiver tudo certo.</small>
        </label>
      </div>

      <div class="segredos">
        <mat-icon>lock</mat-icon>
        <div>
          <strong>Segredos ficam no servidor, nunca nesta tela.</strong>
          <p>
            O CSC (código de segurança do contribuinte) e o certificado digital são
            configurados direto no servidor por quem cuida do sistema — por segurança,
            eles não são digitados nem mostrados aqui.
          </p>
          @if (configCarregada()) {
            <p class="status-segredo">
              CSC no servidor: <strong>{{ configCarregada()!.cscConfigurado ? 'configurado' : 'ainda não configurado' }}</strong>
              · Certificado: <strong>{{ configCarregada()!.certificadoConfigurado ? 'configurado' : 'ainda não configurado' }}</strong>
              @if (configCarregada()!.modoSimulado) {
                · <strong>Modo simulado ligado no servidor</strong> (nenhuma nota de verdade é emitida)
              }
            </p>
          }
        </div>
      </div>

      <div class="acoes">
        <button mat-flat-button color="primary" type="submit" [disabled]="salvando() || carregando()">
          <mat-icon>save</mat-icon> {{ salvando() ? 'Salvando...' : 'Salvar configuração' }}
        </button>
        @if (carregando()) { <span class="ajuda">Carregando os dados da loja...</span> }
      </div>
    </form>
  </div>

  <div class="mf-card bloco">
    <h2>Antes de emitir a primeira nota</h2>
    <ol class="passos">
      <li>Preencha CNPJ, IE, regime e série acima (o contador confirma esses dados).</li>
      <li>Peça para configurarem o CSC e o certificado digital no servidor.</li>
      <li>Nos produtos, preencha os campos fiscais (NCM, CFOP, CST/CSOSN e origem) —
          produto sem esses dados pode fazer a nota ser rejeitada.</li>
      <li>Teste em <strong>homologação</strong>: faça uma venda no caixa e toque em “Emitir NFC-e”.</li>
      <li>Funcionando, mude o ambiente para <strong>produção</strong>.</li>
    </ol>
  </div>
</div>
  `,
  styles: [`
    .bloco { padding: 1.25rem; margin-bottom: 1rem; }
    .bloco h2 { font-size: 1rem; font-weight: 600; margin: 0 0 .75rem; }
    .aviso { display: flex; gap: .6rem; align-items: flex-start; background: var(--mf-amber-light);
             color: #92400e; border-radius: 8px; padding: .85rem 1rem; margin-bottom: 1rem; font-size: .9rem; }
    .grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; }
    .campo { display: flex; flex-direction: column; gap: .3rem;
             font-size: .85rem; font-weight: 600; color: var(--mf-gray-700); }
    .campo input, .campo select { padding: .55rem .75rem; border: 1.5px solid var(--mf-border);
                                  border-radius: 8px; font: inherit; font-weight: 400; background: white; }
    .ajuda { font-size: .8rem; color: var(--mf-gray-500); font-weight: 400; }
    .erro { font-size: .8rem; color: var(--mf-red); font-weight: 400; }
    .segredos { display: flex; gap: .75rem; background: var(--mf-gray-50);
                border: 1px solid var(--mf-border); border-radius: 8px;
                padding: 1rem; margin: 1.25rem 0; font-size: .9rem; }
    .segredos p { margin: .35rem 0 0; color: var(--mf-gray-600); }
    .segredos mat-icon { color: var(--mf-gray-500); flex-shrink: 0; }
    .status-segredo strong { color: var(--mf-gray-800); }
    .acoes { display: flex; align-items: center; gap: 1rem; }
    .passos { margin: 0; padding-left: 1.25rem; display: flex; flex-direction: column; gap: .4rem;
              font-size: .9rem; color: var(--mf-gray-700); }
  `],
})
export class FiscalComponent implements OnInit {
  private fiscalSvc = inject(FiscalService);
  private snack = inject(MatSnackBar);
  private fb = inject(FormBuilder);

  msgIndisponivel = MSG_FISCAL_INDISPONIVEL;
  carregando = signal(true);
  salvando = signal(false);
  indisponivel = signal(false);
  configCarregada = signal<ConfigFiscalLoja | null>(null);

  form = this.fb.group({
    cnpj: ['', [Validators.required, () => null]],
    inscricaoEstadual: ['', [Validators.required, Validators.pattern(/^\d{5,14}$/)]],
    razaoSocial: ['', Validators.required],
    nomeFantasia: [''],
    logradouro: ['', Validators.required],
    numeroEndereco: ['', Validators.required],
    complemento: [''],
    bairro: ['', Validators.required],
    codigoMunicipioIbge: ['', [Validators.required, Validators.pattern(/^\d{7}$/)]],
    municipio: ['', Validators.required],
    uf: ['', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]],
    cep: ['', Validators.required],
    telefone: [''],
    cscId: [''],
    regimeTributario: ['SIMPLES_NACIONAL', Validators.required],
    serie: [1, [Validators.required, Validators.min(1), Validators.max(999)]],
    ambiente: ['HOMOLOGACAO', Validators.required],
  });

  ngOnInit(): void {
    this.form.get('cnpj')?.addValidators(control =>
      control.value && !cnpjValido(control.value) ? { cnpjInvalido: true } : null);

    this.fiscalSvc.obterConfig().subscribe({
      next: config => {
        this.carregando.set(false);
        this.configCarregada.set(config);
        this.form.patchValue({
          cnpj: config.cnpj ? mascararCnpj(config.cnpj) : '',
          inscricaoEstadual: config.inscricaoEstadual ?? '',
          razaoSocial: config.razaoSocial ?? '',
          nomeFantasia: config.nomeFantasia ?? '',
          logradouro: config.logradouro ?? '',
          numeroEndereco: config.numeroEndereco ?? '',
          complemento: config.complemento ?? '',
          bairro: config.bairro ?? '',
          codigoMunicipioIbge: config.codigoMunicipioIbge ?? '',
          municipio: config.municipio ?? '',
          uf: config.uf ?? '',
          cep: config.cep ?? '',
          telefone: config.telefone ?? '',
          cscId: config.cscId ?? '',
          regimeTributario: config.regimeTributario ?? 'SIMPLES_NACIONAL',
          serie: config.serie ?? 1,
          ambiente: config.ambiente ?? 'HOMOLOGACAO',
        });
      },
      error: (err: Error) => {
        this.carregando.set(false);
        if (err.message === MSG_FISCAL_INDISPONIVEL) this.indisponivel.set(true);
        else this.snack.open(err.message, '', { duration: 5000 });
      },
    });
  }

  aoDigitarCnpj(event: Event): void {
    const input = event.target as HTMLInputElement;
    input.value = mascararCnpj(input.value);
    this.form.get('cnpj')?.setValue(input.value, { emitEvent: false });
    this.form.get('cnpj')?.updateValueAndValidity({ emitEvent: false });
  }

  soNumeros(event: Event, campo: string, maximo = 14): void {
    const input = event.target as HTMLInputElement;
    input.value = input.value.replace(/\D/g, '').slice(0, maximo);
    this.form.get(campo)?.setValue(input.value, { emitEvent: false });
    this.form.get(campo)?.updateValueAndValidity({ emitEvent: false });
  }

  salvar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.snack.open('Confira os campos marcados antes de salvar.', '', { duration: 4000 });
      return;
    }
    const v = this.form.value;
    this.salvando.set(true);
    this.fiscalSvc.salvarConfig({
      cnpj: (v.cnpj ?? '').replace(/\D/g, ''),
      inscricaoEstadual: v.inscricaoEstadual ?? '',
      razaoSocial: v.razaoSocial ?? '',
      nomeFantasia: v.nomeFantasia || undefined,
      logradouro: v.logradouro ?? '',
      numeroEndereco: v.numeroEndereco ?? '',
      complemento: v.complemento || undefined,
      bairro: v.bairro ?? '',
      codigoMunicipioIbge: v.codigoMunicipioIbge ?? '',
      municipio: v.municipio ?? '',
      uf: (v.uf ?? '').toUpperCase(),
      cep: (v.cep ?? '').replace(/\D/g, ''),
      telefone: v.telefone || undefined,
      cscId: v.cscId || undefined,
      regimeTributario: v.regimeTributario as ConfigFiscalLoja['regimeTributario'],
      serie: Number(v.serie),
      ambiente: v.ambiente as ConfigFiscalLoja['ambiente'],
    }).subscribe({
      next: config => {
        this.salvando.set(false);
        this.indisponivel.set(false);
        this.configCarregada.set(config);
        this.snack.open('Configuração fiscal salva!', '', { duration: 3500 });
      },
      error: (err: Error) => {
        this.salvando.set(false);
        if (err.message === MSG_FISCAL_INDISPONIVEL) this.indisponivel.set(true);
        this.snack.open(err.message, '', { duration: 6000 });
      },
    });
  }
}
