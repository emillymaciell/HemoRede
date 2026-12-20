using System.Text.RegularExpressions;
using System.Net.Mail;
record Cadastro(string Nome, string Cpf, DateOnly Nascimento, string Tipo, string Email, string Senha, string? Sexo);
record Preferencia(bool Aceita, int? Favorita, string? Cep);
record PreferenciaDiretorio(bool Aceita, int? FavoritaLocal, string? Cep);
record Intervalo(DateOnly? Ultima, int Contagem, int? Limite, DateOnly? Estimada, int? Dias, string Situacao);
partial class Rede
{
    DateOnly Hoje => DateOnly.FromDateTime(Agora.AddHours(-3));
    public object Cadastrar(Cadastro a)
    {
        var sexo = a.Sexo?.Trim().ToUpperInvariant();
        Exigir(sexo is "F" or "M", "Informe o sexo registrado na unidade.", 400);
        var cpf = Texto(a.Cpf, 14).Replace(".", "").Replace("-", "");
        var email = Texto(a.Email, 180);
        Exigir(Regex.IsMatch(cpf, "^[0-9]{11}$") && MailAddress.TryCreate(email, out var mail) && mail.Address == email && Texto(a.Senha, 150).Length >= 8, "Confira CPF, e-mail e senha de ao menos 8 caracteres.", 400);
        var pessoa = Lista<int>(@"SELECT p.id FROM pessoas p WHERE cpf=@cpf AND nascimento=@nascimento AND nome=@nome AND tipo=@Tipo AND p.sexo=@sexo
 AND EXISTS(SELECT 1 FROM presencas s JOIN doacoes d ON d.presenca=s.id WHERE s.pessoa=p.id AND d.quando<=@Agora)",
        new { cpf, nascimento = a.Nascimento.ToDateTime(TimeOnly.MinValue), nome = Texto(a.Nome, 100), a.Tipo, sexo, Agora }).SingleOrDefault();
        Exigir(pessoa > 0, "Cadastro ainda não confirmado. Confira os dados da doação anterior.", 422);
        Exec("INSERT INTO contas(email,senha,papel,pessoa) VALUES(@email,@hash,'doador',@pessoa); UPDATE pessoas SET aceita=0 WHERE id=@pessoa", new { email, hash = Senhas.HashPassword("", a.Senha), pessoa });
        Evento($"pessoa:{pessoa}", "Conta criada"); return new { ok = true };
    }
    public object Preferencias(Preferencia a) => SalvarPreferencias(a.Aceita, a.Cep, a.Favorita, false);
    public object PreferenciasDiretorio(PreferenciaDiretorio a) => SalvarPreferencias(a.Aceita, a.Cep, a.FavoritaLocal, true);

    object SalvarPreferencias(bool aceita, string? cep, int? favorita, bool diretorio)
    {
        Permitir(Eu.Papel == "doador");
        Exigir(string.IsNullOrEmpty(cep) || Regex.IsMatch(cep, "^[0-9]{8}$"), "CEP inválido.", 400);
        if (favorita != null)
        {
            var consulta = diretorio
                ? "SELECT COUNT(*) FROM diretorio WHERE id=@favorita"
                : "SELECT COUNT(*) FROM unidades WHERE id=@favorita AND ativa AND coleta";
            Exigir(Um<int>(consulta, new { favorita }) == 1, "Escolha uma unidade de coleta da lista.");
        }
        var atualizar = diretorio
            ? "UPDATE pessoas SET aceita=@aceita,favorita_local=@favorita,cep=@cep WHERE id=@Pessoa"
            : "UPDATE pessoas SET aceita=@aceita,favorita=@favorita,cep=@cep WHERE id=@Pessoa";
        Exec(atualizar, new { aceita, favorita, cep, Eu.Pessoa });
        Evento($"pessoa:{Eu.Pessoa}", "Preferências alteradas", aceita ? "Convites ativos" : "Convites pausados");
        return new { ok = true };
    }
    public static Intervalo Calcular(DateOnly hoje, string? sexo, IEnumerable<DateOnly> historico)
    {
        var datas = historico.Where(d => d <= hoje).OrderDescending().ToList();
        var n = datas.Count(d => d.AddMonths(12) > hoje);
        int? limite = sexo switch { "M" => 4, "F" => 3, _ => null };
        if (datas.Count == 0 || limite == null) return new(datas.Count == 0 ? null : datas[0], n, limite, null, null, datas.Count == 0 ? "Sem doações registradas" : "Sem dados suficientes");
        var estimada = datas[0].AddMonths(sexo == "M" ? 2 : 3);
        if (datas.Count >= limite)
        {
            var vaga = datas[limite.Value - 1].AddMonths(12);
            if (vaga > estimada) estimada = vaga;
        }
        var dias = Math.Max(0, estimada.DayNumber - hoje.DayNumber);
        return new(datas[0], n, limite, estimada, dias, dias == 0 ? "Intervalo cumprido" : dias <= 7 ? "Quase lá" : "Aguardando intervalo");
    }
    List<dynamic> HistoricoPessoa(int pessoa) => Rows(@"SELECT d.quando,s.unidade,u.nome FROM doacoes d JOIN presencas s ON s.id=d.presenca JOIN unidades u ON u.id=s.unidade WHERE s.pessoa=@pessoa ORDER BY d.quando DESC", new { pessoa });
    Intervalo Calendario(string? sexo, List<dynamic> hist) => Calcular(Hoje, sexo, hist.Select(x => DateOnly.FromDateTime(((DateTime)x.quando).AddHours(-3))));
    public object Perfil()
    {
        Permitir(Eu.Papel == "doador");
        int pessoa = Eu.Pessoa;
        var p = Um<dynamic>("SELECT nome,tipo,codigo,aceita,favorita,favorita_local AS favoritaLocal,cep,sexo FROM pessoas WHERE id=@pessoa", new { pessoa });
        var historico = HistoricoPessoa(pessoa);
        var intervalo = Calendario((string?)p.sexo, historico);
        var sugestoes = intervalo.Dias == 0 ? Rows(@"SELECT u.id,u.nome FROM unidades u JOIN parametros p ON p.unidade=u.id
 LEFT JOIN bolsas b ON b.unidade=u.id AND b.tipo=p.tipo AND b.estado='Livre' AND b.validade>@Agora
 WHERE p.tipo=@tipo AND u.coleta AND u.ativa GROUP BY u.id,p.minimo HAVING COUNT(b.id)<p.minimo
 ORDER BY (p.minimo-COUNT(b.id))/p.minimo DESC,p.minimo-COUNT(b.id) DESC,u.id=@fav DESC,u.id LIMIT 3", new { tipo = (string)p.tipo, Agora, fav = (int?)p.favorita }) : [];
        var convites = Rows(@"SELECT i.id,i.resposta,i.respondido,c.estado,c.preventiva,c.fim,u.nome,u.horario,s.id presenca,d.id doacao FROM convites i JOIN campanhas c ON c.id=i.campanha JOIN unidades u ON u.id=c.unidade LEFT JOIN presencas s ON s.convite=i.id LEFT JOIN doacoes d ON d.presenca=s.id WHERE i.pessoa=@pessoa ORDER BY i.id DESC", new { pessoa });
        var unidadesFavoritas = Rows("SELECT id,nome FROM diretorio ORDER BY nome,id");
        return new { p.nome, p.tipo, p.codigo, p.aceita, p.favorita, p.favoritaLocal, p.cep, intervalo, historico, sugestoes, convites, unidadesFavoritas };
    }
    public object Diretorio(string? chaveMapTiler) => new
    {
        tipos = Lista<string>("SELECT tipo FROM tipos"),
        locais = Rows("SELECT * FROM diretorio ORDER BY id"),
        chaveMapTiler = chaveMapTiler?.Trim()
    };
}
