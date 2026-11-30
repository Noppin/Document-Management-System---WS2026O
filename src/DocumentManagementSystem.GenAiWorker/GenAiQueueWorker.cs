using DocumentManagementSystem.Messaging;
using Microsoft.Extensions.Options;
using RabbitMQ.Client;

namespace DocumentManagementSystem.GenAiWorker;

public sealed class GenAiQueueWorker(IOptions<RabbitMqOptions> rabbit, IOptions<GenAiOptions> config,
    ILogger<GenAiQueueWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = rabbit.Value;
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var factory = new ConnectionFactory
                {
                    HostName = options.HostName, Port = options.Port,
                    UserName = options.UserName, Password = options.Password,
                    ClientProvidedName = "dms-genai-worker", AutomaticRecoveryEnabled = false
                };
                await using var connection = await factory.CreateConnectionAsync(stoppingToken);
                await using var channel = await connection.CreateChannelAsync(
                    new CreateChannelOptions(publisherConfirmationsEnabled: true, publisherConfirmationTrackingEnabled: true), stoppingToken);
                await RabbitMqTopology.DeclareGenAiConsumerTopologyAsync(channel, options, stoppingToken);
                logger.LogInformation("GenAI queue {Queue} declared", options.GenAiQueueName);
                if (string.IsNullOrWhiteSpace(config.Value.ApiKey) || string.IsNullOrWhiteSpace(config.Value.ServiceToken))
                {
                    logger.LogWarning("GenAI credentials missing; processing disabled until configured and restarted");
                    await Task.Delay(Timeout.InfiniteTimeSpan, stoppingToken);
                }
                await RunConsumerAsync(channel, options, stoppingToken);
                while (channel.IsOpen && connection.IsOpen)
                    await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception)
            {
                logger.LogWarning("GenAI consumer session failed ({ErrorType}); reconnecting", exception.GetType().Name);
            }
            await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
        }
    }

    private static Task RunConsumerAsync(IChannel channel, RabbitMqOptions options, CancellationToken token) =>
        Task.Delay(Timeout.InfiniteTimeSpan, token);
}
