using DocumentManagementSystem.Messaging;
using Microsoft.Extensions.Options;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;
using System.Text.Json;

namespace DocumentManagementSystem.GenAiWorker;

public sealed class GenAiQueueWorker(IOptions<RabbitMqOptions> rabbit, IOptions<GenAiOptions> config,
    GeminiSummarizer summarizer, SummaryApiClient api, ILogger<GenAiQueueWorker> logger) : BackgroundService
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

    private async Task RunConsumerAsync(IChannel channel, RabbitMqOptions options, CancellationToken token)
    {
        await channel.BasicQosAsync(0, 1, false, token);
        var consumer = new AsyncEventingBasicConsumer(channel);
        consumer.ReceivedAsync += async (_, delivery) =>
        {
            try
            {
                var message = JsonSerializer.Deserialize<OcrCompletedMessage>(delivery.Body.Span);
                if (message is null || message.DocumentId == Guid.Empty || message.SchemaVersion != OcrCompletedMessage.CurrentSchemaVersion)
                    throw new GenAiProcessingException("Invalid OCR event.");
                logger.LogInformation("Summarizing document {DocumentId}", message.DocumentId);
                var summary = await summarizer.SummarizeAsync(message.Text, token);
                await api.StoreAsync(message.DocumentId, summary, token);
                await channel.BasicAckAsync(delivery.DeliveryTag, false, token);
                logger.LogInformation("Summary persisted for document {DocumentId}", message.DocumentId);
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { }
            catch (Exception e) when (e is JsonException || e is GenAiProcessingException { Retryable: false })
            {
                logger.LogWarning("Rejecting invalid or permanent GenAI job ({ErrorType})", e.GetType().Name);
                await channel.BasicNackAsync(delivery.DeliveryTag, false, false, token);
            }
            catch (Exception e)
            {
                logger.LogWarning("Retrying GenAI job ({ErrorType})", e.GetType().Name);
                await RabbitMqProcessingRetry.HandleAsync(channel, delivery, options.GenAiQueueName, options, logger, token);
            }
        };
        await channel.BasicConsumeAsync(queue: options.GenAiQueueName, autoAck: false, consumer: consumer, cancellationToken: token);
    }
}
