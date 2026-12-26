using TimeIsNow.Domain.Entities;

namespace TimeIsNow.Application.Interfaces.Repositories;

public interface IFolderRepository
{
    Task<List<Folder>> GetTreeAsync(CancellationToken cancellationToken = default);
    Task<Folder?> GetByIdAsync(int id, CancellationToken cancellationToken = default);
    Task<Folder?> GetByIdWithChildrenAsync(int id, CancellationToken cancellationToken = default);
    Task AddAsync(Folder folder, CancellationToken cancellationToken = default);
    void Remove(Folder folder);
}
