record Atendimento(int Pessoa = 0, int? Convite = null, DateTimeOffset? Quando = null, string? Codigo = null);
record Registro(DateTimeOffset? Quando = null);
record Liberacao(DateTimeOffset Validade);
partial class Rede
{
    bool OperadorDeColeta()
    {
        Operador();
        return Um<bool>("SELECT ativa AND coleta FROM unidades WHERE id=@U", new { U });
    }
    void Coleta() => Permitir(OperadorDeColeta());
    public object Unidades() => new { tipos = Lista<string>("SELECT tipo FROM tipos"), unidades = Rows("SELECT id,nome,coleta,ativa,recebe,horario FROM unidades") };
    const string ConsultaAtendimentos = @"SELECT a.id,p.tipo,p.codigo,p.sexo,a.quando,a.convite,d.id doacao,d.estado,d.quando doado,b.id bolsa
 FROM presencas a JOIN pessoas p ON p.id=a.pessoa LEFT JOIN doacoes d ON d.presenca=a.id
 LEFT JOIN bolsas b ON b.doacao=d.id WHERE a.unidade=@U";
    const string OrdemAtendimentos = " ORDER BY a.quando DESC,a.id DESC";

    public object Atendimentos()
    {
        Coleta();
        return Rows(ConsultaAtendimentos + OrdemAtendimentos, new { U });
    }

    public object HistoricoAtendimentos(string? periodo, DateOnly? de, DateOnly? ate, string? codigo, int? pagina)
    {
        Coleta();
        const int tamanho = 25;
        var numero = pagina ?? 1;
        Exigir(numero is >= 1 and <= 1000000, "Página inválida.", 400);
        var modo = periodo ?? "todas";
        Exigir(modo is "todas" or "hoje" or "7" or "30" or "datas", "Escolha um período válido.", 400);
        DateOnly? primeiroDia = modo switch { "hoje" => Hoje, "7" => Hoje.AddDays(-6), "30" => Hoje.AddDays(-29), "datas" => de, _ => null };
        DateOnly? ultimoDia = modo == "todas" ? null : modo == "datas" ? ate : Hoje;
        if (modo == "datas")
            Exigir(primeiroDia.HasValue && ultimoDia.HasValue && primeiroDia.Value.Year >= 1000 && primeiroDia <= ultimoDia && ultimoDia <= Hoje,
                "Informe duas datas válidas em ordem, até hoje.", 400);

        // Datas de Salvador: meia-noite local equivale a 03:00 UTC. O último dia é inclusivo na tela.
        DateTime? inicio = primeiroDia?.ToDateTime(new TimeOnly(3, 0), DateTimeKind.Utc);
        DateTime? fim = ultimoDia?.AddDays(1).ToDateTime(new TimeOnly(3, 0), DateTimeKind.Utc);
        var normalizado = codigo?.Trim().ToUpperInvariant();
        var temCodigo = !string.IsNullOrEmpty(normalizado);
        if (temCodigo)
            Exigir(System.Text.RegularExpressions.Regex.IsMatch(normalizado!, @"^(AB|A|B|O)[PN][0-9]{4}$"), "Informe o código completo do doador, como AP4837.", 400);
        var sql = ConsultaAtendimentos
            + (inicio.HasValue ? " AND a.quando>=@inicio AND a.quando<@fim" : "")
            + (temCodigo ? " AND p.codigo=@normalizado" : "")
            + OrdemAtendimentos + " LIMIT @limite OFFSET @offset";
        var encontrados = Rows(sql, new { U, inicio, fim, normalizado, limite = tamanho + 1, offset = (numero - 1) * tamanho });
        return new { itens = encontrados.Take(tamanho), pagina = numero, tamanho, mais = encontrados.Count > tamanho };
    }
    dynamic IdentificarCodigo(string? codigo)
    {
        var normalizado = (codigo ?? "").Trim().ToUpperInvariant();
        Exigir(System.Text.RegularExpressions.Regex.IsMatch(normalizado, @"^(AB|A|B|O)[PN][0-9]{4}$"), "Informe um código de doador válido, como AP4837.", 400);
        var pessoa = Rows("SELECT id,nome,codigo FROM pessoas WHERE codigo=@normalizado", new { normalizado }).SingleOrDefault();
        Exigir(pessoa != null, "Código de doador não encontrado.", 404);
        return pessoa!;
    }

    public object ConsultarDoador(string codigo)
    {
        Coleta();
        var pessoa = IdentificarCodigo(codigo);
        return new { pessoa.nome, pessoa.codigo };
    }

    public object Presenca(Atendimento a)
    {
        Coleta();
        Exigir(a.Codigo == null || (a.Convite == null && a.Pessoa == 0), "Informe somente o código do doador neste atendimento.", 400);
        int pessoa = a.Codigo == null ? a.Pessoa : (int)IdentificarCodigo(a.Codigo).id;
        Exigir(pessoa > 0, "Informe o doador.", 400);
        var quando = a.Quando?.UtcDateTime ?? Agora;
        Exigir(quando <= Agora, "Data futura.");
        if (a.Convite != null)
        {
            var c = Um<dynamic>(@"SELECT c.unidade,c.estado,i.pessoa,s.id FROM convites i JOIN campanhas c ON c.id=i.campanha LEFT JOIN presencas s ON s.convite=i.id WHERE i.id=@Convite", new { a.Convite });
            Permitir(c.unidade == U && c.pessoa == a.Pessoa);
            if (c.id != null) return new { id = (int)c.id };
            Exigir(c.estado == "Ativa" && a.Quando == null, "Registre a presença na hora do atendimento durante a campanha.");
        }
        var id = Novo("INSERT INTO presencas(unidade,pessoa,convite,quando) VALUES(@U,@Pessoa,@Convite,@quando)", new { U, pessoa, a.Convite, quando });
        Evento($"presenca:{id}", "Compareceu"); return new { id };
    }
    public object Doar(int id, Registro a)
    {
        Coleta();
        var s = Um<dynamic>("SELECT s.*,d.id doacao FROM presencas s LEFT JOIN doacoes d ON d.presenca=s.id WHERE s.id=@id", new { id });
        Permitir(s.unidade == U);
        if (s.doacao != null)
        {
            if (a.Quando != null) Exigir(Math.Abs((Um<DateTime>("SELECT quando FROM doacoes WHERE presenca=@id", new { id }) - a.Quando.Value.UtcDateTime).TotalMilliseconds) < 1, "Horário diferente do registro.");
            return new { id = (int)s.doacao };
        }
        var quando = a.Quando?.UtcDateTime ?? Agora;
        Exigir(quando >= s.quando && quando <= Agora, "Data fora da sequência do atendimento.");
        int d = Novo("INSERT INTO doacoes(presenca,quando) VALUES(@id,@quando)", new { id, quando });
        Evento($"doacao:{d}", "Aguardando liberação", $"Presença {id}"); return new { id = d };
    }
    public object Destinar(int id, Liberacao? a, string? descarte = null)
    {
        Coleta();
        var d = Um<dynamic>(@"SELECT d.*,s.unidade,p.tipo FROM doacoes d JOIN presencas s ON s.id=d.presenca JOIN pessoas p ON p.id=s.pessoa WHERE d.id=@id", new { id });
        Permitir(d.unidade == U);
        var bolsa = "HR-D" + id;
        var estado = a != null ? "Liberada" : "Descartada";
        if (d.estado == estado)
        {
            if (a == null) Exigir(Um<int>("SELECT COUNT(*) FROM eventos WHERE objeto=concat('doacao:',@id) AND acao='Descartada' AND motivo=@descarte", new { id, descarte }) == 1, "Descarte já registrado com outro motivo.");
            if (a != null) Exigir(Math.Abs((Um<DateTime>("SELECT validade FROM bolsas WHERE doacao=@id", new { id }) - a.Validade.UtcDateTime).TotalMilliseconds) < 1, "Validade diferente da registrada.");
            return new { id, estado };
        }
        Exigir(d.estado == "Aguardando liberação" && d.quando <= Agora, "Doação já processada ou futura.");
        if (a != null)
        {
            Exigir(a.Validade.UtcDateTime > Agora, "Validade já encerrada.");
            Exec("INSERT INTO bolsas(id,unidade,tipo,validade,estado,doacao) VALUES(@bolsa,@U,@tipo,@v,'Livre',@id)", new { bolsa, U, tipo = (string)d.tipo, v = a.Validade.UtcDateTime, id });
            Evento("bolsa:" + bolsa, "Liberada", $"Doação {id}");
        }
        else Texto(descarte);
        Exec("UPDATE doacoes SET estado=@estado WHERE id=@id", new { estado, id });
        Evento($"doacao:{id}", estado, descarte); return new { id, estado };
    }
    public object Bolsas()
    {
        var hemocentro = OperadorDeColeta();
        var lista = Rows(@"SELECT id,tipo,validade,estado,localPedido,limiteLocal,validade<=@Agora vencida FROM bolsas WHERE unidade=@U ORDER BY validade,id", new { U, Agora });
        if (!hemocentro) return lista;

        var pedidos = Lista<Pedido>("SELECT * FROM demanda WHERE NOT fechado AND destino<>@U AND fornecedor IS NULL", new { U });
        var revisoes = pedidos.Select(p => (p, rev: Analisar(p))).ToList();
        foreach (var b in lista.Where(b => b.estado == "Livre" && b.validade > Agora))
        {
            var op = revisoes.Where(x => x.p.Tipo == b.tipo).Select(x => x.p.Referencia + ": " + (x.rev.Bloqueio ?? (x.rev.Escolhidas.Contains((string)b.id) ? "Sugerida" : b.validade <= x.rev.Uso ? "Vence antes do uso" : "Fora da quantidade FEFO")));
            b.rotas = string.Join(" · ", op.DefaultIfEmpty("Sem pedido aberto do tipo"));
        }
        return lista;
    }
    public object Historico(string id)
    {
        Operador();
        Permitir(Um<int>("SELECT COUNT(*) FROM bolsas WHERE id=@id AND unidade=@U", new { id, U }) == 1);
        return Rows(@"SELECT quando,acao,motivo,unidade,autor FROM eventos WHERE objeto=concat('bolsa:',@id)
 OR (objeto=(SELECT concat('doacao:',doacao) FROM bolsas WHERE id=@id) AND acao='Aguardando liberação')
 ORDER BY quando,id", new { id });
    }
    public object Descartar(string id, string motivo)
    {
        Operador();
        var b = Um<dynamic>("SELECT unidade,estado FROM bolsas WHERE id=@id", new { id });
        Permitir(b.unidade == U);
        if (b.estado == "Descartada")
        {
            Exigir(Um<int>("SELECT COUNT(*) FROM eventos WHERE objeto=concat('bolsa:',@id) AND acao='Descartada' AND motivo=@motivo", new { id, motivo }) == 1, "Descarte já registrado com outro motivo.");
            return new { id };
        }
        Exigir(b.estado == "Livre", "Resolva a reserva ou a divergência antes.");
        Texto(motivo);
        Exec("UPDATE bolsas SET estado='Descartada' WHERE id=@id", new { id });
        Evento("bolsa:" + id, "Descartada", motivo);
        return new { id };
    }
}
