import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Tela } from './modelos';

@Injectable({ providedIn: 'root' })
export class EstadoService {
  private readonly router = inject(Router);
  readonly tela = signal<Tela>({ pagina: 'carregando', unidades: [] });
  readonly aviso = signal({ texto: '', classe: 'erro' });
  readonly acessoAberto = signal(false);
  private recarregarTela?: () => Promise<void>;
  private ultimaNavegacao?: Promise<void>;

  informar(texto: string, classe = 'erro') { this.aviso.set({ texto, classe }); }
  registrarTela(recarregar: () => Promise<void>) { this.recarregarTela = recarregar; }
  agendarRenderizacao(trabalho: Promise<void>) { this.ultimaNavegacao = trabalho; }

  async navegar(destino: string, mensagem = '') {
    const mudou = await this.router.navigateByUrl('/' + destino.replace(/^\/+/, ''));
    if (mudou) await this.ultimaNavegacao;
    else await this.recarregarTela?.();
    if (mensagem) this.informar(mensagem, 'sucesso');
  }
}
