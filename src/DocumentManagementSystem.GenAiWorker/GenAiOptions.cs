namespace DocumentManagementSystem.GenAiWorker;

public sealed class GenAiOptions
{
    public string ApiKey { get; init; } = "";
    public string Model { get; init; } = "gemini-2.5-flash";
    public string ApiBaseUrl { get; init; } = "http://api:8080/";
    public string ServiceToken { get; init; } = "";
    public int TimeoutSeconds { get; init; } = 60;
}
