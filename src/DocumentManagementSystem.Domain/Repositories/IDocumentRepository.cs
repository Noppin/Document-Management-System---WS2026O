using DocumentManagementSystem.Domain.Entities;

namespace DocumentManagementSystem.Domain.Repositories;

public interface IDocumentRepository
{
    void Add(Document document);
    IReadOnlyList<Document> GetAll();
    Document? GetById(Guid id);
    bool Delete(Guid id);
    bool StoreAiSummary(Guid id, string summary);
}
