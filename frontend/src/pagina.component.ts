import { Component, DestroyRef, ElementRef, inject, OnDestroy, AfterViewInit, viewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from './api.service';
import { EstadoService } from './estado.service';
import { InicioComponent } from './inicio.component';
import { AcessoComponent } from './acesso.component';
import { criarFluxos } from './operacoes/fluxos';
import { Tela } from './modelos';
import { PerfilComponent } from './perfil.component';
import { NovoPedidoComponent } from './novo-pedido.component';

@Component({
  selector: 'app-pagina',
  imports: [InicioComponent, AcessoComponent, PerfilComponent, NovoPedidoComponent],
  template: `
    @switch (estado.tela().pagina) {
      @case ('carregando') { <p>Carregando…</p> }
      @case ('inicio') { <app-inicio /> }
      @case ('login') { <app-acesso pagina="login" /> }
      @case ('equipe') { <app-acesso pagina="equipe" /> }
      @case ('hospital') { <app-acesso pagina="hospital" /> }
      @case ('cadastro') { <app-acesso pagina="cadastro" /> }
      @case ('perfil') { <app-perfil /> }
      @case ('novo') { <app-novo-pedido /> }
    }
    <div #conteudo class="layout-interoperavel"
      [hidden]="['carregando','inicio','login','equipe','hospital','cadastro','perfil','novo'].includes(estado.tela().pagina)"
      (submit)="fluxos?.enviar($event)" (change)="fluxos?.mudar($event)" (click)="fluxos?.clicar($event)">
    </div>
  `,
})
export class PaginaComponent implements AfterViewInit, OnDestroy {
  readonly estado = inject(EstadoService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly destruicao = inject(DestroyRef);
  private readonly conteudo = viewChild.required<ElementRef<HTMLDivElement>>('conteudo');
  protected fluxos?: ReturnType<typeof criarFluxos>;

  ngAfterViewInit() {
    this.fluxos = criarFluxos({
      main: this.conteudo().nativeElement,
      solicitar: (path: string, body?: unknown) => this.api.solicitar(path, body),
      navegar: (destino: string, texto?: string) => this.estado.navegar(destino, texto),
      informar: (texto: string, classe?: string) => this.estado.informar(texto, classe),
      exibir: (tela: Tela) => this.estado.tela.set(tela),
    });
    const renderizar = (url = this.router.url) => this.fluxos!.render(url);
    this.estado.registrarTela(() => renderizar());
    this.router.events.pipe(takeUntilDestroyed(this.destruicao)).subscribe((evento) => {
      if (evento instanceof NavigationEnd) this.estado.agendarRenderizacao(renderizar(evento.urlAfterRedirects));
    });
    queueMicrotask(() => {
      if (this.router.navigated && this.estado.tela().pagina === 'carregando') {
        this.estado.agendarRenderizacao(renderizar());
      }
    });
  }
  ngOnDestroy() { this.fluxos?.encerrar(); }
}
