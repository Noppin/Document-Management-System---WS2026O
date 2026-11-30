using DocumentManagementSystem.GenAiWorker;
using DocumentManagementSystem.Messaging;

var builder = Host.CreateApplicationBuilder(args);
builder.Services.Configure<RabbitMqOptions>(builder.Configuration.GetSection("RabbitMq"));
builder.Services.Configure<GenAiOptions>(builder.Configuration.GetSection("GenAi"));
builder.Services.AddHostedService<GenAiQueueWorker>();
await builder.Build().RunAsync();
