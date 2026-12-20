"""API real com esquemas MySQL exclusivos e descartáveis."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from http.client import HTTPConnection
import uuid, json, os, subprocess, time, secrets, socket
from demo_logins import email_demo
from urllib.parse import urlencode
import pymysql

user = os.getenv("MYSQL_USER", "root")
port = int(os.getenv("MYSQL_PORT", 3306))
pwd = os.getenv("MYSQL_PASSWORD", "")
db = pymysql.connect(
    host="127.0.0.1", port=port, user=user, password=pwd, autocommit=True
)
sql = db.cursor().execute
password = secrets.token_hex(12)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0))
    http = s.getsockname()[1]


def later(hours):
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


class Client:
    def __init__(self, login=None):
        self.cookie = ""
        if login:
            self("login", dict(email=email_demo(login), senha=password))

    def __call__(self, path, data=None, status=200, key=None):
        conn = HTTPConnection("127.0.0.1", http, timeout=15)
        headers = {"Content-Type": "application/json", "Cookie": self.cookie}
        if key:
            headers["Idempotency-Key"] = key
        conn.request(
            "GET" if data is None else "POST",
            "/api/" + path,
            json.dumps(data) if data is not None else None,
            headers,
        )
        res = conn.getresponse()
        if res.getheader("Set-Cookie"):
            self.cookie = res.getheader("Set-Cookie").split(";")[0]
        body = res.read().decode()
        conn.close()
        if status is None:
            return res.status
        assert res.status == status, (path, res.status, body[:400])
        if not body and status >= 400:
            return None  # Erros de desserialização da API podem vir sem JSON.
        return json.loads(body)

    def sugestao(self, tipo="A+", quantidade=1, status=200):
        return self("estoque/sugestao?" + urlencode(dict(tipo=tipo, quantidade=quantidade)), status=status)

    def stock(self, t="A+"):
        row = next(r for r in self("painel")["estoque"] if r["tipo"] == t)
        return row["fisico"], row["disponivel"]

    def order(self, ref, t="A+", n=3, status=200):
        return self(
            "pedidos",
            dict(
                # Número do pedido atribuído pelo servidor.
                tipo=t,
                quantidade=n,
                motivo="Simulação",
                prazo=later(24),
                uso=later(44),
            ),
            status,
        ).get("id")


def selecao(revisao):
    return dict(tipo=revisao["tipo"], bolsas=[b["id"] for b in revisao["escolhidas"]],
                minimo=revisao["minimo"], projetado=revisao["projetado"])


def saldo_fisico(cliente, tipo):
    row = next(r for r in cliente("painel")["estoque"] if r["tipo"] == tipo)
    return row["fisico"], row["disponivel"], row["reservado"]


def separacao_de_fluxos():
    d, o = Client("destino"), Client("brotas")
    dados = dict(tipo="A+", quantidade=1, motivo="Teste", prazo=later(24), uso=later(44))
    for extra in (dict(fornecedor=1), dict(fornecedor=2), dict(fornecedor=3), dict(destino=3)):
        d("pedidos", dict(dados, **extra), 400)
    o("pedidos", dados, 403)
    assert not d("painel")["pedidos"] and not d("painel")["legados"]
    assert d.stock() == (4, 4) and o.stock() == (42, 42)
    print("Fornecedor imposto, autofornecimento e destino forjado rejeitados OK")


def usar_recebida(o, d, s):
    antes = d("painel")
    api = "bolsas/HR-1042/"
    d("bolsas/HR-1063/usar", {}, 409)
    d(api + "usar", {}, 409)
    d.sugestao("A+", 7, 409)
    todas = selecao(d.sugestao("A+", 6))["bolsas"]
    assert todas == ["HR-1042", "HR-1057", "D-2-1", "D-2-2", "D-2-3", "D-2-4"]
    rev = d.sugestao()
    assert not rev["alerta"] and rev["projetado"] == rev["minimo"] == 5
    a = selecao(rev)
    assert a["bolsas"] == ["HR-1042"]
    assert saldo_fisico(d, "A+") == (6, 6, 0)
    for falsa in ("HR-1057", "HR-1063", "D-3-1"):
        d("estoque/separar", dict(a, bolsas=[falsa]), 409)
    d("estoque/separar", dict(a, pedido=antes["pedidos"][0]["id"]), 400)
    d("estoque/separar", dict(a, fornecedor=1), 400)
    d("estoque/separar", dict(a, minimo=1), 409)
    key = str(uuid.uuid4())
    assert d("estoque/separar", a, key=key) == d("estoque/separar", a, key=key)
    d("estoque/separar", a, 409)
    assert saldo_fisico(d, "A+") == (6, 5, 1)
    assert selecao(d.sugestao())["bolsas"] == ["HR-1057"]
    assert d.sugestao()["alerta"]
    s(api + "usar", dict(unidade=2), 403)
    o(api + "usar", {}, 403)
    d(api + "descartar", dict(justificativa="Em reserva"), 409)
    assert saldo_fisico(d, "A+") == (6, 5, 1)
    with ThreadPoolExecutor(2) as pool:
        assert list(pool.map(lambda c: c(api + "usar", {}, None), [d, Client("destino")])) == [200, 200]
    assert saldo_fisico(d, "A+") == (5, 5, 0)
    hist = d(api + "historico")
    assert [e["acao"] for e in hist] == [
        "Estoque inicial", "Reservada", "Em trânsito", "Crédito", "Separada para uso", "Usada"
    ]
    assert [e["unidade"] for e in hist] == [1, 1, 1, 2, 2, 2]
    operador = d("eu")["id"]
    assert all(e["quando"] and e["autor"] == operador for e in hist[-3:])
    assert sql("""SELECT b.id FROM bolsas b JOIN eventos e ON e.objeto=CONCAT('bolsa:',b.id)
        WHERE b.id='HR-1042' AND b.usadoEm=e.quando AND e.acao='Usada'
        AND b.unidade=e.unidade AND e.autor=%s""", (operador,)) == 1
    d(api + "usar", {}, key=str(uuid.uuid4()))
    assert d(api + "historico") == hist and d.stock() == (5, 5)
    depois = d("painel")
    assert depois["pedidos"] == antes["pedidos"] and depois["remessas"] == antes["remessas"]
    assert depois["pedidos"][0]["recebido"] == 2
    print("PC-021 no Subúrbio, histórico HR-1042, ausente bloqueada, custódia e baixa única 6/6 → 6/5 → 5/5 OK")


def isolamento_hospitais():
    suburbio = Client("destino")
    roberto = Client("sul")
    brotas = Client("brotas")
    assert suburbio.cookie and roberto.cookie and suburbio.cookie != roberto.cookie
    for cliente, unidade, nome in (
        (suburbio, 2, "Hospital do Subúrbio"),
        (roberto, 3, "Hospital Geral Roberto Santos"),
        (brotas, 1, "Hemocentro Coordenador (Brotas)"),
    ):
        eu = cliente("eu")
        assert eu["unidade"] == unidade and eu["nome"].split(" · ")[0] == nome

    def estoques():
        for hospital, unidade, quantidade in ((suburbio, 2, 4), (roberto, 3, 5)):
            bolsas = hospital("bolsas", status=200)
            assert {b["id"] for b in bolsas} == {
                f"D-{unidade}-{i}" for i in range(1, quantidade + 1)
            }
            assert all(not b.get("rotas") for b in bolsas)
            assert hospital.stock() == (quantidade, quantidade)

    def abrir(hospital, motivo):
        return hospital("pedidos", dict(
            tipo="A+", quantidade=1, motivo=motivo, prazo=later(24), uso=later(44)
        ))

    def painel_proprio(hospital, proprio, alheio):
        painel = hospital("painel")
        assert [p["id"] for p in painel["pedidos"]] == [proprio["id"]]
        assert painel["pedidos"][0]["motivo"] == proprio["motivo"]
        conteudo = json.dumps(painel, ensure_ascii=False)
        assert alheio["referencia"] not in conteudo and alheio["motivo"] not in conteudo
        hospital(f"pedidos/{alheio['id']}/revisao", status=403)
        hospital(f"pedidos/{alheio['id']}/encerrar", dict(justificativa="Teste"), 403)

    estoques()
    primeiro = abrir(suburbio, "Demanda fictícia do Subúrbio")
    assert not roberto("painel")["pedidos"]
    estoques()
    segundo = abrir(roberto, "Demanda fictícia do Roberto Santos")
    painel_proprio(suburbio, primeiro, segundo)
    painel_proprio(roberto, segundo, primeiro)
    estoques()
    assert roberto("painel?unidade=2")["pedidos"] == roberto("painel")["pedidos"]
    assert suburbio("bolsas?unidade=3") == suburbio("bolsas")
    recebidos = brotas("painel")["pedidos"]
    assert {p["id"] for p in recebidos} == {primeiro["id"], segundo["id"]}
    for pedido in (primeiro, segundo):
        assert brotas(f"pedidos/{pedido['id']}/revisao")["escolhidas"] == ["HR-1042"]
    bolsa = next(b for b in brotas("bolsas") if b["id"] == "HR-1042")
    assert all(p["referencia"] in bolsa["rotas"] for p in recebidos)
    for hospital, pedido in ((suburbio, primeiro), (roberto, segundo)):
        hospital(f"pedidos/{pedido['id']}/encerrar", dict(justificativa="Fim do teste"))
        estoques()
    painel_proprio(suburbio, primeiro, segundo)
    painel_proprio(roberto, segundo, primeiro)
    print("Isolamento entre Subúrbio e Roberto Santos, estoque e revisão em Brotas OK")


def divergencia(inicial=None, creditar=True):
    o, d, s = Client("brotas"), Client("destino"), Client("sul")
    assert d.stock() == (4, 4)
    pedido = d.order("PC-014")
    ids = o(f"pedidos/{pedido}/revisao")["escolhidas"]
    assert ids == ["HR-1042", "HR-1057", "HR-1063"]
    remessa = o(f"pedidos/{pedido}/reservar", dict(bolsas=ids))["id"]
    base = f"remessas/{remessa}/"
    url = base + "resolver"
    o(base + "despachar", {})
    b = ids[2]
    itens = [dict(bolsa=x, identificador=x) for x in ids[:2]]
    itens.append(dict(bolsa=b, identificador=inicial))
    d(base + "conferir", dict(itens=itens))
    historico = f"bolsas/{b}/historico"
    antes = d(historico)
    motivo = "Identificador divergente" if inicial else "Ausente"
    assert antes[-1]["acao"] == "Divergência" and motivo in antes[-1]["motivo"]

    def pendente():
        assert d.stock() == (6, 6) and d(historico) == antes
        painel = d("painel")
        p, r = painel["pedidos"][0], painel["remessas"][0]
        assert (p["recebido"], p["comprometido"]) == (2, 1)
        i = r["itens"][2]
        assert r["estado"] == i["estado"] == "Divergência"
        assert i["motivo"] == motivo and i["leitura"] == inicial and i["leituraResolucao"] is None

    pendente()
    baixa = dict(bolsa=b, creditar=False, justificativa="Ausência confirmada")
    dados = dict(bolsa=b, creditar=True, justificativa="Etiqueta conferida no destino")
    correto = dict(dados, leitura=b)
    for cliente, corpo, status in (
        (d, dict(bolsa=b, justificativa="Sem decisão"), 400),
        (d, dados, 400), (d, dict(dados, leitura="   "), 400),
        (d, dict(dados, leitura="HR-1057"), 409),
        (d, dict(dados, leitura="hr-1063"), 409),
        (d, dict(correto, bolsa="hr-1063", leitura="hr-1063"), 400),
        (d, dict(correto, justificativa=" "), 400),
        (s, correto, 403), (o, correto, 403), (s, baixa, 403),
        (d, dict(baixa, justificativa=""), 400),
        (d, dict(correto, bolsa=ids[0], leitura=ids[0]), 409),
    ):
        cliente(url, corpo, status)
        pendente()

    if inicial:
        # A etiqueta correta também não libera uma bolsa sem condição de recebimento.
        sql("INSERT INTO presencas(unidade,pessoa,quando) VALUES(1,1,UTC_TIMESTAMP())")
        sql("INSERT INTO doacoes(presenca,quando) VALUES(LAST_INSERT_ID(),UTC_TIMESTAMP())")
        doacao = db.insert_id()
        sql("UPDATE bolsas SET doacao=%s WHERE id=%s", (doacao, b))
        assert d(url, correto, 409)["erro"] == "Bolsa sem liberação."
        pendente()
        sql("UPDATE bolsas SET doacao=NULL WHERE id=%s", (b,))

    if creditar:
        # Duas sessões do destino confirmam a mesma etiqueta ao mesmo tempo.
        with ThreadPoolExecutor(2) as pool:
            respostas = list(pool.map(lambda c: c(url, correto), [d, Client("destino")]))
        assert respostas == [{"id": remessa}] * 2
        chave = str(uuid.uuid4())
        for _ in range(2):
            d(url, correto, key=chave)
        d(url, baixa, 409)
        d(url, dict(correto, justificativa="Outra resolução"), 409)
        assert d.stock() == (7, 7)
    else:
        for _ in range(2):
            d(url, baixa)
        d(url, correto, 409)
        assert d.stock() == (6, 6)

    painel = d("painel")
    r, p = painel["remessas"][0], painel["pedidos"][0]
    assert (r["antesConferencia"], r["depoisConferencia"]) == (4, 6)
    assert r["estado"] == ("Recebida" if creditar else "Encerrada com divergência")
    assert p["comprometido"] == 0 and p["recebido"] == (3 if creditar else 2)
    assert p["estado"] == ("Atendida" if creditar else "Parcial")
    item = r["itens"][2]
    assert item["leitura"] == inicial and item["leituraResolucao"] == (b if creditar else None)
    assert item["estado"] == ("Crédito" if creditar else "Baixa")
    justificativa = (correto if creditar else baixa)["justificativa"]
    assert item["motivo"] == justificativa
    hist = d(historico)
    assert hist[:-1] == antes
    evento = hist[-1]
    assert evento["acao"] == item["estado"] and justificativa in evento["motivo"]
    assert ("Etiqueta lida " + b in evento["motivo"]) == creditar
    assert evento["unidade"] == 2 and evento["autor"] == d("eu")["id"]
    assert datetime.fromisoformat(evento["quando"]) >= datetime.fromisoformat(antes[-1]["quando"])
    print("M01 |", motivo, "|", "4 → 6 → 7, crédito único" if creditar else "4 → 6 → 6, baixa sem leitura",
          "| falhas sem alteração e histórico OK")


def pc014():
    o, d, s = Client("brotas"), Client("destino"), Client("sul")
    assert o.stock() == (42, 42) and d.stock() == (4, 4)
    p = d.order("PC-014")
    assert next(x for x in d("painel")["pedidos"] if x["id"] == p)["referencia"].startswith("PH-")
    d.order("duplicado", status=409)
    rev = o(f"pedidos/{p}/revisao")
    ids = ["HR-1042", "HR-1057", "HR-1063"]
    assert rev["escolhidas"] == ids and rev["projetado"] == 39 and rev["minimo"] == 25
    assert (
        rev["candidatas"][0]["id"] == "HR-1031" and not rev["candidatas"][0]["sugerida"]
    )
    assert [
        b["id"] for b in rev["candidatas"] if b["motivo"] == "Menor validade elegível"
    ] == [ids[0]]
    assert o.stock() == (42, 42)
    assert o(f"pedidos/{p}/local", dict(bolsas=ids), None) == 404
    url = f"pedidos/{p}/reservar"
    o(url, dict(bolsas=["HR-1031"]), 409)
    key = str(uuid.uuid4())
    r = o(url, dict(bolsas=ids), key=key)
    assert r == o(url, dict(bolsas=ids), key=key)
    base = "remessas/" + str(r["id"]) + "/"
    assert o.stock() == (42, 39) and d.stock() == (4, 4)
    assert not s("painel")["remessas"]
    assert d("painel")["remessas"][0]["parametros"] is None
    assert o("painel")["remessas"][0]["parametros"]
    o("bolsas/HR-1042/usar", {}, 409)
    assert not set(ids).intersection(selecao(o.sugestao("A+", 39))["bolsas"])
    s(base + "despachar", {}, 403)
    o(base + "despachar", {})
    assert o.stock() == (39, 39) and d.stock() == (4, 4)
    o("bolsas/HR-1042/usar", {}, 409)
    d("bolsas/HR-1042/usar", {}, 403)
    assert not set(ids).intersection(selecao(o.sugestao("A+", 39))["bolsas"])
    check = dict(itens=[dict(bolsa=b, identificador=b) for b in ids[:2]])
    s(base + "conferir", check, 403)
    for _ in range(2):
        d(base + "conferir", check)
        assert d.stock() == (6, 6)
    assert not s("painel")["remessas"]
    s("bolsas/HR-1042/historico", status=403)
    assert d("bolsas/HR-1042/historico")[-1]["acao"] == "Crédito"
    panel = d("painel")
    assert (
        panel["pedidos"][0]["comprometido"] == 1 and panel["pedidos"][0]["saldo"] == 0
    )
    recibo = panel["remessas"][0]
    assert recibo["antesConferencia"] == 4 and recibo["depoisConferencia"] == 6
    assert recibo["conferidaEm"]
    assert panel["remessas"][0]["itens"][2]["motivo"] == "Ausente"
    print("PC-014 OK | 42 → 39, 4 → 6, HR-1063 pendente, repetição sem crédito")
    usar_recebida(o, d, s)
    d(base + "conferir", check)
    assert d.stock() == (5, 5)
    d(
        base + "resolver",
        dict(bolsa=ids[2], creditar=False, justificativa="Ausência confirmada"),
    )
    assert d("painel")["pedidos"][0]["saldo"] == 1
    p2 = s.order("PC-015", n=1)
    b = o(f"pedidos/{p}/revisao")["escolhidas"][0]

    def reserve(i):
        return o(f"pedidos/{i}/reservar", dict(bolsas=[b]), None)

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(reserve, [p, p2])) == [200, 409]
    r = o("painel")["remessas"][0]
    o(f"remessas/{r['id']}/cancelar", dict(justificativa="Revisão"))
    d(f"pedidos/{p}/encerrar", dict(justificativa="Encerrado"))
    assert reserve(p) == 409
    p3 = d.order("PC-016", "O-")
    o(f"pedidos/{p3}/reservar", dict(bolsas=["B-O--00"]), 409)
    assert s.stock() == (5, 5)
    r = o(f"pedidos/{p2}/reservar", dict(bolsas=[b]))["id"]
    assert o.stock() == (39, 38)
    o(f"remessas/{r}/despachar", {})
    assert o.stock() == (38, 38)
    for _ in range(2):
        s(f"remessas/{r}/conferir", dict(itens=[dict(bolsa=b, identificador=b)]))
        assert s.stock() == (6, 6)
    print("Concorrência, bloqueios, cancelamento e cenário 5 → 6 OK")


def outros():
    publico = Client()
    assert all(x["endereco"] and x["horario"] for x in publico("diretorio")["locais"])
    o, n, d, r, adm = [
        Client(x) for x in ["brotas", "norte", "destino", "rafael", "admin"]
    ]
    r("painel", status=403)
    o("perfil", status=403)
    adm("painel", status=403)
    assert len(adm("admin")["rotas"]) == 4
    cadastro = dict(
        nome="Joana Reis",
        cpf="00000000005",
        sexo="F",
        tipo="O-",
        nascimento="1997-05-20",
        email="ana@demo.test",
        senha=password,
    )
    publico("cadastro", cadastro, 422)
    cadastro.update(nome="Ana Lima", cpf="00000000002", nascimento="1995-04-10")
    publico("cadastro", dict(cadastro, sexo=None), 400)
    publico("cadastro", dict(cadastro, sexo="M"), 422)
    publico("cadastro", cadastro)
    ana = Client("ana")
    assert not ana("perfil")["aceita"]
    assert ana("perfil")["intervalo"]["limite"] == 3
    publico(
        "cadastro",
        dict(
            cadastro,
            nome="Lia Cruz",
            cpf="00000000003",
            nascimento="1993-04-10",
            email="lia@demo.test",
        ),
        422,
    )
    r("perfil", dict(aceita=True, favorita=1, cep="40725000"))
    assert r("perfil")["sugestoes"][0]["id"] == 4
    print("Diretório, permissões, cadastro e perfil OK")
    assert o.stock("O-") == (8, 8)
    o("campanhas", dict(tipo="A+"), 409)
    c = o("campanhas", dict(tipo="O-"))["id"]
    url = f"campanhas/{c}/"
    o(url + "ativar", {})
    candidatos = o(url + "candidatos")
    assert [x["id"] for x in candidatos] == [1] and "sem histórico" in candidatos[0][
        "motivo"
    ]
    envio = o(url + "enviar", dict(pessoas=[1, 1, 2, 3, 4]))
    assert len(envio["enviados"]) == 1 and len(envio["recusados"]) == 3
    convite = envio["enviados"][0]
    resp = f"convites/{convite}/resposta"
    ana(resp, dict(opcao="Pretendo ir"), 403)
    r(resp, dict(opcao="Não posso agora"))
    t = r("perfil")["convites"][0]["respondido"]
    r(resp, dict(opcao="Não posso agora"))
    assert r("perfil")["convites"][0]["respondido"] == t
    outro = n("campanhas", dict(tipo="O-"))["id"]
    assert not n(f"campanhas/{outro}/candidatos")
    sql("UPDATE convites SET respondido=UTC_TIMESTAMP()-INTERVAL 7 DAY")
    assert len(n(f"campanhas/{outro}/candidatos")) == 1
    r(resp, dict(opcao="Pretendo ir"))
    assert not n(f"campanhas/{outro}/candidatos")
    assert not o("campanhas")[0]["convites"][0]["presenca"]
    s = o("presencas", dict(pessoa=1, convite=convite))["id"]
    r(resp, dict(opcao="Não posso agora"), 409)
    assert o.stock("O-") == (8, 8)
    o(f"presencas/{s}/doar", dict(quando=later(2)), 409)
    doacao = o(f"presencas/{s}/doar", {})["id"]
    assert o.stock("O-") == (8, 8)
    assert r("perfil")["intervalo"]["contagem"] == 2
    n(f"doacoes/{doacao}/liberar", dict(validade=later(45)), 403)
    o(f"doacoes/{doacao}/liberar", dict(validade=later(-1)), 409)
    s = o("presencas", dict(pessoa=2))["id"]
    f = o(f"presencas/{s}/doar", {})["id"]
    o(f"doacoes/{f}/descartar", dict(justificativa="Embalagem"))
    assert o.stock("O-") == (8, 8)
    validade = later(70)
    for _ in range(2):
        o(f"doacoes/{doacao}/liberar", dict(validade=validade))
        assert o.stock("O-") == (9, 9)
    assert o(f"bolsas/HR-D{doacao}/historico")[-1]["acao"] == "Liberada"
    assert o("bolsas") and o("atendimentos")
    print("Convites, pausa, presença, doação, descarte em 8 e liberação 8 → 9 OK")
    o("preventiva/executar", dict(tipo="B+"), 409)
    o("preventiva", dict(tipo="B+", ativa=True))
    assert len(o("preventiva/executar", dict(tipo="B+"))["enviados"]) == 1
    assert not o("preventiva/executar", dict(tipo="B+"))["enviados"]
    cob = next(x for x in o("painel")["estoque"] if x["tipo"] == "B+")
    assert cob["media"] == 2 and cob["dias"] == 6
    print("Regra preventiva e cobertura B+ em seis dias OK")


def pc021_brotas():
    o, d = Client("brotas"), Client("destino")
    p = d.order("Rede B+", "B+", 2)
    antes = d("painel")
    assert antes["pedidos"][0]["id"] == p
    rev = o.sugestao("B+", 2)
    a = selecao(rev)
    assert a["bolsas"] == ["HR-1112", "HR-1118"] and not rev["alerta"]
    o("estoque/separar", dict(a, bolsas=["HR-1118", "HR-1112"]), 409)
    o("estoque/separar", dict(a, bolsas=["HR-1112", "HR-1112"]), 409)
    o("estoque/separar", dict(a, bolsas=["HR-1112", "B-O--00"]), 409)
    assert o.stock("B+") == (32, 32)
    o("estoque/separar", a)
    assert saldo_fisico(o, "B+") == (32, 30, 2)
    assert not set(a["bolsas"]).intersection(o(f"pedidos/{p}/revisao")["escolhidas"])
    o("bolsas/HR-1112/usar", {})
    assert saldo_fisico(o, "B+") == (31, 30, 1)
    # Simula a passagem para o dia seguinte na janela de dias completos.
    sql("UPDATE bolsas SET usadoEm=UTC_TIMESTAMP()-INTERVAL 1 DAY WHERE id='HR-1112'")
    o("bolsas/HR-1112/usar", {})
    cob = next(x for x in o("painel")["estoque"] if x["tipo"] == "B+")
    assert cob["consumo"] == 29 and cob["media"] == 29 / 14
    assert abs(cob["dias"] - 10 / (29 / 14)) < 1e-8
    assert len([e for e in o("bolsas/HR-1112/historico") if e["acao"] == "Usada"]) == 1
    sql("UPDATE bolsas SET limiteLocal=UTC_TIMESTAMP() WHERE id='HR-1118'")
    o("bolsas/HR-1118/usar", {}, 409)
    assert saldo_fisico(o, "B+") == (31, 31, 0)
    assert o("bolsas/HR-1118/historico")[-1]["acao"] == "Separação cancelada"
    rev = o.sugestao("O-")
    assert rev["alerta"] and rev["projetado"] == 8 and rev["minimo"] == 20
    a = selecao(rev)
    o("estoque/separar", a)
    o("bolsas/" + a["bolsas"][0] + "/usar", {})
    assert o.stock("O-") == (8, 8)
    pedido_o = next(x for x in antes["pedidos"] if x["tipo"] == "O-" and not x["fechado"])
    assert o(f"pedidos/{pedido_o['id']}/revisao")["bloqueio"] == "Origem abaixo do mínimo"
    assert not sql("SELECT id FROM pedidos WHERE fornecedor IS NOT NULL")
    assert not sql("SELECT id FROM bolsas WHERE localPedido IS NOT NULL")
    depois = d("painel")
    assert depois["pedidos"] == antes["pedidos"] and depois["remessas"] == antes["remessas"]
    assert o(f"pedidos/{p}/revisao")["disponivel"] == 31
    print("Brotas, FEFO, expiração, mínimo apenas informativo, consumo único na cobertura e pedidos inalterados OK")


def integral_e_limites_locais():
    o, d, s = Client("brotas"), Client("destino"), Client("sul")
    p = d.order("Integral")
    ids = o(f"pedidos/{p}/revisao")["escolhidas"]
    assert len(ids) == 3
    r = o(f"pedidos/{p}/reservar", dict(bolsas=ids))["id"]
    o(f"remessas/{r}/despachar", {})
    assert d.stock() == (5, 5)
    for _ in range(2):
        d(f"remessas/{r}/conferir", dict(itens=[dict(bolsa=b, identificador=b) for b in ids]))
        assert d.stock() == (8, 8)
        row = d("painel")["pedidos"][0]
        assert row["recebido"] == 3 and row["estado"] == "Atendida"
    for perfil in ("admin", "rafael"):
        cliente = Client(perfil)
        cliente.sugestao(status=403)
        cliente("estoque/separar", selecao(d.sugestao()), 403)
        cliente("bolsas/HR-1057/usar", {}, 403)
    s.sugestao("A+", 0, 400)
    s.sugestao("a+", 1, 400)
    s.sugestao("O-", 1, 409)
    velha = selecao(s.sugestao())
    b = velha["bolsas"][0]
    sql("UPDATE bolsas SET validade=UTC_TIMESTAMP() WHERE id=%s", (b,))
    s("estoque/separar", velha, 409)
    nova = selecao(s.sugestao())
    assert b not in nova["bolsas"]
    s("estoque/separar", nova)
    b = nova["bolsas"][0]
    sql("UPDATE bolsas SET validade=UTC_TIMESTAMP() WHERE id=%s", (b,))
    s(f"bolsas/{b}/usar", {}, 409)
    assert not any(e["acao"] == "Usada" for e in s(f"bolsas/{b}/historico"))
    print("PC-014 integral repetido, perfil, seleção obsoleta e vencimento após separar OK")


def legados():
    o, d, s = Client("brotas"), Client("destino"), Client("sul")
    sql("""INSERT INTO pedidos(referencia,fornecedor,destino,tipo,quantidade,motivo,prazo,uso)
        VALUES('ANTIGO-01',1,2,'AB-',2,'Registro antigo',UTC_TIMESTAMP()-INTERVAL 1 DAY,UTC_TIMESTAMP())""")
    p = db.insert_id()
    sql("""UPDATE bolsas SET localPedido=%s,estado='Reservada',limiteLocal=UTC_TIMESTAMP()-INTERVAL 1 DAY
           WHERE id='B-AB--00'""", (p,))
    for cliente in (o, d):
        painel = cliente("painel")
        assert not any(x["id"] == p for x in painel["pedidos"])
        assert painel["legados"][0]["id"] == p and not painel["legados"][0]["fechado"]
    assert not s("painel")["legados"]
    o(f"pedidos/{p}/revisao", status=403)
    o(f"pedidos/{p}/reservar", dict(bolsas=["B-AB--01"]), 403)
    o("bolsas/B-AB--00/usar", {}, 409)
    assert o.stock("AB-") == (9, 8)
    o(f"pedidos/{p}/encerrar", dict(justificativa="Teste"), 403)
    encerrado = d(f"pedidos/{p}/encerrar", dict(justificativa="Revisão fictícia"))
    assert encerrado["fechado"] and encerrado["recebido"] == 0
    assert o.stock("AB-") == (9, 9)
    print("Pedido antigo vencido identificado, sem conclusão automática e encerrado manualmente sem crédito OK")


def limites():
    o, d, adm = Client("brotas"), Client("destino"), Client("admin")
    order = d.order("PC-017", "A+", 1)
    url = f"pedidos/{order}/"

    def candidate():
        return o(url + "revisao")["escolhidas"][0]

    b = candidate()

    def reserve():
        return o(url + "reservar", dict(bolsas=[b]))["id"]

    r = reserve()
    adm("admin/parametros", dict(unidade=1, tipo="A+", minimo=38))
    o(f"remessas/{r}/despachar", {}, 409)
    adm("admin/parametros", dict(unidade=1, tipo="A+", minimo=25))
    adm(
        "admin/rotas",
        dict(origem=1, destino=2, viagem=1440, conferencia=60, margem=180),
    )
    o(f"remessas/{r}/despachar", {}, 409)
    sql("UPDATE remessas SET limite=UTC_TIMESTAMP() WHERE id=%s", (r,))
    assert o.stock() == (38, 38)
    assert o(url + "revisao")["bloqueio"] == "Conferência após o prazo"
    adm("admin/rotas", dict(origem=1, destino=2, viagem=90, conferencia=30, margem=180))
    r = reserve()
    o(f"remessas/{r}/despachar", {})
    sql("UPDATE bolsas SET validade=UTC_TIMESTAMP() WHERE id=%s", (b,))
    sql("UPDATE pedidos SET prazo=UTC_TIMESTAMP() WHERE id=%s", (order,))
    d(f"remessas/{r}/conferir", dict(itens=[dict(bolsa=b, identificador=b)]))
    row = d("painel")["remessas"][0]
    assert row["atraso"] and row["estado"] == "Divergência" and d.stock() == (5, 5)
    erro = d(
        f"remessas/{r}/resolver",
        dict(bolsa=b, creditar=True, leitura=b, justificativa="Recebida"),
        409,
    )
    assert erro["erro"] == "Bolsa vencida." and d.stock() == (5, 5)
    assert d("painel")["remessas"][0]["itens"][0]["estado"] == "Divergência"
    d(f"remessas/{r}/resolver", dict(bolsa=b, creditar=False, justificativa="Vencida"))
    assert d("painel")["pedidos"][0]["estado"] == "Encerrada com saldo"
    sql("UPDATE bolsas SET validade=UTC_TIMESTAMP() WHERE id='HR-1031'")
    assert o.stock() == (37, 36)
    o("bolsas/HR-1031/descartar", dict(justificativa="Vencimento"))
    assert o.stock() == (36, 36)
    assert not any(x["vencidas"] for x in o("painel")["estoque"])
    print("Revalidação de mínimo e rota, expiração, atraso e descarte físico OK")


def calendario():
    from datetime import date

    pessoa = Client("rafael")
    hoje = (datetime.now(timezone.utc) - timedelta(hours=3)).date()

    def intervalo(datas):
        # Usar uma pessoa de teste sem outras doações que afetem o calendário.
        sql("UPDATE presencas SET pessoa=5 WHERE pessoa=1")
        for data in datas:
            sql(
                "INSERT INTO presencas(unidade,pessoa,quando) VALUES(1,1,%s)",
                (data + " 13:00:00",),
            )
            sql(
                "INSERT INTO doacoes(presenca,quando) VALUES(LAST_INSERT_ID(),%s)",
                (data + " 14:00:00",),
            )
        return pessoa("perfil")["intervalo"]

    assert intervalo(["2025-01-31"])["estimada"] == "2025-03-31"
    try:
        aniversario = hoje.replace(year=hoje.year - 1)
    except ValueError:
        aniversario = hoje.replace(year=hoje.year - 1, day=28)
    outras = [(hoje - timedelta(days=i)).isoformat() for i in [285, 195, 105]]
    t = intervalo([aniversario.isoformat()] + outras)
    assert t["contagem"] == 3 and t["dias"] == 0
    t = intervalo([(aniversario + timedelta(days=1)).isoformat()] + outras)
    assert t["contagem"] == 4 and t["dias"] >= 1
    assert intervalo([])["situacao"] == "Sem doações registradas"
    print("Meses de calendário e janela móvel de 12 meses OK")


def run():
    if os.getenv("TEST_BROWSER"):
        from browser import exercise

        return exercise(http, password, "PC-014")
    separacao_de_fluxos()
    isolamento_hospitais()
    pc014()
    outros()
    pc021_brotas()
    limites()
    integral_e_limites_locais()
    legados()
    calendario()


def em_banco_novo(teste):
    name = "hr_test_" + uuid.uuid4().hex
    sql("CREATE DATABASE " + name)
    db.select_db(name)
    env = dict(
        os.environ,
        ConnectionStrings__MySql=f'Server=127.0.0.1;Port={port};User ID={user};Password="{pwd.replace(chr(34),chr(34)*2)}";Database={name}',
        DemoPassword=password,
        ASPNETCORE_URLS=f"http://127.0.0.1:{http}",
        Logging__LogLevel__Default="Warning",
    )
    comando = ["dotnet", "bin/Debug/net10.0/HemoRede.dll"]
    if webroot := os.getenv("HEMOREDE_WEBROOT"):
        comando += ["--webroot", os.path.abspath(webroot)]
    proc = subprocess.Popen(comando, env=env)
    try:
        for _ in range(150):
            if proc.poll() is not None:
                raise RuntimeError("API não iniciou")
            try:
                Client()("painel", status=401)
                break
            except ConnectionRefusedError:
                time.sleep(0.1)
        teste()
    finally:
        proc.terminate()
        proc.wait()
        sql("DROP DATABASE " + name)


if __name__ == "__main__":
    try:
        subprocess.run(["dotnet", "build", "--nologo"], check=True)
        em_banco_novo(run)
        if not os.getenv("TEST_BROWSER"):
            em_banco_novo(divergencia)
            em_banco_novo(lambda: divergencia(inicial="HR-9999"))
            em_banco_novo(lambda: divergencia(creditar=False))
    finally:
        db.close()
