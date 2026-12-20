record Parametro(int Unidade, string Tipo, int Minimo, int? Limiar);
record Trajeto(int Origem, int Destino, int Viagem, int Conferencia, int Margem);
record Unidade(int Id, string Nome, bool Coleta, bool Recebe, bool Ativa, string Horario);
record Permissao(int Id, int Unidade, bool Ativa);
record Config(int Alerta, int Reserva, int Campanha, int Pausa, int Janela, int Afinidade, int Presenca, int Tempo);
partial class Rede
{
    public object Admin()
    {
        Permitir(Eu.Papel == "admin");
        return new { parametros = Rows("SELECT * FROM parametros"), rotas = Rows("SELECT * FROM rotas"), config = Um<dynamic>("SELECT * FROM config"), operadores = Rows("SELECT id,email,unidade,ativa FROM contas WHERE papel='operador'") };
    }
    public object Configurar(object a)
    {
        Permitir(Eu.Papel == "admin");
        var sql = a switch
        {
            Parametro => "INSERT INTO parametros VALUES(@Unidade,@Tipo,@Minimo,@Limiar,0) ON DUPLICATE KEY UPDATE minimo=@Minimo,limiar=@Limiar,automatica=0",
            Trajeto => "INSERT INTO rotas VALUES(@Origem,@Destino,@Viagem,@Conferencia,@Margem) ON DUPLICATE KEY UPDATE viagem=@Viagem,conferencia=@Conferencia,margem=@Margem",
            Unidade u when u.Id == 0 => "INSERT INTO unidades(nome,coleta,recebe,ativa,horario) VALUES(@Nome,@Coleta,@Recebe,@Ativa,@Horario)",
            Unidade => "UPDATE unidades SET nome=@Nome,coleta=@Coleta,recebe=@Recebe,ativa=@Ativa,horario=@Horario WHERE id=@Id",
            Permissao => "UPDATE contas SET unidade=@Unidade,ativa=@Ativa WHERE id=@Id AND papel='operador'",
            Config => "UPDATE config SET alerta=@Alerta,reserva=@Reserva,campanha=@Campanha,pausa=@Pausa,janela=@Janela,afinidade=@Afinidade,presenca=@Presenca,tempo=@Tempo WHERE id=1",
            _ => throw new Falha("Configuração inválida.")
        };
        Exigir(Exec(sql, a) > 0, "Configuração não encontrada.");
        if (a is Permissao p) Exec("DELETE FROM sessoes WHERE conta=@Id;DELETE FROM comandos WHERE autor=@Id", p);
        Evento(a.GetType().Name, "Configuração alterada", JsonSerializer.Serialize(a));
        return new { ok = true };
    }
}
