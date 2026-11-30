using DocumentManagementSystem.Api.Authentication;
using DocumentManagementSystem.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DocumentManagementSystem.Api.Controllers;

[ApiController]
[Authorize(AuthenticationSchemes = SummaryServiceAuthenticationHandler.SchemeName)]
[Route("documents/{id:guid}/summary")]
public sealed class DocumentSummariesController(IDocumentService service) : ControllerBase
{
    public sealed record SummaryRequest(string? Summary);

    [HttpPut]
    public IActionResult Put(Guid id, [FromBody] SummaryRequest request)
    {
        if (id == Guid.Empty || string.IsNullOrWhiteSpace(request.Summary) || request.Summary.Length > 16000)
            return BadRequest("A document ID and a non-empty summary of at most 16000 characters are required.");
        return service.StoreAiSummary(id, request.Summary) ? NoContent() : NotFound();
    }
}
