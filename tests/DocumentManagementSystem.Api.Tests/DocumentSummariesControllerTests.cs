using DocumentManagementSystem.Api.Controllers;
using DocumentManagementSystem.Api.Authentication;
using DocumentManagementSystem.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NSubstitute;

namespace DocumentManagementSystem.Api.Tests;

public sealed class DocumentSummariesControllerTests
{
    [Fact]
    public void Put_ValidMissingAndInvalid()
    {
        var service = Substitute.For<IDocumentService>();
        var controller = new DocumentSummariesController(service);
        var id = Guid.NewGuid();
        service.StoreAiSummary(id, "summary").Returns(true);
        Assert.IsType<NoContentResult>(controller.Put(id, new("summary")));
        Assert.IsType<NotFoundResult>(controller.Put(Guid.NewGuid(), new("summary")));
        Assert.IsType<BadRequestObjectResult>(controller.Put(id, new(" ")));
        var auth = (AuthorizeAttribute)Attribute.GetCustomAttribute(typeof(DocumentSummariesController), typeof(AuthorizeAttribute))!;
        Assert.Equal(SummaryServiceAuthenticationHandler.SchemeName, auth.AuthenticationSchemes);
    }
}
