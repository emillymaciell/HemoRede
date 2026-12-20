import { Component, computed, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, ErroApi } from './api.service';
import { EstadoService } from './estado.service';
import { Sessao, TIPOS } from './modelos';

@Component({
  selector: 'app-acesso',
  imports: [RouterLink, ReactiveFormsModule],
  template: `
    <div class="entrada">
      <aside>
        <div class="tag">{{institucional() ? 'Acesso institucional' : 'Área do doador'}}</div>
        <div class="entrada-chamada">{{hospital() ? 'Pedidos da sua unidade' : equipe() ? 'Estoque da sua unidade' : 'Suas doações em um só lugar'}}</div>
        <p>{{resumo()}}</p><img [src]="institucional() ? '/unidades.png' : '/bolsa.png'" alt="">
      </aside>
      <div class="painel">
        <a [routerLink]="cadastro() ? '/login' : '/'">Voltar ao {{cadastro() ? 'login' : 'início'}}</a>
        @if (!cadastro()) {
          <div class="acessos" role="navigation" aria-label="Tipo de acesso">
            @for (opcao of opcoes; track opcao.rota) {
              <a [routerLink]="'/' + opcao.rota" [attr.aria-current]="pagina() === opcao.rota ? 'page' : null">{{opcao.nome}}</a>
            }
          </div>
        }
        <div class="tag"></div><h1>{{titulo()}}</h1><p>{{cadastro() ? 'O cadastro é liberado após a conferência de uma doação anterior.' : 'Entre com o e-mail e a senha da sua conta.'}}</p>
        <form [formGroup]="form" (ngSubmit)="enviar()" ngNativeValidate>
          @if (cadastro()) {
            <section><h3>Dados para conferência</h3>
              <div class="grade">
                <label>Nome completo *<input name="nome" formControlName="nome" required></label>
                <label>CPF *<input name="cpf" formControlName="cpf" maxlength="14" placeholder="000.000.000-00" required></label>
              </div>
              <div class="grade">
                <label>Data de nascimento *<input name="nascimento" type="date" formControlName="nascimento" required></label>
                <label>Tipo sanguíneo<select name="tipo" formControlName="tipo" required><option value="">Selecione</option>
                  @for (tipo of tipos; track tipo) {<option [value]="tipo">{{tipo}}</option>}
                </select></label>
              </div>
              <section><label>Sexo *<select name="sexo" formControlName="sexo" required aria-describedby="ajuda-sexo"><option value="">Selecione</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
                <small id="ajuda-sexo">Usado para calcular o intervalo entre doações. A aptidão é confirmada pela equipe na triagem.</small>
              </section>
            </section><section><h3>Acesso à conta</h3></section>
          }
          <div class="grade">
            <label>E-mail *<input name="email" type="email" formControlName="email" autocomplete="username" placeholder="Seu e-mail" required></label>
            <label>Senha *<input name="senha" type="password" formControlName="senha" minlength="8" [attr.autocomplete]="cadastro() ? 'new-password' : 'current-password'" placeholder="Mínimo de 8 caracteres" required></label>
          </div>
          <div class="acoes"><button [disabled]="enviando()">{{cadastro() ? 'Conferir e criar conta' : 'Entrar'}}</button></div>
        </form>
        @if (!cadastro() && !equipe()) {<section><a routerLink="/cadastro">Criar conta de doador</a></section>}
      </div>
    </div>
    <dialog #retorno aria-labelledby="titulo-retorno">
      @if (confirmado()) {
        <h2 id="titulo-retorno">Cadastro confirmado</h2>
        <p>Encontramos uma doação anterior. A unidade confirma a aptidão para doar durante a triagem.</p>
        <div class="acoes"><button (click)="aposCadastro(true)">Acessar meu perfil</button><button class="sec" (click)="aposCadastro(false)">Voltar ao login</button></div>
      } @else {
        <h2 id="titulo-retorno">Cadastro ainda não confirmado</h2>
        <p>Confira se os dados coincidem com o registro da doação anterior. Se houver informação ausente ou diferente, procure a unidade onde você doou.</p>
        <div class="acoes"><button (click)="retorno.close()">Revisar dados</button><button class="sec" (click)="retorno.close(); estado.navegar('onde')">Consultar onde doar</button></div>
      }
    </dialog>
  `,
})
export class AcessoComponent {
  private readonly api = inject(ApiService);
  readonly estado = inject(EstadoService);
  readonly pagina = input.required<string>();
  readonly retorno = viewChild.required<ElementRef<HTMLDialogElement>>('retorno');
  readonly enviando = signal(false);
  readonly confirmado = signal(false);
  readonly cadastro = computed(() => this.pagina() === 'cadastro');
  readonly equipe = computed(() => this.pagina() === 'equipe');
  readonly hospital = computed(() => this.pagina() === 'hospital');
  readonly institucional = computed(() => this.equipe() || this.hospital());
  readonly titulo = computed(() => this.cadastro() ? 'Criar conta de doador' : this.hospital() ? 'Entrar como hospital' : this.equipe() ? 'Entrar como hemocentro' : 'Entrar como doador');
  readonly resumo = computed(() => this.hospital() ? 'Abra pedidos, acompanhe o atendimento e confira as bolsas recebidas.' : this.equipe() ? 'Acompanhe o estoque, as convocações e os remanejamentos da sua unidade.' : 'Consulte seu histórico de doações e escolha se quer receber novos convites.');
  readonly opcoes = [{ rota: 'login', nome: 'Doador' }, { rota: 'equipe', nome: 'Hemocentro' }, { rota: 'hospital', nome: 'Hospital' }];
  readonly tipos = TIPOS;
  readonly form = inject(FormBuilder).nonNullable.group({
    nome: '', cpf: '', nascimento: '', tipo: '', sexo: '',
    email: ['', Validators.required], senha: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor() { effect(() => { this.pagina(); this.form.reset(); }); }

  async enviar() {
    if (this.enviando() || this.form.invalid) return;
    this.enviando.set(true);
    this.estado.informar('');
    try {
      const valores = this.form.getRawValue();
      if (this.cadastro()) {
        await this.api.solicitar('cadastro', valores);
        this.confirmado.set(true);
        this.retorno().nativeElement.showModal();
      } else {
        await this.entrar();
      }
    } catch (erro) {
      if (this.cadastro() && erro instanceof ErroApi && erro.status === 422) {
        this.confirmado.set(false);
        this.retorno().nativeElement.showModal();
      } else this.estado.informar(erro instanceof Error ? erro.message : 'Não foi possível entrar.');
    } finally { this.enviando.set(false); }
  }

  async aposCadastro(acessar: boolean) {
    this.retorno().nativeElement.close();
    if (!acessar) { await this.estado.navegar('login'); return; }
    try { await this.entrar('Cadastro confirmado. A unidade confirma a aptidão na triagem.'); }
    catch { await this.estado.navegar('login', 'Cadastro confirmado. Entre com seu e-mail e senha.'); }
  }

  private async entrar(mensagem = '') {
    const { email, senha } = this.form.getRawValue();
    await this.api.solicitar('login', { email, senha });
    const hospital = this.hospital() && (await this.api.solicitar<Sessao>('eu')).papel === 'operador';
    await this.estado.navegar(hospital ? 'pedidos' : '', mensagem);
  }
}
