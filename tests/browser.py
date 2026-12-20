"""Roteiros de Onde doar, PC-014, PC-021 e doação em contextos isolados do Chromium."""

from playwright.sync_api import sync_playwright
import os
import json
from demo_logins import email_demo
from urllib.parse import parse_qs, urlsplit


def cadastro_angular(browser, base):
    page = browser.new_page(viewport={"width": 390, "height": 900})
    page.set_default_timeout(7000)
    try:
        page.goto(base + "#cadastro")
        page.locator("app-acesso form").wait_for()
        dados = {"nome": "Ana Lima", "cpf": "00000000002",
                 "nascimento": "1995-04-10", "email": "ana-angular@demo.test",
                 "senha": "Teste-angular-2026!"}
        for campo, valor in dados.items():
            page.locator(f"[name={campo}]").fill(valor)
        page.locator("[name=tipo]").select_option("O-")
        page.locator("[name=sexo]").select_option("M")
        page.get_by_role("button", name="Conferir e criar conta").click()
        page.get_by_role("heading", name="Cadastro ainda não confirmado").wait_for()
        page.get_by_role("button", name="Revisar dados").click()
        page.locator("[name=sexo]").select_option("F")
        page.get_by_role("button", name="Conferir e criar conta").click()
        page.get_by_role("heading", name="Cadastro confirmado", exact=True).wait_for()
        page.get_by_role("button", name="Acessar meu perfil").click()
        page.get_by_role("heading", name="Olá, Ana.", exact=True).wait_for()
        page.locator("app-perfil [name=favoritaLocal]").select_option(index=1)
        page.get_by_role("button", name="Salvar preferência").click()
        page.get_by_text("Preferência salva.", exact=True).wait_for()
        favorita = page.locator("[name=favoritaLocal]").input_value()
        assert favorita != "0"
        page.reload()
        page.get_by_role("heading", name="Olá, Ana.", exact=True).wait_for()
        assert page.locator("[name=favoritaLocal]").input_value() == favorita
        print("Angular: cadastro rejeita divergência, confirma doação anterior e salva unidade favorita OK")
    finally:
        page.close()


def exercise(port, password, ref):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        base = f"http://127.0.0.1:{port}/"
        errors = []

        def click(page, text):
            page.get_by_text(text, exact=True).first.click()

        def check(page, text):
            page.get_by_text(text, exact=False).first.wait_for()
            assert page.evaluate(
                "document.documentElement.scrollWidth<=window.innerWidth"
            )
            assert not errors, errors

        def compare(page, stage):
            previous = page.viewport_size
            for width in (390, 1040, 1440):
                page.set_viewport_size({"width": width, "height": 900})
                page.evaluate("document.fonts.ready")
                assert page.evaluate(
                    "document.documentElement.scrollWidth <= innerWidth"
                ), (stage, width)
                if os.getenv("CAPTURES"):
                    page.screenshot(
                        path=f"{os.environ['CAPTURES']}/{stage}-{width}.png",
                        full_page=True,
                    )
            page.set_viewport_size(previous)

        def login(name, width):
            page = browser.new_page(
                locale="pt-BR",
                timezone_id="America/Bahia",
                viewport={"width": width, "height": 900},
            )
            page.set_default_timeout(5000)
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.goto(base)
            check(page, "ao hospital")
            click(page, "Entrar")
            hospital = name in ("destino", "sul")
            click(page, "Área do hospital" if hospital else "Painel do hemocentro")
            page.fill("[name=email]", email_demo(name))
            page.fill("[name=senha]", password)
            page.locator("main").get_by_role("button", name="Entrar", exact=True).click()
            check(page, "Pedidos hospitalares" if hospital else "Estoque de concentrado")
            return page

        # Nenhuma credencial real é usada. O navegador carrega MapLibre localmente;
        # a resposta do serviço de mapas é substituída por um estilo mínimo de teste.
        visitante = browser.new_page(viewport={"width": 1440, "height": 900})
        visitante.set_default_timeout(8000)
        visitante.on("pageerror", lambda exc: errors.append(str(exc)))
        dados = visitante.request.get(base + "api/diretorio").json()
        estilos = []
        def servir_estilo(route):
            estilos.append(route.request.url)
            route.fulfill(status=200, headers={"Access-Control-Allow-Origin": "*"},
                          content_type="application/json", body=json.dumps({
                              "version": 8, "sources": {},
                              "layers": [{"id": "base", "type": "background",
                                          "paint": {"background-color": "#e9eef5"}}]
                          }))
        visitante.route("https://api.maptiler.com/**", servir_estilo)
        visitante.goto(base + "#onde")
        check(visitante, "Usar minha localização")
        locais = dados["locais"]
        assert len(locais) == 6
        cartoes = visitante.locator(".diretorio article.painel")
        assert cartoes.count() == len(locais)
        assert visitante.locator(".diretorio img").evaluate_all(
            "(imagens) => imagens.every(img => img.naturalWidth > 0)"
        )
        pulsa = cartoes.filter(has=visitante.get_by_role("heading", name="Pulsa Bahia", exact=True))
        foto = pulsa.get_by_role("img", name="Fachada da Pulsa Bahia")
        foto.wait_for(state="visible")
        assert foto.get_attribute("src") == "/pulsa-bahia.webp"
        assert pulsa.get_by_text("Imagem ilustrativa", exact=True).count() == 0
        tem_chave = bool(dados["chaveMapTiler"])
        if tem_chave:
            visitante.locator(".maplibregl-marker").wait_for()
            visitante.locator(".mapa-status").wait_for(state="hidden")
            assert visitante.locator(".mapa-logo").is_visible()
            assert visitante.get_by_role("link", name="© OpenStreetMap contributors").is_visible()
        for largura in (1440, 1040, 390):
            visitante.set_viewport_size({"width": largura, "height": 900})
            for i, unidade in enumerate(locais):
                cartao = cartoes.nth(i)
                cartao.locator("button").click()
                assert cartao.get_attribute("aria-current") == "true"
                detalhe = visitante.locator("#detalhe")
                assert detalhe.locator("h2").text_content() == unidade["nome"]
                assert unidade["endereco"] in detalhe.inner_text()
                check(visitante, "Localização da unidade")
                assert unidade["horario"] in detalhe.inner_text()
                caixa = detalhe.locator(".mapa")
                assert caixa.locator(".mapa-canvas").get_attribute("aria-label") == "Mapa de " + unidade["nome"]
                assert float(caixa.get_attribute("data-lng")) == float(unidade["lng"])
                assert float(caixa.get_attribute("data-lat")) == float(unidade["lat"])
                if tem_chave:
                    assert caixa.locator(".maplibregl-marker").is_visible()
                else:
                    assert "Mapa indisponível" in caixa.locator(".mapa-status").inner_text()
                destino = (unidade["buscaMapa"] or unidade["nome"]) + ", Salvador, BA"
                rota = urlsplit(detalhe.get_by_role("link", name="Abrir no Google Maps").get_attribute("href"))
                assert parse_qs(rota.query) == {"api": ["1"], "destination": [destino]}
        visitante.fill("[name=cep]", "40286-000")
        click(visitante, "Buscar por CEP")
        assert cartoes.first.locator("h3").inner_text() == "Hemocentro Coordenador"
        assert "Hemocentro" in visitante.locator(".mapa-canvas").get_attribute("aria-label")
        if tem_chave:
            assert len(estilos) == 1, "Trocar unidade não deve recriar o mapa"
            estilo = urlsplit(estilos[0])
            assert estilo.hostname == "api.maptiler.com"
            assert estilo.path == "/maps/streets-v4/style.json"
            assert parse_qs(estilo.query)["key"] == [dados["chaveMapTiler"]]
            visitante.unroute("https://api.maptiler.com/**")
            visitante.route("https://api.maptiler.com/**", lambda route: route.abort())
            visitante.reload()
            check(visitante, "Não foi possível carregar o mapa")
            assert visitante.locator("#detalhe").get_by_role("link", name="Abrir no Google Maps").is_visible()
        else:
            assert not estilos, "Sem chave, não deve chamar o serviço de mapas"
        visitante.close()
        if os.getenv("HEMOREDE_WEBROOT") and os.getenv("TEST_BROWSER") == "1":
            cadastro_angular(browser, base)
        print("Diretório público, seis unidades, seleção, CEP e rotas OK; "
              + ("MapLibre com estilo de teste e falha de rede OK" if tem_chave else "alternativa sem chave OK"))

        def resolver(page):
            click(page, "Pedidos")
            check(page, "Meus pedidos")
            click(page, "Conferir etiqueta")
            check(page, "Código esperado")
            assert page.get_by_text("HR-1063", exact=True).is_visible()
            campo = page.get_by_label("Código lido na etiqueta física")
            assert campo.input_value() == "" and campo.evaluate("el => el.required")
            compare(page, "m01-etiqueta")
            page.fill("[name=justificativa]", "Etiqueta verificada")
            click(page, "Confirmar crédito")
            assert campo.evaluate("el => el.validity.valueMissing")
            campo.fill("HR-1057")
            with page.expect_response("**/resolver") as erro:
                click(page, "Confirmar crédito")
            assert erro.value.status == 409
            enviado = erro.value.request.post_data_json
            assert enviado["bolsa"] == "HR-1063" and enviado["leitura"] == "HR-1057"
            check(page, "O código lido não corresponde")
            click(page, "Voltar sem resolver")
            check(page, "Meus pedidos")
            sem_credito = os.getenv("TEST_BROWSER") == "sem_credito"
            if sem_credito:
                click(page, "Baixar sem crédito")
                check(page, "Encerrar sem crédito")
                assert not page.locator("[name=leitura]").count()
                compare(page, "m01-baixa")
                page.fill("[name=justificativa]", "Ausência confirmada")
                with page.expect_response("**/resolver") as baixa:
                    click(page, "Confirmar baixa sem crédito")
                assert baixa.value.status == 200
                assert "leitura" not in baixa.value.request.post_data_json
                check(page, "Pendência encerrada sem crédito.")
            else:
                click(page, "Conferir etiqueta")
                assert campo.input_value() == ""
                campo.fill("HR-1063")
                page.fill("[name=justificativa]", "Etiqueta verificada")
                with page.expect_response("**/resolver") as credito:
                    click(page, "Confirmar crédito")
                assert credito.value.status == 200
                assert credito.value.request.post_data_json["leitura"] == "HR-1063"
                check(page, "Bolsa conferida e creditada.")
                check(page, "Leitura na resolução · HR-1063")
            assert not page.get_by_role("button", name="Conferir etiqueta").count()
            painel = page.request.get(base + "api/painel").json()
            saldo = next(x for x in painel["estoque"] if x["tipo"] == "A+")
            assert saldo["fisico"] == saldo["disponivel"] == (6 if sem_credito else 7)
            print("Chromium M01, leitura vazia e etiqueta errada bloqueadas,",
                  "baixa sem leitura OK" if sem_credito else "crédito com a leitura digitada OK")
            return saldo["disponivel"]

        def uso_recebida(page, total):
            click(page, "Pedidos")
            check(page, "Meus pedidos")
            for rotulo in ("Selecionar por validade", "Confirmar uso", "Revisar remanejamento"):
                assert rotulo not in page.locator("main").inner_text()
            click(page, "Ver estoque")
            click(page, "A+")
            check(page, "Uso interno · A+")
            compare(page, "pc021-estoque")
            page.fill("[name=quantidade]", str(total - 4))
            click(page, "Separar para uso")
            check(page, "Saldo projetado abaixo do mínimo")
            assert page.locator("main tbody tr").count() == total - 4
            compare(page, "pc021-minimo")
            click(page, "Voltar sem separar")
            check(page, "Uso interno · A+")
            click(page, "Separar para uso")
            check(page, "Revisar separação")
            assert page.locator("main tbody tr").count() == 1
            assert "HR-1042" in page.locator("main tbody").inner_text()
            click(page, "Confirmar separação")
            check(page, "Separação registrada")
            def saldos():
                return page.locator("main .grade .caixa strong").all_text_contents()
            assert saldos() == [str(total), str(total - 1), "1"]
            compare(page, "pc021-separada")
            click(page, "Confirmar uso")
            check(page, "Confirmar uso de HR-1042?")
            click(page, "Cancelar")
            assert saldos() == [str(total), str(total - 1), "1"]
            click(page, "Confirmar uso")
            click(page, "Registrar uso")
            check(page, "Uso registrado no histórico da bolsa HR-1042")
            assert saldos() == [str(total - 1), str(total - 1), "0"]
            assert not page.get_by_role("button", name="Confirmar uso").count()
            page.locator("main tr").filter(has_text="HR-1042").get_by_text("Histórico", exact=True).click()
            page.get_by_role("heading", name="Histórico da bolsa HR-1042", exact=True).wait_for()
            assert page.locator('td[data-label="Evento"]').all_text_contents() == [
                "Estoque inicial", "Reservada", "Em trânsito", "Crédito", "Separada para uso", "Usada"
            ]
            assert page.locator('td[data-label="Operador"]').last.inner_text().startswith("#")
            compare(page, "pc021-historico")
            print("Chromium, PC-021, prévia e alerta, reserva, confirmação da equipe, saldos e histórico OK")

        d = login("destino", 390)
        click(d, "Pedidos")
        click(d, "Abrir pedido")
        assert d.locator("[name=referencia]").count() == 0
        d.fill("[name=motivo]", "Demonstração")
        compare(d, "pc014-1")
        click(d, "Enviar pedido")
        check(d, "Acompanhar pedido PH-")
        ref = d.locator("main h1").inner_text().removeprefix("Acompanhar pedido ").strip()
        assert ref.startswith("PH-") and ref[3:].isdigit()
        compare(d, "pc014-2")
        # O segundo hospital consulta o próprio estoque enquanto o pedido do Subúrbio está aberto.
        roberto = login("sul", 1040)
        check(roberto, "Hospital Geral Roberto Santos")
        assert ref not in roberto.locator("main").inner_text()
        click(roberto, "Ver estoque")
        check(roberto, "Estoque de concentrado")
        assert ref not in roberto.locator("main").inner_text()
        assert not roberto.locator('a[href^="#revisao/"]').count()
        click(roberto, "A+")
        check(roberto, "Histórico e validade das bolsas")
        linhas = roberto.locator("main tbody tr").all_inner_texts()
        assert len(linhas) == 5 and all("D-3-" in linha for linha in linhas)
        assert ref not in roberto.locator("main").inner_text()
        roberto.close()
        print("Hospital Geral Roberto Santos consulta só suas bolsas com pedido do Subúrbio aberto OK")

        o = login("brotas", 1440)
        click(o, "Revisar remanejamento")
        check(o, "Hemocentro Coordenador (Brotas) → Hospital do Subúrbio")
        check(o, "De 42 para 39")
        check(o, "HR-1031")
        compare(o, "pc014-3")
        click(o, "Aprovar e reservar 3 bolsas")
        check(o, "Reserva confirmada na origem")
        compare(o, "pc014-4")
        click(o, "Registrar despacho")
        check(o, "Remessa em trânsito")
        click(d, "Pedidos")
        click(d, "Conferir bolsas")
        d.locator("[name=b0]").wait_for()
        compare(d, "pc014-5")
        d.fill("[name=b0]", "HR-1042")
        d.fill("[name=b1]", "HR-1057")
        if os.getenv("TEST_BROWSER") == "completo":
            d.fill("[name=b2]", "HR-1063")
            click(d, "Revisar conferência")
            check(d, "De 4 para 7")
            compare(d, "pc014-6-integral")
            click(d, "Confirmar conferência de 3 bolsas")
            check(d, "Conferência concluída")
            check(d, "De 4 para 7 bolsas")
            compare(d, "pc014-7-integral")
            click(d, "Acompanhar " + ref)
            check(d, "Atendida")
            check(d, "3 de 3 bolsas")
            print("Chromium 390, 1040 e 1440, PC-014 integral OK")
            d.set_viewport_size({"width": 1440, "height": 900})
            uso_recebida(d, 7)
            browser.close()
            return
        click(d, "Revisar conferência")
        check(d, "De 4 para 6")
        compare(d, "pc014-6")
        click(d, "Confirmar recebimento parcial")
        check(d, "Recebimento parcial confirmado")
        check(d, "De 4 para 6 bolsas")
        check(d, "HR-1063")
        compare(d, "pc014-7")
        print("Chromium 390, 1040 e 1440, PC-014 parcial OK")
        total = resolver(d)
        uso_recebida(d, total)
        o.set_viewport_size({"width": 390, "height": 900})
        click(o, "HemoRede · Painel do hemocentro")
        click(o, "Convocações")
        o.locator('form[data-key="novaO-"] button').click()
        click(o, "Ativar campanha")
        click(o, "Marcar lista sugerida")
        click(o, "Confirmar e enviar convites")
        check(o, "1 convite(s) criado(s)")
        a = browser.new_page(viewport={"width": 390, "height": 900})
        a.set_default_timeout(5000)
        a.goto(base + "#login")
        a.fill("[name=email]", "rafael@demo.test")
        a.fill("[name=senha]", password)
        a.locator("main").get_by_role("button", name="Entrar", exact=True).click()
        check(a, "Convite para doar sangue")
        click(a, "Pretendo ir")
        check(a, "Resposta registrada")
        o.reload()
        click(o, "Marcar comparecimento")
        click(o, "Registrar doação")
        click(o, "Registrar doação realizada")
        o.locator("dialog button[value=sim]").click()
        check(o, "8 bolsas")
        click(o, "Liberar para estoque")
        check(o, "9 bolsas")
        print("Chromium 390, convite, presença, doação e liberação OK")
        a.goto(base + "#onde")
        check(a, "Usar minha localização")
        a.fill("[name=cep]", "40725-000")
        click(a, "Buscar por CEP")
        check(a, "Ordenação aproximada")
        print("Chromium 390, diretório sem localização e com CEP OK")
        browser.close()
