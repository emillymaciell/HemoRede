export interface Unidade {
  id: number;
  nome: string;
  coleta: boolean;
  recebe: boolean;
  ativa: boolean;
}
export interface Sessao {
  id: number;
  papel: 'operador' | 'doador' | 'admin';
  unidade: number;
  nome: string;
}
export interface Tela {
  pagina: string;
  sessao?: Sessao;
  unidades: Unidade[];
}
export interface Cadastro {
  nome: string;
  cpf: string;
  nascimento: string;
  tipo: string;
  sexo: string;
  email: string;
  senha: string;
}
export const TIPOS = ['O−', 'O+', 'A−', 'A+', 'B−', 'B+', 'AB−', 'AB+'].map((tipo) => tipo.replace('−', '-'));
