using System.Net;
using DocumentManagementSystem.GenAiWorker;
using Microsoft.Extensions.Options;

namespace DocumentManagementSystem.OcrWorker.Tests;

public sealed class GeminiSummarizerTests
{
    [Fact]
    public async Task ReturnsSummaryAndUsesHeaderAuthentication()
    {
        var handler = new Stub(HttpStatusCode.OK, """{"candidates":[{"content":{"parts":[{"text":"A summary"}]},"finishReason":"STOP"}]}""");
        using var http = new HttpClient(handler);
        Assert.Equal("A summary", await Create(http).SummarizeAsync("document text"));
        Assert.Equal("test-key", handler.Key);
        Assert.Contains("document text", handler.Body);
    }

    [Theory]
    [InlineData(429, true)]
    [InlineData(503, true)]
    [InlineData(400, false)]
    [InlineData(401, false)]
    public async Task ClassifiesHttpFailures(int code, bool retryable)
    {
        using var http = new HttpClient(new Stub((HttpStatusCode)code, "{}"));
        var failure = await Assert.ThrowsAsync<GenAiProcessingException>(() => Create(http).SummarizeAsync("text"));
        Assert.Equal(retryable, failure.Retryable);
    }

    [Fact]
    public async Task RejectsEmptyTextAndMissingCandidates()
    {
        using var http = new HttpClient(new Stub(HttpStatusCode.OK, "{}"));
        Assert.False((await Assert.ThrowsAsync<GenAiProcessingException>(() => Create(http).SummarizeAsync(" "))).Retryable);
        await Assert.ThrowsAsync<GenAiProcessingException>(() => Create(http).SummarizeAsync("text"));
    }

    private static GeminiSummarizer Create(HttpClient http) => new(http, Options.Create(new GenAiOptions { ApiKey = "test-key" }));
    private sealed class Stub(HttpStatusCode code, string json) : HttpMessageHandler
    {
        public string Key { get; private set; } = "";
        public string Body { get; private set; } = "";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Key = request.Headers.GetValues("x-goog-api-key").Single();
            Body = await request.Content!.ReadAsStringAsync(token);
            return new HttpResponseMessage(code) { Content = new StringContent(json) };
        }
    }
}
