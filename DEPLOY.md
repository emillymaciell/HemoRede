# Demo no Railway

O Dockerfile serve Angular e ASP.NET Core no mesmo endereço. Use o plano Free, sem cartão, e crie um projeto com MySQL privado e volume persistente. Use uma base nova, exclusiva para dados fictícios.

No serviço da aplicação, configure PORT=8080 e a variável ConnectionStrings__MySql com as referências ao serviço de banco, por exemplo:

`Server=${{MySQL.MYSQLHOST}};Port=${{MySQL.MYSQLPORT}};User ID=${{MySQL.MYSQLUSER}};Password="${{MySQL.MYSQLPASSWORD}}";Database=${{MySQL.MYSQLDATABASE}};Minimum Pool Size=0;Connection Idle Timeout=30`

Configure DemoPassword com uma senha inédita para as contas fictícias (10 a 150 caracteres). O site abre diretamente e as áreas institucionais e do doador exigem o login da própria aplicação. Gere um domínio HTTPS; não compartilhe as credenciais fictícias fora da audiência prevista. A chave MapTiler__ApiKey é opcional. Não copie a base do notebook nem use dados reais. Se o crédito grátis acabar, a aplicação para até o próximo ciclo ou até uma mudança manual de plano.
