# Demo no Railway

O Dockerfile serve Angular e ASP.NET Core no mesmo endereço. Use o plano Free, sem cartão, e crie um projeto com MySQL privado e volume persistente. Use uma base nova, exclusiva para dados fictícios.

No serviço da aplicação, configure PORT=8080 e a variável ConnectionStrings__MySql com as referências ao serviço de banco, por exemplo:

`Server=${{MySQL.MYSQLHOST}};Port=${{MySQL.MYSQLPORT}};User ID=${{MySQL.MYSQLUSER}};Password="${{MySQL.MYSQLPASSWORD}}";Database=${{MySQL.MYSQLDATABASE}};Minimum Pool Size=0;Connection Idle Timeout=30`

Configure DemoPassword com uma senha inédita para as contas fictícias (10 a 150 caracteres). Configure DeployDemo__AccessPassword com outra senha, de pelo menos 16 caracteres, para proteger o site antes de gerar o domínio HTTPS. O usuário dessa primeira tela de acesso é demo. A chave MapTiler__ApiKey é opcional. Não copie a base do notebook nem use dados reais. Se o crédito grátis acabar, a aplicação para até o próximo ciclo ou até uma mudança manual de plano.
