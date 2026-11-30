FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props ./
COPY src/DocumentManagementSystem.Messaging/DocumentManagementSystem.Messaging.csproj src/DocumentManagementSystem.Messaging/
COPY src/DocumentManagementSystem.GenAiWorker/DocumentManagementSystem.GenAiWorker.csproj src/DocumentManagementSystem.GenAiWorker/
RUN dotnet restore src/DocumentManagementSystem.GenAiWorker/DocumentManagementSystem.GenAiWorker.csproj
COPY src/ ./src/
RUN dotnet publish src/DocumentManagementSystem.GenAiWorker/DocumentManagementSystem.GenAiWorker.csproj -c Release -o /app/publish --no-restore
FROM mcr.microsoft.com/dotnet/runtime:10.0
WORKDIR /app
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "DocumentManagementSystem.GenAiWorker.dll"]
