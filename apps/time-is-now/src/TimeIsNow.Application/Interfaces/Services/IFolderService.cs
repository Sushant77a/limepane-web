using TimeIsNow.Application.Features.Folders;

namespace TimeIsNow.Application.Interfaces.Services;

public interface IFolderService
{
    Task<List<FolderDto>> GetTreeAsync(CancellationToken cancellationToken = default);
    Task<FolderDto> CreateAsync(FolderRequest request, CancellationToken cancellationToken = default);
    Task<FolderDto> UpdateAsync(int id, FolderRequest request, CancellationToken cancellationToken = default);
    Task MoveAsync(int id, MoveFolderRequest request, CancellationToken cancellationToken = default);
    Task DeleteAsync(int id, CancellationToken cancellationToken = default);
}
