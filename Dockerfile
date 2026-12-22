FROM mcr.microsoft.com/dotnet/sdk:8.0-alpine AS build
WORKDIR /src
COPY server/ .
RUN dotnet publish -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:8.0-alpine
WORKDIR /app
COPY --from=build /out .
COPY index.html pad.html ./
COPY css/ css/
COPY js/ js/
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "BumperWars.Server.dll"]
