import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from './api.service';
import { EstadoService } from './estado.service';

interface UnidadeFavorita { id: number; nome: string; }
interface Convite { id: number; nome: string; estado: string; resposta: string; presenca: number | null; doacao: number | null; preventiva: boolean; horario: string; fim: string; }
interface Perfil {
  nome: string; codigo: string | null; tipo: string; aceita: boolean; favoritaLocal: number | null; cep: string | null;
  intervalo: { ultima: string | null; estimada: string | null; dias: number | null; contagem: number; limite: number | null; situacao: string; };
  convites: Convite[];
  historico: { quando: string; nome: string; }[];
  sugestoes: { nome: string; }[];
  unidadesFavoritas: UnidadeFavorita[];
}
type Resposta = 'Pretendo ir' | 'Não posso agora';

@Component({
  selector: 'app-perfil',
  imports: [RouterLink, ReactiveFormsModule],
  template: `
    @if (dados(); as p) {
      <div class="entre saudacao"><div><div class="tag">Meu perfil</div><h1>Olá, {{p.nome.split(' ')[0]}}.</h1>
        <p>{{p.codigo ? 'Código do doador · ' + p.codigo : ''}}</p>
      </div><div>Tipo sanguíneo<strong class="ruim">{{p.tipo}}</strong></div></div>
      <div class="dupla"><div>
        @for (i of ativas(); track i.id) {
          <div class="caixa" [class.erro]="i.resposta === 'Aguardando resposta'" [class.info]="i.resposta !== 'Aguardando resposta'">
            <b>{{i.resposta}}</b><h2>Convite para doar sangue</h2>
            <p>{{i.preventiva ? 'Reposição preventiva' : 'Estoque abaixo do mínimo'}} · {{unidade(i.nome)}} · {{i.horario}}</p>
            <p>Até {{data(i.fim)}}. Confira os horários. A equipe confirma a aptidão na triagem.</p>
            <div class="acoes">
              @for (r of respostas; track r) {
                @if (r !== i.resposta) {<button [class.sec]="r !== 'Pretendo ir'" [disabled]="ocupado()" (click)="escolher(i, r)">{{r}}</button>}
              }
            </div>
          </div>
        } @empty {
          <div class="caixa info"><b>Nenhum convite por enquanto</b><p>Você pode consultar as unidades de coleta a qualquer momento.</p></div>
        }
        @let t = p.intervalo;
        <section class="painel" [class.sucesso]="t.dias === 0" [class.alerta]="t.dias !== null && t.dias > 0 && t.dias <= 7" [class.bordo]="t.dias !== null && t.dias > 7">
          <div class="tag">Intervalo entre doações</div><h2>{{t.situacao}}</h2>
          @if (t.dias !== null) {<strong>{{t.dias}} dias restantes</strong>}
          <p>Última doação · {{dia(t.ultima)}}<br>Data estimada · {{dia(t.estimada)}}</p>
          <small>A equipe confirma a aptidão na triagem.</small>
          <details><summary>Ver intervalo de doação</summary><p>{{t.limite
            ? 'Intervalo de ' + (t.limite === 4 ? 2 : 3) + ' meses. O limite de ' + t.limite + ' doações considera os últimos 12 meses, inclusive registros de outras unidades.'
            : 'Sem dados suficientes para estimar uma data.'}}</p></details>
        </section>
        <section><h2>Histórico de doações</h2>
          @if (p.historico.length) {
            <table><thead><tr><th>Data</th><th>Unidade</th></tr></thead><tbody>
              @for (d of p.historico; track $index) {<tr><td data-label="Data">{{data(d.quando)}}</td><td data-label="Unidade">{{unidade(d.nome)}}</td></tr>}
            </tbody></table>
          } @else {<p>Nenhum registro.</p>}
        </section>
        @if (t.dias === 0) {<div class="caixa info"><b>Unidades sugeridas para doação</b><p>{{sugestoes() || 'Nenhuma unidade em prioridade neste momento'}}</p></div>}
        <div class="acoes"><a class="botao sec" routerLink="/onde">Ver onde doar</a></div>
        <details><summary>Histórico de convites</summary>
          @if (p.convites.length) {
            <table><thead><tr><th>Unidade</th><th>Estado</th><th>Resposta</th><th>Presença</th><th>Doação</th></tr></thead><tbody>
              @for (i of p.convites; track i.id) {
                <tr><td data-label="Unidade">{{unidade(i.nome)}}</td><td data-label="Estado">{{i.estado}}</td><td data-label="Resposta">{{i.resposta}}</td>
                <td data-label="Presença">{{i.presenca ? 'Sim' : '—'}}</td><td data-label="Doação">{{i.doacao ? 'Sim' : '—'}}</td></tr>
              }
            </tbody></table>
          } @else {<p>Nenhum registro.</p>}
        </details>
      </div><aside>
        <div class="caixa"><h3>Preferências</h3>
          <form [formGroup]="preferencias" (ngSubmit)="salvar()">
            <label class="convite-switch"><span>Receber novos convites</span><input type="checkbox" role="switch" name="aceita" formControlName="aceita" aria-describedby="explica-convites"><span class="convite-trilho" aria-hidden="true"></span></label>
            <small id="explica-convites">Pausar não apaga os convites recebidos.</small>
            <section><label>Unidade favorita<select name="favoritaLocal" formControlName="favoritaLocal">
              <option value="0">Sem unidade favorita</option>
              @for (u of p.unidadesFavoritas; track u.id) {<option [value]="u.id">{{unidade(u.nome)}}</option>}
            </select></label></section>
            <div class="acoes"><button [disabled]="ocupado()">Salvar preferência</button></div>
          </form>
        </div>
        <div class="caixa"><b>Doações nos últimos 12 meses</b><strong>{{t.contagem}}{{t.limite ? ' de ' + t.limite : ''}}</strong><small>Somente doações realizadas.</small></div>
      </aside></div>
    } @else {<p>Carregando perfil…</p>}
    <dialog #confirmacao aria-labelledby="titulo-resposta">
      <h2 id="titulo-resposta">Alterar resposta</h2>
      <p>Sua resposta atual é “{{escolha()?.convite?.resposta}}”. Deseja trocá-la?</p>
      <div class="acoes"><button (click)="confirmarResposta()">{{escolha()?.resposta}}</button><button class="sec" (click)="confirmacao.close()">Manter resposta</button></div>
    </dialog>
  `,
})
export class PerfilComponent {
  private readonly api = inject(ApiService);
  private readonly estado = inject(EstadoService);
  readonly dados = signal<Perfil | null>(null);
  readonly ocupado = signal(false);
  readonly escolha = signal<{ convite: Convite; resposta: Resposta } | null>(null);
  readonly confirmacao = viewChild.required<ElementRef<HTMLDialogElement>>('confirmacao');
  readonly respostas: Resposta[] = ['Pretendo ir', 'Não posso agora'];
  readonly ativas = computed(() => this.dados()?.convites.filter((i) => i.estado === 'Ativa' && !i.presenca) ?? []);
  readonly sugestoes = computed(() => this.dados()?.sugestoes.map((u) => this.unidade(u.nome)).join(' · '));
  readonly preferencias = inject(FormBuilder).nonNullable.group({ aceita: false, favoritaLocal: '0' });
  private readonly horario = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' });

  constructor() { void this.atualizar().catch((erro) => this.erro(erro)); }
  unidade(nome: string) { return nome.replace(/\s*·\s*simulação\s*$/iu, ''); }
  dia(s: string | null) { return s ? s.slice(0, 10).split('-').reverse().join('/') : '—'; }
  data(s: string) { return s ? this.horario.format(new Date(s)) : '—'; }

  async escolher(convite: Convite, resposta: Resposta) {
    if (convite.resposta === 'Aguardando resposta') {
      await this.operar('convites/' + convite.id + '/resposta', { opcao: resposta }, 'Resposta registrada.');
    } else {
      this.escolha.set({ convite, resposta });
      this.confirmacao().nativeElement.showModal();
    }
  }
  async confirmarResposta() {
    const escolha = this.escolha();
    this.confirmacao().nativeElement.close();
    if (escolha) await this.operar('convites/' + escolha.convite.id + '/resposta', { opcao: escolha.resposta }, 'Resposta registrada.');
  }
  async salvar() {
    const { aceita, favoritaLocal } = this.preferencias.getRawValue();
    await this.operar('perfil/preferencias', { aceita, favoritaLocal: Number(favoritaLocal) || null, cep: this.dados()?.cep ?? null }, 'Preferência salva.');
  }
  private async atualizar() {
    const p = await this.api.solicitar<Perfil>('perfil');
    this.dados.set(p);
    this.preferencias.reset({ aceita: p.aceita, favoritaLocal: String(p.favoritaLocal ?? 0) });
  }
  private async operar(caminho: string, corpo: unknown, mensagem: string) {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      await this.api.solicitar(caminho, corpo);
      await this.atualizar();
      this.estado.informar(mensagem, 'sucesso');
    } catch (erro) { this.erro(erro); }
    finally { this.ocupado.set(false); }
  }
  private erro(erro: unknown) { this.estado.informar(erro instanceof Error ? erro.message : 'Não foi possível abrir o perfil.'); }
}
