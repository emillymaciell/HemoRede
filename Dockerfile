FROM node:24-bookworm-slim AS frontend
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN cd frontend && npm ci
COPY frontend/ frontend/
COPY wwwroot/ wwwroot/
RUN cd frontend && npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend
WORKDIR /src
COPY HemoRede.csproj ./
RUN dotnet restore HemoRede.csproj
COPY *.cs ./
COPY Migrations/ Migrations/
RUN dotnet publish HemoRede.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=backend /app/ ./
COPY --from=frontend /src/frontend/dist/browser/ ./wwwroot/
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "HemoRede.dll"]
