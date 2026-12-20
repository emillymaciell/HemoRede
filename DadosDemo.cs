partial class Rede
{
    public int AmpliarDoadoresDemo(string senha)
    {
        if (senha is not { Length: >= 10 and <= 150 } || senha.Trim() != senha)
            throw new InvalidOperationException("Defina DemoPassword para as novas contas fictícias.");
        Iniciar();
        Exigir(Um<int>("SELECT COUNT(*) FROM unidades WHERE id IN (1,4) AND coleta AND ativa") == 2,
            "Configure as duas unidades de coleta da demo antes de ampliar sua base.");
        Exigir(Um<int>("SELECT COUNT(*) FROM contas WHERE email IN ('brotas@hemocentro','suburbio@hospital','rafael@demo.test')") == 3,
            "Não foi encontrado o cenário de demonstração esperado.");
        var tipos = new[] { "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-" };
        int criados = 0;
        foreach (var (tipo, ix) in tipos.Select((t, i) => (t, i)))
        {
            string prefixo = tipo[..^1] + (tipo[^1] == '+' ? "p" : "n");
            for (int caso = 1; caso <= 5; caso++)
            {
                string email = $"doador-{prefixo}{caso:00}@demo.test";
                if (Um<int>("SELECT COUNT(*) FROM contas WHERE email=@email", new { email }) > 0) continue;
                string sexo = (caso + ix) % 2 == 0 ? "F" : "M";
                string nome = $"Doador Demo {tipo} {caso:00}";
                string cpf = $"DEMO{ix * 5 + caso:0000000}";
                int pessoa = Novo(@"INSERT INTO pessoas(nome,cpf,nascimento,tipo,sexo,aceita)
 VALUES(@nome,@cpf,@nascimento,@tipo,@sexo,@aceita)",
                    new { nome, cpf, nascimento = new DateTime(1990 + ix, caso, 12), tipo, sexo, aceita = caso != 4 });
                Exec(@"INSERT INTO contas(email,senha,papel,pessoa) VALUES(@email,@hash,'doador',@pessoa)",
                    new { email, hash = Senhas.HashPassword("", senha), pessoa });

                int unidade = caso == 2 ? 4 : 1;
                var dias = caso switch { 1 => 132 + ix, 2 => 168 + ix, 3 => 205 + ix, 4 => 190 + ix, _ => 14 + ix };
                RegistrarHistoricoDemo(pessoa, tipo, unidade, Agora.AddDays(-dias), caso == 5);
                if (caso == 3)
                    RegistrarHistoricoDemo(pessoa, tipo, 4, Agora.AddDays(-315 - ix), false);
                criados++;
            }
        }
        PreencherCodigosDoadores();
        tx!.Commit();
        return criados;
    }

    void RegistrarHistoricoDemo(int pessoa, string tipo, int unidade, DateTime chegada, bool descarte)
    {
        var quando = chegada.AddHours(1);
        int presenca = Novo("INSERT INTO presencas(unidade,pessoa,quando) VALUES(@unidade,@pessoa,@chegada)",
            new { unidade, pessoa, chegada });
        int doacao = Novo("INSERT INTO doacoes(presenca,quando,estado) VALUES(@presenca,@quando,@estado)",
            new { presenca, quando, estado = descarte ? "Descartada" : "Liberada" });
        if (descarte) return;
        string id = $"HIST-DEMO-{doacao}";
        // Históricos antigos já utilizados; nunca entram no estoque atual.
        Exec(@"INSERT INTO bolsas(id,unidade,tipo,validade,estado,doacao,usadoEm)
 VALUES(@id,@unidade,@tipo,@validade,'Usada',@doacao,@usadoEm)",
            new { id, unidade, tipo, validade = quando.AddDays(30), doacao, usadoEm = quando.AddDays(2) });
        Exec(@"INSERT INTO eventos(unidade,quando,objeto,acao) VALUES(@unidade,@liberada,@objeto,'Liberação para estoque'),(@unidade,@usada,@objeto,'Uso histórico')",
            new { unidade, liberada = quando.AddHours(8), usada = quando.AddDays(2), objeto = $"bolsa:{id}" });
    }
}