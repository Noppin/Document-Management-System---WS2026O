using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace DocumentManagementSystem.Persistence.Migrations;

[DbContext(typeof(DocumentManagementDbContext))]
[Migration("20261130100000_AddAiSummary")]
public sealed class AddAiSummary : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.AddColumn<string>(name: "AiSummary", table: "documents", type: "text", nullable: true);

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropColumn(name: "AiSummary", table: "documents");
}
