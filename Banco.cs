global using Dapper;
global using MySqlConnector;
global using System.Text.Json;
global using static Validacao;
using Microsoft.AspNetCore.Identity;
using System.Security.Cryptography;
using System.Text;

class Falha(string msg, int status = 409) : Exception(msg) { public int Status => status; }
static class Validacao
{
    public static void Exigir(bool ok, string msg, int status = 409) { if (!ok) throw new Falha(msg, status); }
    public static void Permitir(bool ok) => Exigir(ok, "Acesso negado para este perfil ou unidade.", 403);
    public static string Texto(string? s, int max = 240)
    {
        Exigir(!string.IsNullOrWhiteSpace(s) && s.Length <= max, "Preencha o campo obrigatório corretamente.", 400);
        return s!.Trim();
    }
    public static string Hash(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
    public static PasswordHasher<string> Senhas = new();
    public static JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
}
class Conta
{
    public int Id { get; set; }
    public int Unidade { get; set; }
    public int Pessoa { get; set; }
    public string Papel { get; set; } = ""; public string Nome { get; set; } = "";
}
partial class Rede(string conexao) : IDisposable
{
    readonly MySqlConnection db = new(conexao);
    MySqlTransaction? tx;
    public DateTime Agora { get; private set; }
    public Conta Eu { get; private set; } = new();
    int U => Eu.Unidade;
    public void Dispose() { tx?.Dispose(); db.Dispose(); }
    int Exec(string sql, object? p = null) => db.Execute(sql, p, tx);
    T Um<T>(string sql, object? p = null) => db.QueryFirstOrDefault<T>(sql, p, tx) ?? throw new Falha("Registro não encontrado.", 404);
    List<T> Lista<T>(string sql, object? p = null) => db.Query<T>(sql, p, tx).ToList();
    List<dynamic> Rows(string sql, object? p = null) => Lista<dynamic>(sql, p);
    int Novo(string sql, object? p = null) => Um<int>(sql + "; SELECT LAST_INSERT_ID()", p);
    void Evento(string objeto, string acao, string? motivo = null, int? unidade = null) =>
    Exec("INSERT INTO eventos(autor,unidade,quando,objeto,acao,motivo) VALUES(NULLIF(@a,0),NULLIF(@u,0),@Agora,@objeto,@acao,@motivo)", new { a = Eu.Id, u = unidade ?? U, Agora, objeto, acao, motivo });
    public void Migrar(string? senha)
    {
        db.Open();
        Exec("CREATE TABLE IF NOT EXISTS versoes(nome VARCHAR(160) PRIMARY KEY)");
        var asm = typeof(Rede).Assembly;
        foreach (var arquivo in asm.GetManifestResourceNames().Where(x => x.EndsWith(".sql")).Order())
        {
            if (Um<int>("SELECT COUNT(*) FROM versoes WHERE nome=@arquivo", new { arquivo }) > 0) continue;
            using var reader = new StreamReader(asm.GetManifestResourceStream(arquivo)!);
            Exec(reader.ReadToEnd());
            Exec("INSERT INTO versoes VALUES(@arquivo)", new { arquivo });
        }
        if (Um<int>("SELECT COUNT(*) FROM unidades") == 0)
        {
            if (senha is not { Length: >= 10 and <= 150 } || senha.Trim() != senha) throw new InvalidOperationException("Defina DemoPassword com 10 a 150 caracteres para iniciar o cenário.");
            Iniciar(); Popular(senha); PreencherCodigosDoadores(); tx!.Commit();
        }
        else if (Um<int>("SELECT COUNT(*) FROM pessoas WHERE codigo IS NULL") > 0)
        {
            Iniciar(); PreencherCodigosDoadores(); tx!.Commit();
        }
    }

    void PreencherCodigosDoadores()
    {
        foreach (var linha in Rows("SELECT id,tipo FROM pessoas WHERE codigo IS NULL ORDER BY id"))
        {
            int id = linha.id;
            string tipo = linha.tipo;
            string prefixo = tipo[..^1] + (tipo[^1] == '+' ? "P" : "N");
            var usados = Lista<string>("SELECT codigo FROM pessoas WHERE tipo=@tipo AND codigo IS NOT NULL", new { tipo }).ToHashSet();
            var inicio = System.Security.Cryptography.RandomNumberGenerator.GetInt32(10000);
            var codigo = Enumerable.Range(0, 10000)
                .Select(i => prefixo + ((inicio + i) % 10000).ToString("D4", System.Globalization.CultureInfo.InvariantCulture))
                .FirstOrDefault(c => !usados.Contains(c))
                ?? throw new InvalidOperationException("Faixa de códigos de doador esgotada.");
            Exec("UPDATE pessoas SET codigo=@codigo WHERE id=@id AND codigo IS NULL", new { codigo, id });
        }
    }
    void Iniciar()
    {
        if (db.State != System.Data.ConnectionState.Open) db.Open();
        tx = db.BeginTransaction(System.Data.IsolationLevel.ReadCommitted);
        // Serializa as decisões que compartilham saldo, parâmetros ou filtros da rede do MVP.
        Um<int>("SELECT id FROM config WHERE id=1 FOR UPDATE");
        Agora = Um<DateTime>("SELECT UTC_TIMESTAMP(6)");
    }
    public async ValueTask<object?> Processar(EndpointFilterInvocationContext ctx, EndpointFilterDelegate next)
    {
        Iniciar();
        var h = ctx.HttpContext;
        string token = Hash(h.Request.Cookies["hr"] ?? "");
        if (h.Request.Path != "/api/login" && h.Request.Path != "/api/cadastro" && h.Request.Path != "/api/diretorio")
        {
            Eu = Lista<Conta>(@"SELECT c.*,coalesce(u.nome,p.nome,'Administração') nome FROM contas c
 JOIN sessoes s ON s.conta=c.id LEFT JOIN unidades u ON u.id=c.unidade LEFT JOIN pessoas p ON p.id=c.pessoa
 WHERE s.token=@token AND s.fim>@Agora AND c.ativa AND coalesce(u.ativa,1)", new { token, Agora }).SingleOrDefault() ?? throw new Falha("Entre para continuar.", 401);
        }
        if (Eu.Id > 0) Atualizar();
        var chave = h.Request.Headers["Idempotency-Key"].ToString();
        bool cache = Eu.Id > 0 && h.Request.Method == "POST" && chave != "" && h.Request.Path != "/api/sair";
        string assinatura = "";
        if (cache)
        {
            Exigir(Guid.TryParseExact(chave, "D", out _), "Chave de operação inválida.", 400);
            assinatura = Hash(h.Request.Path + JsonSerializer.Serialize(ctx.Arguments.Where(a => a is not (Rede or HttpContext)), Json));
            var anterior = Rows("SELECT * FROM comandos WHERE autor=@Id AND chave=@chave", new { Eu.Id, chave }).SingleOrDefault();
            if (anterior != null)
            {
                Exigir(assinatura == anterior.assinatura, "Chave usada em outra operação.");
                tx!.Commit(); return Results.Text((string)anterior.resultado, "application/json");
            }
        }
        var result = await next(ctx);
        if (cache) Exec("INSERT INTO comandos VALUES(@Id,@chave,@assinatura,@resultado)", new { Eu.Id, chave, assinatura, resultado = JsonSerializer.Serialize(result, Json) });
        tx!.Commit();
        return result;
    }
    public object Login(Acesso a, HttpContext h)
    {
        var email = Texto(a.Email, 180);
        var c = Rows("SELECT c.id,c.senha FROM contas c LEFT JOIN unidades u ON u.id=c.unidade WHERE c.email=@email AND c.ativa AND coalesce(u.ativa,1)", new { email }).SingleOrDefault();
        Exigir(c != null && Senhas.VerifyHashedPassword("", (string)c!.senha, Texto(a.Senha, 150)) != PasswordVerificationResult.Failed, "E-mail ou senha inválidos.", 401);
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        Exec("DELETE FROM sessoes WHERE fim<=@Agora; INSERT INTO sessoes VALUES(@hash,@id,@fim)", new { Agora, hash = Hash(token), id = (int)c!.id, fim = Agora.AddHours(8) });
        h.Response.Cookies.Append("hr", token, new() { HttpOnly = true, SameSite = SameSiteMode.Strict, Secure = h.Request.IsHttps || !string.IsNullOrEmpty(h.RequestServices.GetRequiredService<IConfiguration>()["DeployDemo:AccessPassword"]), Path = "/" });
        return new { ok = true };
    }
    public object Sair(HttpContext h)
    {
        Exec("DELETE FROM sessoes WHERE token=@t", new { t = Hash(h.Request.Cookies["hr"] ?? "") });
        h.Response.Cookies.Delete("hr"); return new { ok = true };
    }
    void Operador(int? unidade = null)
    {
        Permitir(Eu.Papel == "operador" && (unidade == null || unidade == U));
    }
    void Popular(string senha)
    {
        Exec(@"INSERT INTO unidades(id,nome,coleta,horario,inicio) VALUES
 (1,'Hemocentro Coordenador (Brotas) · Simulação',1,'Segunda a sexta, 7h às 16h',UTC_TIMESTAMP()-INTERVAL 400 DAY),
 (2,'Hospital do Subúrbio · Simulação',0,'24 horas',UTC_TIMESTAMP()),
 (3,'Hospital Geral Roberto Santos · Simulação',0,'24 horas',UTC_TIMESTAMP()),
 (4,'Centro Norte · Simulação',1,'Segunda a sábado, 8h às 14h',UTC_TIMESTAMP());
 INSERT INTO rotas VALUES(1,2,90,30,180),(1,3,120,30,120),(1,4,90,30,60),(4,2,70,40,90);
 INSERT INTO pessoas(id,nome,cpf,nascimento,tipo,sexo,aceita) VALUES
 (1,'Rafael Silva','00000000001','1992-03-01','O-','M',1),
 (2,'Ana Lima','00000000002','1995-04-10','O-','F',0),
 (3,'Lia Cruz','00000000003','1993-04-10','O-',NULL,0),
 (4,'Luís Alves','00000000004','1997-05-20','B+','M',1),
 (5,'Joana Reis','00000000005','1997-05-20','O-','F',0);
 INSERT INTO presencas(unidade,pessoa,quando) SELECT 1,id,UTC_TIMESTAMP()-INTERVAL 151 DAY FROM pessoas WHERE id<>5;
 INSERT INTO doacoes(presenca,quando,estado) SELECT id,quando+INTERVAL 1 HOUR,'Liberada' FROM presencas;
 INSERT INTO bolsas(id,unidade,tipo,validade,estado,doacao,localPedido,usadoEm) SELECT concat('ANT-',d.id),1,p.tipo,d.quando+INTERVAL 30 DAY,'Usada',d.id,NULL,d.quando+INTERVAL 2 DAY FROM doacoes d JOIN presencas s ON s.id=d.presenca JOIN pessoas p ON p.id=s.pessoa");
        foreach (var (email, u, p) in new[] { ("brotas@hemocentro", 1, 0), ("suburbio@hospital", 2, 0), ("robertosantos@hospital", 3, 0), ("norte@hemocentro", 4, 0), ("admin@demo.test", 0, 0), ("rafael@demo.test", 0, 1), ("luis@demo.test", 0, 4) })
            Exec("INSERT INTO contas(email,senha,papel,unidade,pessoa) VALUES(@email,@hash,@papel,NULLIF(@u,0),NULLIF(@p,0))", new { email, hash = Senhas.HashPassword("", senha), papel = u > 0 ? "operador" : p > 0 ? "doador" : "admin", u, p });
        foreach (var (tipo, q, m) in new[] { ("O-", 8, 20), ("O+", 24, 30), ("A-", 6, 12), ("A+", 42, 25), ("B-", 15, 10), ("B+", 32, 20), ("AB-", 9, 8), ("AB+", 18, 10) })
        {
            Exec("INSERT INTO parametros VALUES(1,@tipo,@m,IF(@tipo='B+',35,NULL),0)", new { tipo, m });
            for (int i = 0; i < q; i++)
            {
                var especial = tipo == "A+" && i < 4;
                var id = especial ? new[] { "HR-1031", "HR-1042", "HR-1057", "HR-1063" }[i] : $"B-{tipo}-{i:D2}";
                if (tipo == "B+" && i < 2) id = i == 0 ? "HR-1112" : "HR-1118";
                var validade = tipo == "B+" && i < 2 ? Agora.AddHours(60 + 24 * i) : especial ? Agora.AddHours(new[] { 2, 52, 76, 100 }[i]) : Agora.AddDays(15 + i % 15);
                Exec("INSERT INTO bolsas(id,unidade,tipo,validade,estado,doacao,localPedido,usadoEm) VALUES(@id,1,@tipo,@validade,'Livre',NULL,NULL,NULL)", new { id, tipo, validade });
            }
        }
        Exec(@"INSERT INTO bolsas(id,unidade,tipo,validade,estado) VALUES('HR-1070',1,'B+',UTC_TIMESTAMP()-INTERVAL 1 DAY,'Descartada');
 INSERT INTO parametros VALUES(4,'O-',10,NULL,0),(2,'A+',5,NULL,0),(3,'A+',5,NULL,0)");
        for (int i = 1; i <= 5; i++) foreach (int u in new[] { 2, 3 }) if (i <= u + 2)
            Exec("INSERT INTO bolsas(id,unidade,tipo,validade,estado,doacao,localPedido,usadoEm) VALUES(@id,@u,'A+',@v,'Livre',NULL,NULL,NULL)", new { id = $"D-{u}-{i}", u, v = Agora.AddDays(20) });
        for (int i = 0; i < 28; i++) Exec("INSERT INTO bolsas(id,unidade,tipo,validade,estado,doacao,localPedido,usadoEm) VALUES(@id,1,'B+',@v,'Usada',NULL,NULL,@dia)", new { id = $"USO-{i}", v = Agora.AddDays(5), dia = Agora.AddDays(-1 - i / 2) });
        Exec("INSERT INTO eventos(unidade,quando,objeto,acao) SELECT unidade,COALESCE(usadoEm,@Agora),concat('bolsa:',id),CASE estado WHEN 'Usada' THEN 'Uso histórico' WHEN 'Descartada' THEN 'Descarte por vencimento' ELSE 'Estoque inicial' END FROM bolsas", new { Agora });
    }
}
record Acesso(string Email, string Senha);
