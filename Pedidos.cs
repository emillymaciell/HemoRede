using System.Text.Json.Serialization;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
record Abrir(string Tipo, int Quantidade, string Motivo, DateTimeOffset Prazo, DateTimeOffset Uso, int? Fornecedor = null);
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
record Selecao(string[] Bolsas);
record Motivo(string Justificativa);
record Leitura(string Bolsa, string? Identificador, string? Pendencia);
record Conferir(Leitura[] Itens);
record Resolver(string Bolsa, [property: JsonRequired] bool Creditar, string Justificativa, string? Leitura = null);
class Pedido
{
    public int Id { get; set; }
    public int? Fornecedor { get; set; }
    public int Destino { get; set; }
    public string Referencia { get; set; } = "";
    public string Tipo { get; set; } = ""; public string Motivo { get; set; } = ""; public int Quantidade { get; set; }
    public DateTime Prazo { get; set; }
    public DateTime Uso { get; set; }
    public bool Fechado { get; set; }
    public int Recebido { get; set; }
    public int Comprometido { get; set; }
    public int Saldo => Quantidade - Recebido - Comprometido;
    public string Estado => Recebido == Quantidade ? "Atendida" : Fechado ? "Encerrada com saldo" : Recebido > 0 ? "Parcial" : "Aberta";
}
class Rota { public int Viagem { get; set; } public int Conferencia { get; set; } public int Margem { get; set; } }
class Bolsa { public string Id { get; set; } = ""; public DateTime Validade { get; set; } }
record Revisao(int Disponivel, int? Minimo, int Projetado, int NoDestino, DateTime? Chegada, DateTime Uso,
 Rota? Rota, string? Bloqueio, string[] Escolhidas, object[] Candidatas);
partial class Rede
{
    Pedido Pedido(int id) => Um<Pedido>("SELECT * FROM demanda WHERE id=@id", new { id });
    int Saldo(int u, string tipo) => Um<int>("SELECT COUNT(*) FROM bolsas WHERE unidade=@u AND tipo=@tipo AND estado='Livre' AND validade>@Agora", new { u, tipo, Agora });
    void SoltarLocais(int? legado = null)
    {
        foreach (var item in Rows(@"SELECT id,unidade FROM bolsas WHERE estado='Reservada' AND (
 (localPedido=@legado AND @legado IS NOT NULL) OR
 (@legado IS NULL AND localPedido IS NULL AND limiteLocal IS NOT NULL AND (limiteLocal<=@Agora OR validade<=@Agora)))", new { legado, Agora }))
        {
            string b = item.id;
            Exec("UPDATE bolsas SET estado='Livre',localPedido=NULL,limiteLocal=NULL WHERE id=@b", new { b });
            Evento("bolsa:" + b, "Separação cancelada", legado == null ? "Fim da reserva interna ou da validade" : $"Encerramento manual do pedido antigo #{legado}", (int)item.unidade);
        }
    }
    void Atualizar()
    {
        // Vencimentos são eventos automáticos e não devem ser atribuídos ao leitor do painel.
        var autor = Eu;
        Eu = new Conta();
        try { Expirar(); } finally { Eu = autor; }
    }
    void Expirar()
    {
        SoltarLocais();
        foreach (var row in Rows(@"SELECT r.id FROM remessas r JOIN pedidos p ON p.id=r.pedido WHERE r.estado='Reservada'
 AND (r.limite<=@Agora OR p.prazo<=@Agora OR p.fechado OR EXISTS(SELECT 1 FROM itens i JOIN bolsas b ON b.id=i.bolsa WHERE i.remessa=r.id AND b.validade<=@Agora))", new { Agora }))
            Cancelar((int)row.id, "Prazo encerrado", true);
        foreach (var row in Rows("SELECT id,destino FROM pedidos WHERE fornecedor IS NULL AND NOT fechado AND prazo<=@Agora", new { Agora }))
        {
            Exec("UPDATE pedidos SET fechado=1 WHERE id=@id", new { id = row.id });
            Evento("pedido:" + row.id, "Prazo encerrado", null, (int)row.destino);
        }
        foreach (var c in Rows("SELECT id,unidade FROM campanhas WHERE estado='Ativa' AND fim<=@Agora", new { Agora }))
        {
            Exec("UPDATE campanhas SET estado='Encerrada' WHERE id=@id", new { id = c.id });
            Evento("campanha:" + c.id, "Prazo encerrado", null, (int)c.unidade);
        }
    }
    public object Painel()
    {
        var acesso = new { U, hemocentro = OperadorDeColeta() };
        var pedidos = Lista<Pedido>(@"SELECT * FROM demanda
 WHERE fornecedor IS NULL AND (destino=@U OR (@hemocentro AND (
    NOT fechado OR id IN (SELECT pedido FROM remessas WHERE origem=@U))))
 ORDER BY id DESC", acesso);
        var remessas = Rows(@"SELECT r.id,r.pedido,r.origem,r.limite,r.estado,r.atraso,
    r.antesConferencia,r.depoisConferencia,r.conferidaEm,p.destino,p.referencia,p.tipo,
    CASE WHEN @hemocentro AND r.origem=@U THEN r.parametros END AS parametros
 FROM remessas r JOIN pedidos p ON p.id=r.pedido
 WHERE p.destino=@U OR (@hemocentro AND r.origem=@U)
 ORDER BY r.id DESC", acesso);
        foreach (var r in remessas) r.itens = Rows("SELECT i.*,b.validade FROM itens i JOIN bolsas b ON b.id=i.bolsa WHERE remessa=@id ORDER BY b.validade,b.id", new { id = r.id });
        var legados = Rows(@"SELECT id,referencia,fornecedor,destino,tipo,quantidade,fechado
 FROM pedidos WHERE fornecedor IS NOT NULL AND (destino=@U OR (@hemocentro AND fornecedor=@U))
 ORDER BY id DESC", acesso);
        return new { pedidos, remessas, legados, estoque = Estoque(), agora = Agora };
    }
    string GerarNumeroPedido()
    {
        // Processar já bloqueia a linha de configuração nesta transação.
        long numero = Um<long>("SELECT sequencia_pedidos FROM config WHERE id=1");
        string referencia;
        do
        {
            numero = checked(numero + 1);
            referencia = "PH-" + numero.ToString("D6", System.Globalization.CultureInfo.InvariantCulture);
        }
        while (Um<int>("SELECT COUNT(*) FROM pedidos WHERE referencia=@referencia", new { referencia }) != 0);
        Exec("UPDATE config SET sequencia_pedidos=@numero WHERE id=1", new { numero });
        return referencia;
    }

    public object AbrirPedido(Abrir a)
    {
        Operador();
        Permitir(Um<bool>("SELECT ativa AND recebe AND NOT coleta FROM unidades WHERE id=@U", new { U }));
        Exigir(a.Quantidade > 0 && a.Prazo.UtcDateTime > Agora && a.Uso >= a.Prazo, "Quantidade ou prazos inválidos.", 400);
        Exigir(a.Fornecedor == null, "Pedidos à rede não aceitam fornecedor definido. Para uso interno, acesse Estoque.", 400);
        var id = Novo(@"INSERT INTO pedidos(referencia,destino,tipo,quantidade,motivo,prazo,uso)
 VALUES(@ref,@U,@Tipo,@Quantidade,@motivo,@prazo,@uso)", new { @ref = GerarNumeroPedido(), U, a.Tipo, a.Quantidade, motivo = Texto(a.Motivo), prazo = a.Prazo.UtcDateTime, uso = a.Uso.UtcDateTime });
        Evento($"pedido:{id}", "Aberta", a.Motivo); return Pedido(id);
    }
    public object Fechar(int id, Motivo a)
    {
        var p = Pedido(id); Operador(p.Destino);
        if (!p.Fechado)
        {
            var motivo = Texto(a.Justificativa);
            if (p.Fornecedor != null) SoltarLocais(id);
            foreach (var r in Lista<int>("SELECT id FROM remessas WHERE pedido=@id AND estado='Reservada'", new { id })) Cancelar(r, motivo, true);
            Exec("UPDATE pedidos SET fechado=1 WHERE id=@id", new { id }); Evento($"pedido:{id}", "Encerrada", motivo);
        }
        return Pedido(id);
    }
    void Concluir(int id)
    {
        if (Pedido(id).Estado == "Atendida")
        {
            Exec("UPDATE pedidos SET fechado=1 WHERE id=@id", new { id }); Evento($"pedido:{id}", "Atendida");
        }
    }
    Revisao Analisar(Pedido p, int? despacho = null)
    {
        Coleta();
        var tipo = p.Tipo;
        var d = p.Destino;
        Permitir(U != d && p.Fornecedor == null);
        var habilitado = Um<bool>("SELECT ativa AND recebe FROM unidades WHERE id=@d", new { d });
        var saldo = Saldo(U, tipo);
        var minimo = Lista<int?>("SELECT minimo FROM parametros WHERE unidade=@U AND tipo=@tipo", new { U, tipo }).SingleOrDefault();
        var rota = Lista<Rota>("SELECT * FROM rotas WHERE origem=@U AND destino=@d", new { U, d }).SingleOrDefault();
        var chegada = rota == null ? (DateTime?)null : Agora.AddMinutes(rota.Viagem + rota.Conferencia);
        // Tanto o uso declarado quanto a margem operacional devem anteceder o vencimento.
        var uso = p.Uso;
        if (rota != null && chegada.HasValue)
        {
            var seguro = chegada.Value.AddMinutes(rota.Margem);
            if (seguro > uso) uso = seguro;
        }
        var bolsas = Lista<Bolsa>(@"SELECT id,validade FROM bolsas WHERE unidade=@U AND tipo=@tipo AND validade>@Agora AND
 ((@despacho IS NULL AND estado='Livre') OR (@despacho IS NOT NULL AND estado='Reservada' AND id IN
 (SELECT bolsa FROM itens WHERE remessa=@despacho))) ORDER BY validade,id", new { U, tipo, Agora, despacho });
        var limite = despacho != null ? bolsas.Count : Math.Min(p.Saldo, Math.Max(0, saldo - minimo.GetValueOrDefault()));
        string? motivo = p.Fechado || p.Prazo <= Agora ? "Pedido encerrado" : !habilitado ? "Destino desabilitado" :
        minimo == null ? "Sem parâmetro de mínimo" : rota == null ? "Sem tempos de rota" :
        chegada > p.Prazo ? "Conferência após o prazo" : saldo < minimo ? "Origem abaixo do mínimo" :
        despacho == null && p.Saldo <= 0 ? "Pedido já comprometido" : limite == 0 ? "Sem excedente ou estoque disponível" : null;
        List<string> ids = [];
        var candidatas = bolsas.Select(b =>
        {
            var motivoBolsa = motivo ?? (b.Validade <= uso ? "Não há tempo para receber e usar" : ids.Count >= limite ? "Limite do pedido ou do excedente" : null);
            if (motivoBolsa == null) ids.Add(b.Id);
            return (object)new { b.Id, b.Validade, sugerida = motivoBolsa == null, motivo = motivoBolsa ?? (ids.Count == 1 ? "Menor validade elegível" : $"Ordem de validade · {ids.Count}ª elegível") };
        }).ToArray();
        return new(saldo, minimo, saldo - (despacho == null ? ids.Count : 0), Saldo(d, tipo), chegada, uso, rota, motivo ?? (ids.Count == 0 ? "Nenhuma validade permite o uso" : null), ids.ToArray(), candidatas);
    }
    public Revisao Revisar(int id) => Analisar(Pedido(id));
    public object Reservar(int id, Selecao a)
    {
        var p = Pedido(id);
        var rev = Analisar(p);
        Exigir(rev.Bloqueio == null, rev.Bloqueio ?? "");
        Exigir(a.Bolsas is { Length: > 0 } && rev.Escolhidas.Take(a.Bolsas.Length).SequenceEqual(a.Bolsas), "Seleção FEFO mudou ou excede o saldo. Revise novamente.");
        var horas = Um<int>("SELECT reserva FROM config");
        var rota = rev.Rota!;
        var minutos = rota.Viagem + rota.Conferencia;
        var validade = Um<DateTime>("SELECT validade FROM bolsas WHERE id=@b", new { b = a.Bolsas[0] });
        var limite = new[] { Agora.AddHours(horas), p.Prazo.AddMinutes(-minutos), validade.AddMinutes(-minutos - rota.Margem) }.Min();
        Exigir(limite > Agora, "Sem tempo para despacho.");
        var remessa = Novo("INSERT INTO remessas(pedido,origem,limite,parametros,estado) VALUES(@id,@U,@limite,@dados,'Reservada')",
        new { id, U, limite, dados = JsonSerializer.Serialize(new { rev.Minimo, rev.Disponivel, rev.NoDestino, rev.Rota, rev.Uso, p.Prazo, horas }) });
        foreach (var b in a.Bolsas)
        {
            Exec("INSERT INTO itens(remessa,bolsa,estado) VALUES(@remessa,@b,'Reservada');UPDATE bolsas SET estado='Reservada' WHERE id=@b", new { remessa, b });
            Evento("bolsa:" + b, "Reservada", $"Remessa {remessa}");
        }
        Evento($"remessa:{remessa}", "Reservada", p.Referencia);
        return new { id = remessa, limite };
    }
    dynamic Remessa(int id) => Um<dynamic>("SELECT r.*,p.destino,p.prazo FROM remessas r JOIN pedidos p ON p.id=r.pedido WHERE r.id=@id", new { id });
    List<string> Itens(int id) => Lista<string>("SELECT bolsa FROM itens WHERE remessa=@id ORDER BY bolsa", new { id });
    public object Cancelar(int id, string motivo, bool sistema = false)
    {
        var r = Remessa(id);
        if (!sistema) Operador((int)r.origem);
        if (r.estado == "Cancelada") return new { id };
        Exigir(r.estado == "Reservada", "Somente antes do despacho.");
        Texto(motivo);
        foreach (var b in Itens(id))
        {
            Exec("UPDATE bolsas SET estado='Livre' WHERE id=@b", new { b }); Evento("bolsa:" + b, "Reserva cancelada", motivo, (int)r.origem);
        }
        Exec("UPDATE itens SET estado='Cancelada',motivo=@motivo WHERE remessa=@id; UPDATE remessas SET estado='Cancelada' WHERE id=@id", new { id, motivo });
        Evento($"remessa:{id}", "Cancelada", motivo, (int)r.origem);
        return new { id };
    }
    public object Despachar(int id)
    {
        var r = Remessa(id); Operador((int)r.origem);
        if (r.estado == "Em trânsito") return new { id };
        Exigir(r.estado == "Reservada" && r.limite > Agora, "Reserva inativa.");
        var rev = Analisar(Pedido((int)r.pedido), id);
        Exigir(rev.Bloqueio == null && rev.Escolhidas.Length == Itens(id).Count, rev.Bloqueio ?? "Validade ou disponibilidade mudou.");
        foreach (var b in rev.Escolhidas)
        {
            Exec("UPDATE bolsas SET estado='Em trânsito' WHERE id=@b", new { b }); Evento("bolsa:" + b, "Em trânsito", $"Remessa {id}");
        }
        Exec("UPDATE itens SET estado='Em trânsito' WHERE remessa=@id; UPDATE remessas SET estado='Em trânsito' WHERE id=@id", new { id });
        Evento($"remessa:{id}", "Em trânsito"); return new { id };
    }
    public object Receber(int id, Conferir a)
    {
        var r = Remessa(id); Operador((int)r.destino);
        var bolsas = Itens(id);
        Exigir(a.Itens != null && a.Itens.All(x => x != null && bolsas.Contains(x.Bolsa)) && a.Itens.Select(x => x.Bolsa).Distinct().Count() == a.Itens.Length, "Informe cada bolsa prevista uma única vez.", 400);
        var assinatura = Hash(JsonSerializer.Serialize(a.Itens!.OrderBy(x => x.Bolsa)));
        if (r.estado != "Em trânsito")
        {
            Exigir(Um<int>("SELECT COUNT(*) FROM eventos WHERE objeto=@obj AND acao='Conferência' AND motivo=@assinatura", new { obj = $"remessa:{id}", assinatura }) == 1, "Remessa fora de trânsito ou já conferida.");
            return new { id };
        }
        var pedido = Pedido((int)r.pedido);
        var antes = Saldo(U, pedido.Tipo);
        foreach (var b in bolsas)
        {
            var l = a.Itens!.SingleOrDefault(x => x.Bolsa == b);
            var motivo = string.IsNullOrWhiteSpace(l?.Identificador) ? "Ausente" : l.Identificador != b ? "Identificador divergente" :
            Venceu(b) ? "Vencida" : string.IsNullOrWhiteSpace(l.Pendencia) ? null : Texto(l.Pendencia);
            if (l?.Identificador != null) Exec("UPDATE itens SET leitura=@Identificador WHERE remessa=@id AND bolsa=@b", new { id, b, l.Identificador });
            RegistrarItem(id, b, motivo == null ? "Crédito" : "Divergência", motivo);
        }
        var depois = Saldo(U, pedido.Tipo);
        Exec(@"UPDATE remessas SET atraso=@atraso, antesConferencia=@antes,
               depoisConferencia=@depois, conferidaEm=@Agora WHERE id=@id",
            new { id, atraso = Agora > pedido.Prazo, antes, depois, Agora });
        Evento($"remessa:{id}", "Conferência", assinatura);
        Finalizar(id, (int)r.pedido); return new { id };
    }
    bool Venceu(string b) => Um<DateTime>("SELECT validade FROM bolsas WHERE id=@b", new { b }) <= Agora;
    void RegistrarItem(int id, string b, string estado, string? motivo, string? leituraResolucao = null)
    {
        Exec(@"UPDATE itens SET estado=@estado,motivo=@motivo,leituraResolucao=@leituraResolucao WHERE remessa=@id AND bolsa=@b;
 UPDATE bolsas SET estado=IF(@estado='Crédito','Livre',@estado),unidade=@U WHERE id=@b", new { id, b, estado, motivo, leituraResolucao, U });
        var detalhe = $"Remessa {id}";
        if (leituraResolucao != null) detalhe += $" · Etiqueta lida {leituraResolucao}";
        if (motivo != null) detalhe += $" · {motivo}";
        Evento("bolsa:" + b, estado, detalhe);
    }
    void Finalizar(int id, int pedido)
    {
        var itens = Lista<string>("SELECT estado FROM itens WHERE remessa=@id", new { id });
        var estado = itens.Contains("Divergência") ? "Divergência" : itens.Contains("Baixa") ? "Encerrada com divergência" : "Recebida";
        Exec("UPDATE remessas SET estado=@estado WHERE id=@id", new { id, estado });
        Evento($"remessa:{id}", estado); Concluir(pedido);
    }
    public object ResolverItem(int id, Resolver a)
    {
        var r = Remessa(id); Operador((int)r.destino);
        var item = Um<dynamic>(@"SELECT i.bolsa,i.estado,i.motivo,i.leituraResolucao,
 b.unidade,b.estado AS situacao,b.validade,b.doacao IS NULL OR d.estado='Liberada' AS liberada
 FROM itens i JOIN bolsas b ON b.id=i.bolsa LEFT JOIN doacoes d ON d.id=b.doacao
 WHERE i.remessa=@id AND i.bolsa=@Bolsa FOR UPDATE", new { id, a.Bolsa });
        string esperada = item.bolsa;
        Exigir(a.Bolsa == esperada, "Item diferente do previsto na remessa.", 400);
        var motivo = Texto(a.Justificativa);
        var novo = a.Creditar ? "Crédito" : "Baixa";
        var leitura = a.Creditar ? a.Leitura : null;
        if (a.Creditar)
        {
            Exigir(!string.IsNullOrWhiteSpace(leitura), "Digite o código lido na etiqueta física.", 400);
            Exigir(leitura == esperada, "O código lido não corresponde à bolsa esperada.");
        }
        // Uma repetição idêntica não movimenta a bolsa nem registra outro evento.
        if (item.estado == novo && item.motivo == motivo && item.leituraResolucao == leitura)
            return new { id };

        Exigir(r.estado == "Divergência" && item.estado == "Divergência", "Não há pendência.");
        Exigir(item.unidade == U && item.situacao == "Divergência", "Bolsa fora da conferência do destino.");
        if (a.Creditar)
        {
            Exigir(item.validade > Agora, "Bolsa vencida.");
            Exigir(Convert.ToBoolean(item.liberada), "Bolsa sem liberação.");
        }
        RegistrarItem(id, esperada, novo, motivo, leitura);
        Finalizar(id, (int)r.pedido);
        return new { id };
    }
    public object Estoque()
    {
        Operador();
        var cfg = Um<dynamic>("SELECT * FROM config");
        int janela = cfg.janela;
        var fim = Agora.AddHours(-3).Date.AddHours(3);
        var inicio = fim.AddDays(-janela);
        var completo = Um<DateTime>("SELECT inicio FROM unidades WHERE id=@U", new { U }) <= inicio;
        return Rows(@"SELECT t.tipo,p.minimo,p.limiar,p.automatica,
 COUNT(IF(b.estado IN ('Livre','Reservada'),1,NULL)) fisico,
 COUNT(IF(b.estado='Livre' AND validade>@Agora,1,NULL)) disponivel,
 COUNT(IF(b.estado='Reservada',1,NULL)) reservado,
 COUNT(IF(b.estado='Em trânsito',1,NULL)) transito,
 COUNT(IF(b.estado='Divergência',1,NULL)) divergencia,
 COUNT(IF(b.estado='Livre' AND validade>@Agora AND validade<=@alerta,1,NULL)) vencendo,
 COUNT(IF(b.estado='Livre' AND validade<=@Agora,1,NULL)) vencidas,
 COUNT(IF(b.estado='Usada' AND usadoEm>=@inicio AND usadoEm<@fim,1,NULL)) consumo
 FROM tipos t LEFT JOIN parametros p ON p.unidade=@U AND p.tipo=t.tipo
 LEFT JOIN bolsas b ON b.unidade=@U AND b.tipo=t.tipo GROUP BY t.tipo,p.minimo,p.limiar,p.automatica
 ORDER BY FIELD(t.tipo,'O-','O+','A-','A+','B-','B+','AB-','AB+')", new { U, Agora, alerta = Agora.AddHours((int)cfg.alerta), inicio, fim })
        .Select(x =>
        {
            double? media = completo && x.consumo > 0 ? (double)x.consumo / janela : null;
            double? dias = media != null && x.minimo != null ? Math.Max(0, (double)x.disponivel - (int)x.minimo) / media : null;
            return new { x.tipo, x.minimo, x.limiar, x.automatica, x.fisico, x.disponivel, x.reservado, x.transito, x.divergencia, x.vencendo, x.vencidas, x.consumo, janela, inicio, fim, media, dias, horas = cfg.alerta };
        }).ToArray();
    }
}
