import { Component, computed, inject, LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterLink, RouterOutlet, withHashLocation } from '@angular/router';
import { ApiService } from './api.service';
import { EstadoService } from './estado.service';
import { PaginaComponent } from './pagina.component';

registerLocaleData(localePt, 'pt-BR');

@Component({
  selector: 'app-hemorede',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header>
      @if (operacao()) {
        <div class="faixa-operacao"><a routerLink="/painel">HemoRede · {{coleta() ? 'Painel do hemocentro' : 'Unidade solicitante'}}</a><a routerLink="/pedidos">Pedidos</a></div>
      } @else if (tela().pagina === 'inicio') {
        <div class="topo"><a class="marca" routerLink="/"><span class="gota">♦</span> HemoRede</a><div class="linha">
          <a routerLink="/onde">Onde doar</a><a href="#sobre" id="projeto" (click)="sobre($event)">Sobre o projeto</a><button id="entrar" class="sec" (click)="estado.acessoAberto.set(true)">Entrar</button>
        </div></div>
      } @else if (tela().pagina !== 'carregando') {
        <div class="topo"><a routerLink="/" class="marca"><svg width="25" height="34" viewBox="0 0 25 34" aria-hidden="true"><path fill="#ba1020" d="M12 1C10 9 1 15 1 21a11.5 11.5 0 0 0 23 0C24 15 15 8 12 1"/><path d="M6 19q-2 6 4 9" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"/></svg>HemoRede</a>
          <nav>@for (menu of menus(); track menu[0]) {
            <a [class.atual]="tela().pagina === menu[0] || (menu[0] === 'login' && ['equipe','hospital'].includes(tela().pagina))" [routerLink]="'/' + menu[0]">{{menu[1]}}</a>
          }</nav>
          @if (tela().sessao) {<button class="sec" (click)="sair()">Sair</button>}
        </div>
      }
    </header>
    <div id="aviso" role="alert" [class]="estado.aviso().classe" (click)="estado.informar('')">{{estado.aviso().texto}}</div>
    <main><router-outlet></router-outlet></main>
    <footer><b>HemoRede</b> · Sem vínculo oficial com a Hemoba</footer>
  `,
})
class AppComponent {
  readonly estado = inject(EstadoService);
  private readonly api = inject(ApiService);
  readonly tela = this.estado.tela;
  readonly coleta = computed(() => this.tela().unidades.some((unidade) => unidade.id === this.tela().sessao?.unidade && unidade.coleta));
  readonly operacao = computed(() => this.tela().sessao?.papel === 'operador' && ['novo','acompanhar','revisao','conferencia','remessa'].includes(this.tela().pagina));
  readonly menus = computed(() => {
    const papel = this.tela().sessao?.papel;
    if (papel === 'operador') return this.coleta()
      ? [['painel','Estoque'],['pedidos','Pedidos recebidos'],['doacoes','Doações'],['campanhas','Convocações']]
      : [['painel','Estoque'],['pedidos','Pedidos']];
    if (papel === 'doador') return [['perfil','Meu perfil'],['onde','Onde doar']];
    if (papel === 'admin') return [['admin','Administração'],['onde','Onde doar']];
    return [['login','Entrar'],['cadastro','Criar conta'],['onde','Onde doar']];
  });
  sobre(evento: Event) { evento.preventDefault(); document.getElementById('sobre')?.scrollIntoView(); }
  async sair() {
    try { await this.api.solicitar('sair', {}); await this.estado.navegar('login'); }
    catch (erro) { this.estado.informar(erro instanceof Error ? erro.message : 'Não foi possível sair.'); }
  }
}

bootstrapApplication(AppComponent, {
  providers: [
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    provideRouter([{ path: '**', component: PaginaComponent }], withHashLocation()),
    provideHttpClient(),
  ],
}).catch(console.error);
