# HemoRede

MVP acadêmico com ASP.NET Core 10, C#, Dapper e MySQL 8.4. As áreas internas usam identidades e operações fictícias. A aplicação não realiza triagem, não envia mensagens externas e não tem vínculo oficial com a Hemoba.

O frontend em Angular e TypeScript fica em [frontend/](frontend/README.md). A API ASP.NET Core e o MySQL não mudam. O build Angular pode ser servido pela própria API, mantendo as sessões na mesma origem. A interface anterior continua disponível para comparação nesta branch.

## Iniciar

Instale o SDK .NET 10, MySQL Community Server 8.4 e Bash. Crie uma base vazia e conceda ao usuário da aplicação permissão de leitura, escrita e migrações nessa base. Execute na pasta extraída.

```bash
mysql -u root -p -e 'CREATE DATABASE hemorede CHARACTER SET utf8mb4'
cp .env.example .env
# Edite .env com o usuário e a senha locais do MySQL.
# Escolha uma DemoPassword fictícia de 10 a 150 caracteres.
dotnet restore
bash iniciar.sh
```

Abra http://127.0.0.1:5111 e http://127.0.0.1:5111/swagger. O processo aplica as migrações SQL pendentes e carrega a simulação uma vez. Para repetir a demo com as validades iniciais, crie outra base vazia e altere MYSQL_DATABASE. Em outros shells, defina ConnectionStrings__MySql, DemoPassword e ASPNETCORE_URLS diretamente e use `dotnet run --project HemoRede.csproj`.

## Onde doar: MapTiler + MapLibre

Abra [Onde doar](http://127.0.0.1:5111/#onde). MapLibre GL JS está incluído no projeto; não é necessário instalar Node.js. Os marcadores usam as coordenadas cadastradas no MySQL. O logo e os créditos MapTiler/OpenStreetMap são exibidos junto ao mapa. Não há consulta ao Overpass durante o uso. O CEP e a posição de quem visita continuam sendo usados somente para ordenar a lista no navegador; o marcador indica a unidade selecionada.

Crie uma [chave de navegador no MapTiler](https://docs.maptiler.com/guides/developer/credentials/api-key/) e em **Allowed HTTP origins**, informe apenas o host, sem `http://`, porta ou caminho, um por linha. Para a demo em `http://127.0.0.1:5111` ou `http://127.0.0.1:5112`, use `127.0.0.1`. Use `localhost` apenas se abrir a aplicação por esse host. Em um site publicado, use uma chave separada, restrita ao domínio do site e sem hosts locais. Não versione chaves nem arquivos de configuração local.

- Bash: preencha `MapTiler__ApiKey` no seu `.env` local e execute `bash iniciar.sh`.
- Windows/PowerShell: no mesmo terminal em que já configurou `ConnectionStrings__MySql`, defina `$env:MapTiler__ApiKey = Read-Host 'Chave de navegador do MapTiler' -MaskInput` e rode `dotnet run --project HemoRede.csproj`. O comando direto do .NET não lê o arquivo `.env` por conta própria. Use PowerShell 7 para `-MaskInput`.

Sem chave, sem WebGL ou em caso de falha no mapa, o endereço, o horário e o link **Abrir no Google Maps** continuam disponíveis. Esse link não exige uma chave do Google. Nas regiões onde só se conhece a coordenada aproximada, confirme a entrada com a unidade.

## Demonstração

O PC-014 simula um envio do **Hemocentro Coordenador (Brotas)** para o **Hospital do Subúrbio**. O **Hospital Geral Roberto Santos** é a segunda unidade do teste de isolamento. Somente os nomes das unidades são reais. As contas, os estoques, os pedidos e as transferências são fictícios. O roteiro não representa parceria com a Hemoba nem uma rota real autorizada.

Ao atualizar uma base da demonstração, mantenha o `.env` local e reinicie a aplicação. A migração 013 atualiza os nomes originais das unidades 1 e 3, preservando os IDs, as contas e os registros existentes.

Use a senha da primeira inicialização. As contas de demonstração usam `@hemocentro` ou `@hospital` para as unidades e `@demo.test` para doadores e administração. São identificadores locais, não endereços institucionais reais. Abra duas sessões independentes, por exemplo uma janela normal e uma anônima.

### PC-014 · Pedido à rede

1. Na **Área do hospital**, acesse `suburbio@hospital` (Hospital do Subúrbio). Em **Pedidos → Abrir pedido**, informe um motivo fictício e mantenha A+, 3 e os horários sugeridos. A aplicação gera o número PH no envio. PC-014 identifica o roteiro. Use o cenário recém-criado para ver HR-1031 ainda válida nas primeiras duas horas.
2. Entre como `brotas@hemocentro` (Hemocentro Coordenador, em Brotas). Revise o remanejamento. A sugestão mantém 42 e projeta 39 com mínimo de 25. A HR-1031 vence antes do uso. Aprove HR-1042, HR-1057 e HR-1063. Registre o despacho.
3. No destino, reabra **Pedidos → Conferir bolsas**. Digite HR-1042 e HR-1057 nas respectivas linhas e deixe a terceira vazia. Revise e confirme. O destino passa de 4 para 6. Mantenha a HR-1063 pendente para testar o PC-021. Em uma execução independente, conferir as três diretamente leva a 7.

**Resolver uma divergência no destino**

- Se a bolsa for localizada em condições de recebimento, abra **Pedidos → Conferir etiqueta** na linha da pendência. Compare o código esperado com a etiqueta física e digite o que leu no campo vazio. Justifique e clique em **Confirmar crédito**. No exemplo, antes de qualquer consumo, a HR-1063 válida leva o saldo de 6 para 7 uma única vez.
- Se a bolsa continuar ausente, selecione **Baixar sem crédito**, justifique e confirme. O saldo permanece em 6. Essa opção dispensa a leitura.

Em `POST /api/remessas/{id}/resolver`, `bolsa` identifica o item da remessa. Para `creditar: true`, informe também `leitura` com o código exato da etiqueta. A justificativa é obrigatória nas duas opções. Leitura ausente ou incorreta, bolsa vencida ou operação por outra unidade deixam a divergência pendente. A verificação física cabe à equipe.

A migração 015 mantém a leitura inicial em `itens.leitura` e acrescenta `itens.leituraResolucao`, que fica nula em registros anteriores e baixas sem crédito. Em **Estoque → A+ → Histórico** da bolsa, consulte a leitura de resolução quando houver crédito, a justificativa, o operador e o horário. O saldo da conferência inicial permanece registrado separadamente.

A API identifica o destino pela sessão hospitalar. Em `POST /api/pedidos`, omita `destino` e `fornecedor`. A API rejeita destino no corpo e qualquer fornecedor explícito diferente de nulo, inclusive o próprio hospital. A equipe do hemocentro avalia o pedido e o mínimo de origem continua obrigatório na reserva e no despacho. Só o destino pode dar crédito a um item conferido. Uma bolsa ausente permanece em divergência, sem crédito ou uso enquanto a equipe não resolver a pendência. Repetir a mesma conferência mantém os saldos.

### PC-021 · Uso interno no estoque

1. Na sessão do Hospital do Subúrbio, entre em **Estoque → A+** após a conferência parcial do PC-014. Informe uma bolsa e clique em **Separar para uso**. O sistema sugere a HR-1042. Confira o identificador, a validade e o saldo projetado. Para ver o alerta de mínimo, simule duas bolsas e volte sem separar.
2. Clique em **Confirmar separação** para uma bolsa. O sistema reserva apenas as bolsas exibidas, em uma transação. A validade mais próxima tem prioridade (FEFO), com desempate pelo identificador. O tipo deve ser exatamente o selecionado. Só entram bolsas livres e válidas da própria unidade, liberadas ou do estoque fictício de abertura, sem pendência de remessa.
3. Após o uso simulado, clique em **Confirmar uso** na linha da HR-1042. A equipe confere a bolsa e confirma em **Registrar uso**. Abra **Histórico** para ver data, unidade, operador e eventos desde a origem. O HemoRede registra movimentações de estoque. A avaliação de compatibilidade clínica e a autorização de transfusão ficam fora do sistema.

| Etapa no Subúrbio | Físico A+ | Disponível A+ | Reservado A+ | Recebidas no pedido |
| --- | ---: | ---: | ---: | ---: |
| Conferência de duas bolsas | 6 | 6 | 0 | 2 |
| Separação da HR-1042 | 6 | 5 | 1 | 2 |
| Confirmação do uso, mesmo repetida | 5 | 5 | 0 | 2 |

O hemocentro também pode usar o próprio estoque. O mínimo gera um alerta no uso interno e a equipe pode prosseguir. Essa operação não cria pedido ou remessa e não altera o atendimento de pedidos da rede. A reserva expira quando a bolsa vence ou quando termina o prazo configurado (24 horas por padrão), o que ocorrer primeiro. Ao expirar, a próxima operação autenticada libera a reserva. Uma bolsa vencida permanece indisponível. A confirmação registra o uso uma vez. A estimativa de cobertura inclui esse consumo quando o dia de Salvador estiver completo e a unidade tiver histórico suficiente.

**API de estoque**

- `GET /api/estoque/sugestao?tipo=A%2B&quantidade=1` consulta as bolsas elegíveis e devolve a projeção e o alerta. O sinal de mais deve ser codificado como `%2B`.
- `POST /api/estoque/separar` recebe `tipo`, `bolsas` (IDs na ordem de `escolhidas`), `projetado` e `minimo` da prévia. A API recalcula a seleção e os saldos sob bloqueio. Se a prévia perdeu a validade, atualize o estoque e revise a seleção. A antiga rota `/api/pedidos/{id}/local` foi retirada.
- `POST /api/bolsas/{id}/usar` confirma o uso individual. A API verifica a custódia da sessão, a reserva interna e a validade. `GET /api/bolsas/{id}/historico` exibe a trajetória para a unidade que detém a bolsa.

### Atualizar uma instalação com pedidos locais antigos

A migração 014 redefine a consulta `demanda` para contar somente itens de remessa. Ela preserva as linhas de pedidos, bolsas, remessas e eventos. Antes de atualizar uma instalação, mantenha uma cópia de segurança. Para ensaiar o roteiro, use uma base nova com outro nome.

Em **Pedidos → Pedidos locais antigos**, os registros com `fornecedor IS NOT NULL` ficam separados da fila da rede, inclusive os que indicam a própria unidade. O campo `legados` do painel os identifica para o destino e o hemocentro envolvido. Para auditar o vínculo original, a equipe responsável pelo banco pode executar esta consulta de leitura.

```sql
SELECT p.id, p.referencia, p.fornecedor, p.destino, p.fechado,
       b.id AS bolsa, b.unidade, b.estado, b.usadoEm
FROM pedidos p LEFT JOIN bolsas b ON b.localPedido = p.id
WHERE p.fornecedor IS NOT NULL
ORDER BY p.id, b.id;
```

Os registros antigos não são convertidos nem encerrados automaticamente, mesmo após o prazo. Uma reserva antiga continua indisponível para novo uso até a revisão. Confira a custódia, o histórico e o saldo com a origem. Se ainda houver pedido aberto, o destino pode escolher **Encerrar após revisão** e justificar a decisão. Isso libera as reservas antigas remanescentes sem conceder crédito. Os usos já registrados permanecem no histórico e não devem ser lançados de novo. Um pedido antigo aberto impede outro do mesmo tipo para esse destino. Se a necessidade persistir após o encerramento, abra um pedido novo pelo PC-014 ou faça uma nova separação do estoque disponível pelo PC-021.

### Outros roteiros

1. Em Brotas, prepare e ative a campanha O−, revise a lista e envie. Entre na área do doador com `rafael@demo.test` e responda. Em Brotas, registre presença, doação e liberação. O saldo só sobe de 8 para 9 ao liberar. Para o ramo de descarte, use outro atendimento. Para B+, habilite a regra preventiva e execute a rodada. A sinalização sozinha não envia convites.
2. Teste o cadastro com Ana Lima, CPF fictício 00000000002, nascimento 10/04/1995, O−, sexo Feminino, e-mail fictício novo e senha de pelo menos oito caracteres. Convites começam desligados. Use `admin@demo.test` para alterar parâmetros e permissões. Também existem `norte@hemocentro` e `luis@demo.test`.

Para demonstrar o isolamento, entre em outra sessão como `robertosantos@hospital` (Hospital Geral Roberto Santos, ID 3). Abra um pedido nessa unidade. Compare **Pedidos** e **Estoque** nas duas sessões hospitalares antes, durante e depois de encerrar o pedido. Cada hospital acompanha os próprios pedidos e consulta as próprias bolsas. Brotas pode avaliar os dois pedidos de rede enquanto estiverem abertos.

## Testar

Use uma instância MySQL local de desenvolvimento. A suíte cria e remove esquemas temporários `hr_test_*`, um para a regressão geral e um por cenário de resolução ou rodada de navegador. A conta de testes precisa dessas permissões. O script inicia a API em uma porta livre.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r tests/requirements.txt
set -a; source .env; set +a
python tests/integration.py
python -m playwright install chromium
TEST_BROWSER=1 MapTiler__ApiKey='' python tests/integration.py
TEST_BROWSER=completo MapTiler__ApiKey=chave-ficticia-para-teste python tests/integration.py
TEST_BROWSER=sem_credito MapTiler__ApiKey='' python tests/integration.py
```

A primeira rodada de navegador testa o PC-014 parcial, a correção da leitura com crédito, o fluxo de doação e o diretório sem chave. A segunda testa a conferência integral com estilo simulado do MapTiler. A terceira encerra a divergência sem crédito. As três percorrem o PC-021 após o recebimento, verificam o alerta, o cancelamento da confirmação, a baixa e o histórico, e conferem as larguras de 390, 1040 e 1440 px.

Para salvar as capturas das etapas, defina CAPTURES com o caminho de uma pasta antes de rodar os testes de navegador. Para usar o Chromium já instalado, defina CHROMIUM com o caminho do executável. O OpenAPI está em `/swagger/v1/swagger.json`. Para repetir um POST autenticado com o mesmo resultado, reenvie o cabeçalho `Idempotency-Key` com o mesmo UUID e corpo.

## Limites da simulação

O MySQL serializa as decisões pelo bloqueio da linha de configuração da rede, adequado ao volume acadêmico. Os vencimentos são reavaliados em cada consulta autenticada. O uso previsto é o mais tardio entre a data declarada e a conferência somada à margem. O consumo considera dias completos de Salvador, com 14 dias por padrão. O estoque histórico inicial contém bolsas fictícias de abertura sem doação vinculada.

O diretório reproduz dados do protótipo, sujeitos a confirmação na [Hemoba](https://www.ba.gov.br/hemoba/onde-doar). A proximidade por CEP usa faixas numéricas e a localização usa coordenadas aproximadas das unidades. A posição do visitante fica no navegador durante a consulta. As telas reúnem estados do protótipo em formulários e painéis. Veja [FIGMA.md](FIGMA.md) e [VERIFICACAO.md](VERIFICACAO.md).

### Base fictícia ampliada (opcional)

Para acrescentar 40 doadores à demonstração, configure a conexão MySQL local
para um banco com sufixo _demo e defina DemoPassword para as novas contas.
Execute dotnet run -- --ampliar-demo. A carga não substitui doadores, não
cria convites e não acrescenta bolsas disponíveis. Repetir o comando
não duplica as contas. Exemplo de leitura: doador-bp01@demo.test é B+.
As terminações 01–03 começam disponíveis pelas regras de intervalo e aceitam
convites; 04 não aceita; 05 tem uma doação recente. Nenhum desses registros
representa pessoa ou doação real.
