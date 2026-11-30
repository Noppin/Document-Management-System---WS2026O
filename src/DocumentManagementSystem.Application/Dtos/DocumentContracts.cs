using Microsoft.AspNetCore.Http;

namespace DocumentManagementSystem.Application.Dtos;

public sealed class UploadDocumentRequest
{
    public required IFormFile File { get; init; }
}

public sealed record DocumentResponse(
    Guid Id,
    string FileName,
    string ContentType,
    long FileSize,
    DocumentResponseStatus Status,
    DateTimeOffset CreatedAt)
{
    public string? AiSummary { get; init; }
}

public sealed record DocumentDownloadResponse(
    byte[] Content,
    string ContentType,
    string FileName);

public sealed record DocumentSearchResponse(Guid Id, string FileName);
