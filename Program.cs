var ampliarDemo = args.Contains("--ampliar-demo", StringComparer.Ordinal);
var builder = WebApplication.CreateBuilder(args.Where(x => x != "--ampliar-demo").ToArray());
builder.Configuration.AddJsonFile("appsettings.MapTiler.local.json", optional: true, reloadOnChange: true).AddEnvironmentVariables();
var cs = new MySqlConnectionStringBuilder(builder.Configuration.GetConnectionString("MySql") ?? throw new Exception("Defina ConnectionStrings__MySql")) { DateTimeKind = MySqlDateTimeKind.Utc }.ConnectionString;
builder.Services.AddScoped(_ => new Rede(cs));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
var app = builder.Build();
if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("RAILWAY_ENVIRONMENT_ID")) &&
    string.IsNullOrEmpty(builder.Configuration["DeployDemo:AccessPassword"]))
    throw new InvalidOperationException("Configure DeployDemo__AccessPassword antes de hospedar esta demonstração.");
if (ampliarDemo)
{
    var destino = new MySqlConnectionStringBuilder(cs);
    if (destino.Server is not ("localhost" or "127.0.0.1" or "::1") ||
        !destino.Database.EndsWith("_demo", StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException("A carga só pode rodar em MySQL local com um banco terminado em _demo.");
    using var demo = new Rede(cs);
    demo.Migrar(builder.Configuration["DemoPassword"]);
    Console.WriteLine($"Doadores fictícios adicionados: {demo.AmpliarDoadoresDemo(builder.Configuration["DemoPassword"] ?? "")}");
    return;
}
using (var rede = new Rede(cs)) rede.Migrar(builder.Configuration["DemoPassword"]);
if (builder.Configuration["DeployDemo:AccessPassword"] is { Length: > 0 } senhaDemo)
{
    if (senhaDemo.Length < 16 || senhaDemo.Trim() != senhaDemo)
        throw new InvalidOperationException("Defina uma senha de acesso à demonstração com pelo menos 16 caracteres.");
    var autorizado = System.Text.Encoding.UTF8.GetBytes("Basic " + Convert.ToBase64String(
        System.Text.Encoding.UTF8.GetBytes("demo:" + senhaDemo)));
    app.Use(async (h, next) =>
    {
        if (h.Request.Path == "/health" || System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
            System.Text.Encoding.UTF8.GetBytes(h.Request.Headers.Authorization.ToString()), autorizado))
        {
            await next();
            return;
        }
        h.Response.Headers.CacheControl = "no-store";
        h.Response.Headers.WWWAuthenticate = "Basic realm=\"Demonstracao HemoRede\", charset=\"UTF-8\"";
        h.Response.StatusCode = StatusCodes.Status401Unauthorized;
    });
}
else
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.MapGet("/health", () => Results.NoContent());
app.UseDefaultFiles();
app.UseStaticFiles();
app.Use(async (h, next) =>
{
    h.Response.Headers.CacheControl = "no-store";
    try
    {
        if (HttpMethods.IsPost(h.Request.Method) && h.Request.Headers["Sec-Fetch-Site"] == "cross-site") throw new Falha("Origem não permitida.", 403);
        await next();
    }
    catch (Falha f) { h.Response.StatusCode = f.Status; await h.Response.WriteAsJsonAsync(new { erro = f.Message }); }
    catch (MySqlException e) when (e.Number is 1062 or 1452 or 3819 or 1406 or 1048 or 1265)
    {
        h.Response.StatusCode = 409; await h.Response.WriteAsJsonAsync(new { erro = e.Number == 1062 ? "Já existe um registro para esta operação." : "Dados inválidos ou referência inexistente." });
    }
});
var api = app.MapGroup("/api").AddEndpointFilter((ctx, next) => ctx.HttpContext.RequestServices.GetRequiredService<Rede>().Processar(ctx, next));
api.MapPost("/login", (Rede r, Acesso a, HttpContext h) => r.Login(a, h));
api.MapPost("/sair", (Rede r, HttpContext h) => r.Sair(h));
api.MapGet("/eu", (Rede r) => r.Eu);
api.MapGet("/painel", (Rede r) => r.Painel());
api.MapPost("/pedidos", (Rede r, Abrir a) => r.AbrirPedido(a));
api.MapGet("/pedidos/{id:int}/revisao", (Rede r, int id) => r.Revisar(id));
api.MapPost("/pedidos/{id:int}/encerrar", (Rede r, int id, Motivo a) => r.Fechar(id, a));
api.MapPost("/pedidos/{id:int}/reservar", (Rede r, int id, Selecao a) => r.Reservar(id, a));
api.MapPost("/remessas/{id:int}/despachar", (Rede r, int id) => r.Despachar(id));
api.MapPost("/remessas/{id:int}/cancelar", (Rede r, int id, Motivo a) => r.Cancelar(id, a.Justificativa));
api.MapPost("/remessas/{id:int}/conferir", (Rede r, int id, Conferir a) => r.Receber(id, a));
api.MapPost("/remessas/{id:int}/resolver", (Rede r, int id, Resolver a) => r.ResolverItem(id, a));
api.MapGet("/diretorio", (Rede r, IConfiguration config) => r.Diretorio(config["MapTiler:ApiKey"]));
api.MapGet("/rede", (Rede r) => r.Unidades());
api.MapPost("/cadastro", (Rede r, Cadastro a) => r.Cadastrar(a));
api.MapGet("/perfil", (Rede r) => r.Perfil());
api.MapPost("/perfil", (Rede r, Preferencia a) => r.Preferencias(a));
api.MapPost("/perfil/preferencias", (Rede r, PreferenciaDiretorio a) => r.PreferenciasDiretorio(a));
api.MapGet("/atendimentos", (Rede r) => r.Atendimentos());
api.MapGet("/atendimentos/historico", (Rede r, string? periodo, DateOnly? de, DateOnly? ate, string? codigo, int? pagina) => r.HistoricoAtendimentos(periodo, de, ate, codigo, pagina));
api.MapGet("/atendimentos/doador", (Rede r, string codigo) => r.ConsultarDoador(codigo));
api.MapPost("/presencas", (Rede r, Atendimento a) => r.Presenca(a));
api.MapPost("/presencas/{id:int}/doar", (Rede r, int id, Registro a) => r.Doar(id, a));
api.MapPost("/doacoes/{id:int}/liberar", (Rede r, int id, Liberacao a) => r.Destinar(id, a));
api.MapPost("/doacoes/{id:int}/descartar", (Rede r, int id, Motivo a) => r.Destinar(id, null, a.Justificativa));
api.MapGet("/estoque/sugestao", (Rede r, string tipo, int quantidade) => r.SugerirUso(tipo, quantidade));
api.MapPost("/estoque/separar", (Rede r, Separacao a) => r.Separar(a));
api.MapGet("/bolsas", (Rede r) => r.Bolsas());
api.MapGet("/bolsas/{id}/historico", (Rede r, string id) => r.Historico(id));
api.MapPost("/bolsas/{id}/usar", (Rede r, string id) => r.Usar(id));
api.MapPost("/bolsas/{id}/descartar", (Rede r, string id, Motivo a) => r.Descartar(id, a.Justificativa));
api.MapGet("/campanhas", (Rede r) => r.Campanhas());
api.MapPost("/campanhas", (Rede r, Preparar a) => r.PrepararCampanha(a.Tipo));
api.MapPost("/campanhas/{id:int}/ativar", (Rede r, int id) => r.Estado(id, "Ativa"));
api.MapPost("/campanhas/{id:int}/encerrar", (Rede r, int id) => r.Estado(id, "Encerrada"));
api.MapPost("/campanhas/{id:int}/cancelar", (Rede r, int id, Motivo a) => r.Estado(id, "Cancelada", a.Justificativa));
api.MapGet("/campanhas/{id:int}/candidatos", (Rede r, int id) => r.Candidatos(id));
api.MapPost("/campanhas/{id:int}/enviar", (Rede r, int id, Envio a) => r.Enviar(id, a));
api.MapPost("/preventiva", (Rede r, Regra a) => r.ConfigurarRegra(a));
api.MapPost("/preventiva/executar", (Rede r, Preparar a) => r.Rodada(a.Tipo));
api.MapPost("/convites/{id:int}/resposta", (Rede r, int id, Resposta a) => r.Responder(id, a));
api.MapPost("/convites/{id:int}/ausencia", (Rede r, int id) => r.Ausencia(id));
api.MapGet("/admin", (Rede r) => r.Admin());
api.MapPost("/admin/parametros", (Rede r, Parametro a) => r.Configurar(a));
api.MapPost("/admin/rotas", (Rede r, Trajeto a) => r.Configurar(a));
api.MapPost("/admin/unidades", (Rede r, Unidade a) => r.Configurar(a));
api.MapPost("/admin/permissoes", (Rede r, Permissao a) => r.Configurar(a));
api.MapPost("/admin/config", (Rede r, Config a) => r.Configurar(a));
app.Run();
