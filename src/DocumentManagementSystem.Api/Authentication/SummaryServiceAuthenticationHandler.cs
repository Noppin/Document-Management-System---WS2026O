using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace DocumentManagementSystem.Api.Authentication;

public sealed class SummaryServiceAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger,
    UrlEncoder encoder, IConfiguration configuration)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "SummaryService";
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var expected = configuration["SummaryService:Token"];
        var provided = Request.Headers["X-Summary-Service-Token"].ToString();
        if (string.IsNullOrWhiteSpace(expected) || string.IsNullOrWhiteSpace(provided) ||
            !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(provided)))
            return Task.FromResult(AuthenticateResult.Fail("Invalid summary service credentials."));
        var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.Name, "genai-worker") }, SchemeName);
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName)));
    }
}
