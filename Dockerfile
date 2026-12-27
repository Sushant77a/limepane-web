FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS api-build
WORKDIR /src
COPY apps/time-is-now/TimeIsNow.slnx .
COPY apps/time-is-now/src/TimeIsNow.API/TimeIsNow.API.csproj src/TimeIsNow.API/
COPY apps/time-is-now/src/TimeIsNow.Application/TimeIsNow.Application.csproj src/TimeIsNow.Application/
COPY apps/time-is-now/src/TimeIsNow.Domain/TimeIsNow.Domain.csproj src/TimeIsNow.Domain/
COPY apps/time-is-now/src/TimeIsNow.Infrastructure/TimeIsNow.Infrastructure.csproj src/TimeIsNow.Infrastructure/
RUN dotnet restore TimeIsNow.slnx
COPY apps/time-is-now/src/ src/
RUN dotnet publish src/TimeIsNow.API/TimeIsNow.API.csproj -c Release --no-restore -o /publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine
RUN apk add --no-cache postgresql-client
COPY --from=api-build /publish /opt/time-is-now
WORKDIR /app
COPY . /app

ENV AUTH_API_DLL=/opt/time-is-now/TimeIsNow.API.dll \
    ASPNETCORE_URLS=http://0.0.0.0:8000 \
    WEB_ROOT=/app \
    UPLOADS_DIR=/uploads

EXPOSE 8000
CMD ["sh", "scripts/start-web.sh"]
