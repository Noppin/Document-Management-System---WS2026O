using System.Net.Http.Json;
using Microsoft.Extensions.Options;

namespace DocumentManagementSystem.GenAiWorker;

public sealed class SummaryApiClient(HttpClient http, IOptions<GenAiOptions> options)
{
    public async Task StoreAsync(Guid id, string summary, CancellationToken token)
    {
        var config = options.Value;
        using var request = new HttpRequestMessage(HttpMethod.Put,
            new Uri(new Uri(config.ApiBaseUrl.TrimEnd('/') + "/"), $"documents/{id}/summary"));
        request.Headers.Add("X-Summary-Service-Token", config.ServiceToken);
        request.Content = JsonContent.Create(new { summary });
        try
        {
            using var response = await http.SendAsync(request, token);
            if (!response.IsSuccessStatusCode)
                throw new GenAiProcessingException($"Summary API HTTP {(int)response.StatusCode}.",
                    GenAiProcessingException.IsTransient(response.StatusCode));
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested)
        { throw new GenAiProcessingException("Summary API timeout.", true); }
        catch (HttpRequestException) { throw new GenAiProcessingException("Summary API transport failure.", true); }
    }
}
