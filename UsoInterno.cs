using System.Text.Json.Serialization;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
record Separacao(string Tipo, string[] Bolsas, int Projetado, int? Minimo);
record SugestaoUso(string Tipo, Bolsa[] Escolhidas, int Disponivel, int Projetado, int? Minimo)
{
    public bool Alerta => Projetado < Minimo;
}

partial class Rede
{
    // Uma reserva interna tem limiteLocal, sem pedido nem item ativo de remessa.
    // As bolsas fictícias de abertura não possuem uma doação vinculada.
    const string AptaParaUso = @"b.unidade=@U AND b.validade>@Agora AND b.localPedido IS NULL
 AND NOT EXISTS (SELECT 1 FROM itens i WHERE i.ativo=b.id)
 AND (b.doacao IS NULL OR EXISTS (SELECT 1 FROM doacoes d WHERE d.id=b.doacao AND d.estado='Liberada'))";

    public SugestaoUso SugerirUso(string tipo, int quantidade)
    {
        Operador();
        Exigir(quantidade > 0 && Lista<string>("SELECT tipo FROM tipos").Contains(tipo),
            "Informe o tipo exato e uma quantidade positiva.", 400);
        var livres = Lista<Bolsa>(@"SELECT b.id,b.validade FROM bolsas b
 WHERE b.tipo=@tipo AND b.estado='Livre' AND b.limiteLocal IS NULL AND " + AptaParaUso +
            " ORDER BY b.validade,b.id", new { tipo, U, Agora });
        Exigir(livres.Count >= quantidade, $"Quantidade insuficiente. Disponíveis para uso interno: {livres.Count}.");
        var minimo = Lista<int?>("SELECT minimo FROM parametros WHERE unidade=@U AND tipo=@tipo", new { U, tipo }).SingleOrDefault();
        return new(tipo, livres.Take(quantidade).ToArray(), livres.Count, livres.Count - quantidade, minimo);
    }

    public SugestaoUso Separar(Separacao a)
    {
        // A prévia não reserva nada. Recalcular sob o bloqueio de Processar antes de gravar o lote.
        Exigir(a.Bolsas is { Length: > 0 }, "Informe as bolsas da separação.", 400);
        var atual = SugerirUso(a.Tipo, a.Bolsas.Length);
        Exigir(atual.Escolhidas.Select(b => b.Id).SequenceEqual(a.Bolsas)
            && atual.Projetado == a.Projetado && atual.Minimo == a.Minimo,
            "A seleção, o saldo ou o mínimo mudou. Revise a separação.");
        var limite = Agora.AddHours(Um<int>("SELECT reserva FROM config WHERE id=1"));
        foreach (var bolsa in atual.Escolhidas)
        {
            var ate = bolsa.Validade < limite ? bolsa.Validade : limite;
            Exigir(Exec(@"UPDATE bolsas b SET estado='Reservada',limiteLocal=@ate
 WHERE b.id=@id AND b.tipo=@tipo AND b.estado='Livre' AND b.limiteLocal IS NULL AND " + AptaParaUso,
                new { bolsa.Id, a.Tipo, U, Agora, ate }) == 1, "Bolsa indisponível. Revise a separação.");
            Evento("bolsa:" + bolsa.Id, "Separada para uso", atual.Alerta
                ? $"Saldo projetado {atual.Projetado} abaixo do mínimo {atual.Minimo}" : "Reserva interna");
        }
        return atual;
    }

    public object Usar(string id)
    {
        Operador();
        var b = Um<dynamic>("SELECT id,unidade,estado FROM bolsas WHERE id=@id FOR UPDATE", new { id });
        Permitir(b.unidade == U);
        if (b.estado == "Usada") return new { id };
        Exigir(Exec(@"UPDATE bolsas b SET estado='Usada',usadoEm=@Agora,limiteLocal=NULL
 WHERE b.id=@id AND b.estado='Reservada' AND b.limiteLocal>@Agora AND " + AptaParaUso,
            new { id, U, Agora }) == 1, "É necessária uma separação interna válida nesta unidade.");
        Evento("bolsa:" + b.id, "Usada", "Uso interno confirmado pela equipe");
        return new { id };
    }
}
