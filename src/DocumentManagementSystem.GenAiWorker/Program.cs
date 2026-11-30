using DocumentManagementSystem.GenAiWorker;
using DocumentManagementSystem.Messaging;

var builder = Host.CreateApplicationBuilder(args);
builder.Services.Configure<RabbitMqOptions>(builder.Configuration.GetSection("RabbitMq"));
builder.Services.Configure<GenAiOptions>(builder.Configuration.GetSection("GenAi"));
builder.Services.AddSingleton(sp => new GeminiSummarizer(new HttpClient(),
    sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<GenAiOptions>>()));
builder.Services.AddSingleton(sp => new SummaryApiClient(new HttpClient { Timeout = TimeSpan.FromSeconds(30) },
    sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<GenAiOptions>>()));
builder.Services.AddHostedService<GenAiQueueWorker>();
await builder.Build().RunAsync();
