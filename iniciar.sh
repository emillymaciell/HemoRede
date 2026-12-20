#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
set -a
source .env
set +a
: "${DemoPassword:?Preencha DemoPassword no .env com 10 a 150 caracteres}"
: "${MYSQL_DATABASE:?Preencha MYSQL_DATABASE no .env}"
export ConnectionStrings__MySql="Server=127.0.0.1;Port=${MYSQL_PORT};User ID=${MYSQL_USER};Password=\"${MYSQL_PASSWORD//\"/\"\"}\";Database=${MYSQL_DATABASE}"
exec dotnet run --project HemoRede.csproj --no-launch-profile
