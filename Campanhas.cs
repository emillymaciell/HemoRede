record Preparar(string Tipo);
record Envio(int[] Pessoas);
record Resposta(string Opcao);
record Regra(string Tipo, bool Ativa);
record Candidato(int Id, string Nome, string Codigo, double Pontos, string Motivo, bool Favorita, string? Bloqueio);
partial class Rede
{
    public object Campanhas()
    {
        Coleta();
        var lista = Rows("SELECT * FROM campanhas WHERE unidade=@U ORDER BY id DESC", new { U });
        foreach (var c in lista)
        {
            c.convites = Rows(@"SELECT i.id,i.pessoa,p.nome,p.codigo,i.resposta,i.ausente,i.respondido,s.id presenca,d.id doacao
 FROM convites i JOIN pessoas p ON p.id=i.pessoa LEFT JOIN presencas s ON s.convite=i.id LEFT JOIN doacoes d ON d.presenca=s.id WHERE i.campanha=@id", new { id = c.id });
        }
        return lista;
    }
    dynamic Campanha(int id)
    {
        Coleta();
        var c = Um<dynamic>("SELECT * FROM campanhas WHERE id=@id", new { id }); Permitir(c.unidade == U); return c;
    }
    void ValidarSaldo(string tipo, bool preventiva)
    {
        var p = Rows("SELECT * FROM parametros WHERE unidade=@U AND tipo=@tipo", new { U, tipo }).SingleOrDefault() ?? throw new Falha("Sem parâmetro.");
        int saldo = Saldo(U, tipo);
        Exigir(preventiva ? p.automatica == true && saldo > p.minimo && saldo <= p.limiar : saldo < p.minimo, "Saldo fora do gatilho ou regra desativada.");
    }
    public object PrepararCampanha(string tipo, bool preventiva = false)
    {
        Coleta(); ValidarSaldo(tipo, preventiva);
        var id = Novo("INSERT INTO campanhas(unidade,tipo,preventiva,estado) VALUES(@U,@tipo,@preventiva,'Rascunho')", new { U, tipo, preventiva });
        Evento($"campanha:{id}", "Rascunho", tipo);
        return new { id };
    }
    public object Estado(int id, string estado, string? motivo = null)
    {
        var c = Campanha(id);
        if (c.estado == estado) return new { id };
        Exigir(c.estado == "Ativa" && estado is "Encerrada" or "Cancelada" || c.estado == "Rascunho" && estado is "Ativa" or "Cancelada", "Transição de campanha não permitida.");
        if (estado == "Ativa") ValidarSaldo((string)c.tipo, (bool)c.preventiva);
        if (estado == "Cancelada") Texto(motivo);
        Exec("UPDATE campanhas SET estado=@estado,fim=IF(@estado='Ativa',@fim,@Agora) WHERE id=@id", new { estado, id, Agora, fim = Agora.AddDays(Um<int>("SELECT campanha FROM config")) });
        Evento($"campanha:{id}", estado, motivo);
        return new { id };
    }
    public List<Candidato> Candidatos(int id, bool incluirBloqueados = false)
    {
        var c = Campanha(id);
        var cfg = Um<dynamic>("SELECT * FROM config");
        var pessoas = Rows(@"SELECT p.* FROM pessoas p JOIN contas a ON a.pessoa=p.id AND a.ativa WHERE p.tipo=@tipo", new { tipo = c.tipo });
        List<Candidato> lista = [];
        foreach (var p in pessoas)
        {
            int pessoa = p.id;
            var hist = HistoricoPessoa(pessoa);
            var intervalo = Calendario((string?)p.sexo, hist);
            var convites = Rows(@"SELECT c.estado,i.campanha,i.resposta,i.respondido,i.ausente,s.id presenca FROM convites i JOIN campanhas c ON c.id=i.campanha LEFT JOIN presencas s ON s.convite=i.id WHERE i.pessoa=@pessoa", new { pessoa });
            var corte = Agora.AddDays(-(int)cfg.pausa);
            string? bloqueio = p.aceita != true ? "Convites pausados" : intervalo.Dias != 0 ? intervalo.Situacao :
            convites.Any(i => i.campanha == id) ? "Já convidado" :
            convites.Any(i => i.estado == "Ativa" && i.presenca == null && i.resposta != "Não posso agora") ? "Outro convite ativo" :
            convites.Any(i => i.resposta == "Não posso agora" && i.respondido > corte) ? "Pausa após recusa" : null;
            if (!incluirBloqueados && bloqueio != null) continue;
            var verificados = convites.Where(i => i.estado == "Encerrada" && i.resposta == "Pretendo ir" && (i.presenca != null || i.ausente == true)).ToList();
            var naUnidade = hist.Count(x => x.unidade == U);
            var presentes = verificados.Count(i => i.presenca != null);
            var afinidade = hist.Count == 0 ? .5 : (double)naUnidade / hist.Count;
            var taxa = verificados.Count == 0 ? .5 : (double)presentes / verificados.Count;
            var dias = intervalo.Ultima == null ? 0 : Hoje.DayNumber - intervalo.Ultima.Value.DayNumber;
            var tempo = intervalo.Ultima == null ? .5 : Math.Clamp(dias / 180d, 0, 1);
            var pontos = afinidade * (int)cfg.afinidade + taxa * (int)cfg.presenca + tempo * (int)cfg.tempo;
            var motivo = $"Doações locais ({cfg.afinidade}%): {naUnidade}/{hist.Count} · Presença ({cfg.presenca}%): " + (verificados.Count > 0 ? $"{presentes}/{verificados.Count}" : "sem histórico (0,5)") + $" · Intervalo ({cfg.tempo}%): {dias} dias, teto de 180";
            lista.Add(new(pessoa, p.nome, p.codigo, pontos, motivo, p.favorita == U, bloqueio));
        }
        return lista.OrderByDescending(x => x.Pontos).ThenByDescending(x => x.Favorita).ThenBy(x => x.Id).ToList();
    }
    public object Enviar(int id, Envio a)
    {
        var c = Campanha(id);
        Exigir(c.estado == "Ativa", "Campanha inativa.");
        ValidarSaldo((string)c.tipo, (bool)c.preventiva);
        Exigir(a.Pessoas != null, "Escolha os doadores.", 400);
        var todos = Candidatos(id, true);
        var enviados = new List<int>(); var recusados = new List<object>();
        foreach (int pessoa in a.Pessoas!.Distinct())
        {
            var item = todos.Find(x => x.Id == pessoa);
            if (item == null || item.Bloqueio != null) { recusados.Add(new { pessoa, codigo = item?.Codigo, motivo = item?.Bloqueio ?? "Fora da lista elegível" }); continue; }
            var convite = Novo("INSERT INTO convites(campanha,pessoa,criterio) VALUES(@id,@pessoa,@criterio)", new { id, pessoa, criterio = JsonSerializer.Serialize(item) });
            enviados.Add(convite); Evento($"convite:{convite}", "Enviado", $"Campanha {id}");
        }
        return new { enviados, recusados };
    }
    public object ConfigurarRegra(Regra a)
    {
        Coleta();
        Exigir(Exec("UPDATE parametros SET automatica=@Ativa WHERE unidade=@U AND tipo=@Tipo AND limiar IS NOT NULL", new { U, a.Ativa, a.Tipo }) == 1, "Sem limiar configurado.");
        Evento("preventiva:" + a.Tipo, a.Ativa ? "Habilitada" : "Desativada"); return new { ok = true };
    }
    public object Rodada(string tipo)
    {
        Coleta(); ValidarSaldo(tipo, true);
        int id = Um<int>("SELECT COALESCE(MAX(id),0) FROM campanhas WHERE unidade=@U AND tipo=@tipo AND preventiva AND estado='Ativa'", new { U, tipo });
        if (id == 0)
        {
            dynamic nova = PrepararCampanha(tipo, true); id = nova.id; Estado(id, "Ativa");
        }
        return Enviar(id, new(Candidatos(id).Select(x => x.Id).ToArray()));
    }
    public object Responder(int id, Resposta a)
    {
        Permitir(Eu.Papel == "doador");
        var i = Um<dynamic>(@"SELECT i.*,c.estado,s.id presenca FROM convites i JOIN campanhas c ON c.id=i.campanha LEFT JOIN presencas s ON s.convite=i.id WHERE i.id=@id", new { id });
        Permitir(i.pessoa == Eu.Pessoa);
        Exigir(i.estado == "Ativa" && i.presenca == null, "Convite encerrado ou presença registrada.");
        Exigir(a.Opcao is "Pretendo ir" or "Não posso agora", "Resposta inválida.", 400);
        if (i.resposta != a.Opcao)
        {
            Exec("UPDATE convites SET resposta=@Opcao,respondido=@Agora WHERE id=@id", new { id, a.Opcao, Agora });
            Evento($"convite:{id}", a.Opcao);
        }
        return new { id };
    }
    public object Ausencia(int id)
    {
        Coleta();
        var i = Um<dynamic>(@"SELECT i.*,c.unidade,c.estado,s.id presenca FROM convites i JOIN campanhas c ON c.id=i.campanha LEFT JOIN presencas s ON s.convite=i.id WHERE i.id=@id", new { id });
        Permitir(i.unidade == U); Exigir(i.estado == "Encerrada" && i.resposta == "Pretendo ir" && i.presenca == null, "Ausência não aplicável.");
        if (!i.ausente)
        {
            Exec("UPDATE convites SET ausente=1 WHERE id=@id", new { id }); Evento($"convite:{id}", "Ausência verificada");
        }
        return new { id };
    }
}
