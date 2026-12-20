# Frontend Angular do HemoRede

O Angular administra as rotas, a navegação, os formulários reativos e as chamadas para a API ASP.NET Core. A API e o MySQL continuam separados do frontend: o navegador nunca se conecta diretamente ao banco.

A entrada, o cadastro, o perfil do doador e a abertura de pedido hospitalar usam componentes e templates Angular. As demais telas operacionais mantêm temporariamente os renderizadores originais, portados para uma camada TypeScript que recebe navegação e HTTP do Angular. Isso mantém os roteiros existentes enquanto a migração dos templates avança; não há iframe nem carregamento do app.js anterior.

## Desenvolvimento

Com a API rodando em http://127.0.0.1:5113, execute dentro de frontend:

    npm ci
    npm start

Abra http://127.0.0.1:4200. A configuração de proxy mantém as chamadas /api na mesma origem. Se a API estiver em outra porta, edite proxy.conf.json.

## Build e execução na mesma origem

Na pasta frontend:

    npm ci
    npm run build

A saída está em frontend/dist/browser. Volte à raiz e inicie o ASP.NET Core apontando para esse diretório. Configure ConnectionStrings__MySql, DemoPassword e ASPNETCORE_URLS como explicado no README principal. No PowerShell:

    dotnet run --project HemoRede.csproj -- --webroot "$(Resolve-Path frontend/dist/browser)"

A versão estática anterior continua acessível ao iniciar a API sem --webroot. Os recursos visuais do build são copiados de wwwroot, sem o JavaScript da versão anterior. Arquivos gerados, dependências e credenciais não são versionados.

## Testes de navegador

Após compilar o Angular, execute a partir da raiz com um MySQL de testes e o ambiente Python preparado conforme o README principal:

    HEMOREDE_WEBROOT=frontend/dist/browser TEST_BROWSER=1 MapTiler__ApiKey='' python tests/integration.py
    HEMOREDE_WEBROOT=frontend/dist/browser TEST_BROWSER=sem_credito MapTiler__ApiKey='' python tests/integration.py
    HEMOREDE_WEBROOT=frontend/dist/browser TEST_BROWSER=completo MapTiler__ApiKey=chave-ficticia-para-teste python tests/integration.py

Para testar somente a API, não defina TEST_BROWSER. O banco de testes deve ser isolado da demonstração.