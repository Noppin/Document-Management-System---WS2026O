namespace DocumentManagementSystem.GenAiWorker;

public sealed class GenAiProcessingException(string message, bool retryable = false) : Exception(message)
{
    public bool Retryable { get; } = retryable;
    public static bool IsTransient(System.Net.HttpStatusCode status) =>
        (int)status is 408 or 429 || (int)status >= 500;
}
