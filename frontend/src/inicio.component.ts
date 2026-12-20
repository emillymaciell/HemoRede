import { Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EstadoService } from './estado.service';

@Component({
  selector: 'app-inicio',
  imports: [RouterLink],
  template: `
    <div class="inicio">
      <div class="hero"><div class="limite"><div>
        <div class="tag">Doação de sangue</div><h1>Da doação<br><span>ao hospital</span></h1>
        <p>O HemoRede conecta doadores, hemocentros e hospitais para acompanhar as bolsas de sangue e ajudar as equipes a evitar faltas e desperdício.</p>
        <a class="botao" routerLink="/onde">Onde doar em Salvador</a>
        <small>Consulte as unidades sem fazer login.</small>
      </div><img src="/bolsa.png" alt="Bolsa de hemácias"></div></div>
      <div class="faixa"><div class="limite entre"><b>Primeira doação?</b><a href="https://www.ba.gov.br/hemoba/doacao-de-sangue" rel="noreferrer">Veja como se preparar na Hemoba</a></div></div>
      <div class="limite passos"><h2>Antes de sair para doar</h2><p>Consulte as unidades de coleta em Salvador e escolha a mais conveniente.</p>
        <div class="grade">
          @for (passo of passos; track passo[0]; let i = $index) {
            <div><div class="numero">0{{i+1}}</div><h3>{{passo[0]}}</h3><p>{{passo[1]}}</p></div>
          }
        </div>
      </div>
      <div id="sobre"><div class="limite"><div><div class="tag">Entre hemocentros e hospitais</div><h2>Uma bolsa a tempo de atender um pedido</h2><p>Se uma bolsa estiver perto de vencer, o HemoRede cruza a validade e o estoque com os pedidos hospitalares em aberto.</p><p>A equipe só aprova o remanejamento quando há tempo para receber e usar a bolsa sem deixar a origem abaixo do estoque mínimo.</p></div><img src="/unidades.png" alt="Transferência entre unidades"></div></div>
      <div class="limite"><div class="entre caixa"><strong>Quer doar sangue em Salvador?</strong><a class="botao" routerLink="/onde">Onde doar em Salvador</a></div></div>
    </div>
    <dialog #opcoes class="modal-acesso" aria-labelledby="titulo-acesso" (close)="estado.acessoAberto.set(false)">
      <h2 id="titulo-acesso">Entrar no HemoRede</h2><p>Escolha a área que deseja acessar.</p>
      <div class="opcoes-acesso">
        <a routerLink="/login" (click)="opcoes.close()"><strong>Área do doador</strong><small>Convites, histórico e próxima doação</small></a>
        <a routerLink="/equipe" (click)="opcoes.close()"><strong>Painel do hemocentro</strong><small>Estoque, convocações e remanejamentos</small></a>
        <a routerLink="/hospital" (click)="opcoes.close()"><strong>Área do hospital</strong><small>Pedidos e conferência das bolsas recebidas</small></a>
      </div>
      <form method="dialog"><button class="sec">Fechar</button></form>
    </dialog>
  `,
})
export class InicioComponent {
  readonly estado = inject(EstadoService);
  readonly opcoes = viewChild<ElementRef<HTMLDialogElement>>('opcoes');
  readonly passos = [
    ['Escolha uma unidade', 'Veja quais unidades recebem doações.'],
    ['Confira os horários', 'Consulte os dias e horários de atendimento.'],
    ['Veja como chegar', 'Abra a rota para a unidade escolhida.'],
  ];
  constructor() {
    effect(() => {
      const dialog = this.opcoes()?.nativeElement;
      if (this.estado.acessoAberto() && dialog && !dialog.open) dialog.showModal();
    });
  }
}
