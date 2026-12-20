import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from './api.service';
import { EstadoService } from './estado.service';
import { TIPOS } from './modelos';

const emSalvador = (horas: number) => new Date(Date.now() + (horas - 3) * 3600000).toISOString().slice(0, 16);

@Component({
  selector: 'app-novo-pedido',
  imports: [RouterLink, ReactiveFormsModule],
  template: `
    <div class="tag">Unidade solicitante · {{unidade()}}</div>
    <h1>Abrir pedido hospitalar</h1>
    <p>Informe a quantidade e os prazos do pedido de hemácias.</p>
    <form data-key="novo" [formGroup]="pedido" (ngSubmit)="enviar()" ngNativeValidate>
      <div class="grade">
        <label>Unidade solicitante<input name="destino" [value]="unidade()" disabled></label>
        <label>Tipo sanguíneo<select name="tipo" formControlName="tipo" required>
          @for (tipo of tipos; track tipo) {<option [value]="tipo">{{tipo}}</option>}
        </select></label>
      </div>
      <div class="grade">
        <label>Quantidade líquida solicitada<input name="quantidade" type="number" formControlName="quantidade" min="1" required></label>
        <label>Receber até<input name="prazo" type="datetime-local" formControlName="prazo" required></label>
      </div>
      <div class="grade"><label>Uso previsto até<input name="uso" type="datetime-local" formControlName="uso" required></label></div>
      <div class="grade"><label>Motivo<input name="motivo" formControlName="motivo" required></label></div>
      <div class="caixa info"><b>Após o envio</b><p>Simulação acadêmica, sem parceria com a Hemoba ou rota real autorizada. O número do pedido é gerado ao enviar. A fornecedora avalia e aprova a saída, e o hospital só contabiliza as bolsas que conferir. Horários de Salvador.</p></div>
      <div class="acoes"><a class="botao sec" routerLink="/pedidos">Cancelar</a><button [disabled]="ocupado()">Enviar pedido</button></div>
    </form>
  `,
})
export class NovoPedidoComponent {
  private readonly api = inject(ApiService);
  private readonly estado = inject(EstadoService);
  readonly tipos = TIPOS;
  readonly ocupado = signal(false);
  readonly unidade = computed(() => this.estado.tela().sessao?.nome.replace(/\s*·\s*simulação\s*$/iu, '') ?? '');
  readonly pedido = inject(FormBuilder).nonNullable.group({
    tipo: ['A+', Validators.required], quantidade: [3, [Validators.required, Validators.min(1)]],
    prazo: [emSalvador(24), Validators.required], uso: [emSalvador(44), Validators.required],
    motivo: ['', Validators.required],
  });
  async enviar() {
    if (this.ocupado() || this.pedido.invalid) return;
    this.ocupado.set(true);
    this.estado.informar('');
    try {
      const valores = this.pedido.getRawValue();
      const p = await this.api.solicitar<{ id: number; referencia: string }>('pedidos', {
        ...valores, prazo: valores.prazo + ':00-03:00', uso: valores.uso + ':00-03:00',
      });
      await this.estado.navegar('acompanhar/' + p.id, 'Pedido ' + p.referencia + ' aberto.');
    } catch (erro) {
      this.estado.informar(erro instanceof Error ? erro.message : 'Não foi possível abrir o pedido.');
    } finally { this.ocupado.set(false); }
  }
}
