using Microsoft.EntityFrameworkCore;
using TimeIsNow.Application.Interfaces.Repositories;
using TimeIsNow.Domain.Entities;
using TimeIsNow.Infrastructure.Data;

namespace TimeIsNow.Infrastructure.Repositories;

public class FolderRepository(TimeIsNowDbContext context) : IFolderRepository
{
    public async Task<List<Folder>> GetTreeAsync(CancellationToken cancellationToken = default) =>
        await context.Folders
            .Include(f => f.Children)
            .Include(f => f.Notes)
            .OrderBy(f => f.SortOrder)
            .ThenBy(f => f.Name)
            .ToListAsync(cancellationToken);

    public async Task<Folder?> GetByIdAsync(int id, CancellationToken cancellationToken = default) =>
        await context.Folders.FirstOrDefaultAsync(f => f.Id == id, cancellationToken);

    public async Task<Folder?> GetByIdWithChildrenAsync(int id, CancellationToken cancellationToken = default) =>
        await context.Folders
            .Include(f => f.Children)
            .Include(f => f.Notes)
            .FirstOrDefaultAsync(f => f.Id == id, cancellationToken);

    public async Task AddAsync(Folder folder, CancellationToken cancellationToken = default) =>
        await context.Folders.AddAsync(folder, cancellationToken);

    public void Remove(Folder folder) => context.Folders.Remove(folder);
}
