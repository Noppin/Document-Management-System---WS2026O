using System.Net;
using DocumentManagementSystem.GenAiWorker;
using Microsoft.Extensions.Options;

namespace DocumentManagementSystem.OcrWorker.Tests;

public sealed class SummaryApiClientTests
{
    [Theory]
    [InlineData(204, false)]
    [InlineData(404, false)]
    [InlineData(503, true)]
    public async Task UsesAuthenticatedPutAndClassifiesResponse(int code, bool retryable)
    {
        var id = Guid.NewGuid();
        using var http = new HttpClient(new Handler((HttpStatusCode)code, id));
        var api = new SummaryApiClient(http, Options.Create(new GenAiOptions { ServiceToken = "test-token" }));
        if (code == 204) await api.StoreAsync(id, "summary", CancellationToken.None);
        else Assert.Equal(retryable, (await Assert.ThrowsAsync<GenAiProcessingException>(() => api.StoreAsync(id, "summary", CancellationToken.None))).Retryable);
    }

    private sealed class Handler(HttpStatusCode code, Guid id) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Assert.Equal(HttpMethod.Put, request.Method);
            Assert.Equal($"/documents/{id}/summary", request.RequestUri!.AbsolutePath);
            Assert.Equal("test-token", request.Headers.GetValues("X-Summary-Service-Token").Single());
            Assert.Contains("summary", await request.Content!.ReadAsStringAsync(token));
            return new HttpResponseMessage(code);
        }
    }
}
