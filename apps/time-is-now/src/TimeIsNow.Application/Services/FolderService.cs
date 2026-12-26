using TimeIsNow.Application.Common.Constants;
using TimeIsNow.Application.Common.Exceptions;
using TimeIsNow.Application.Features.Folders;
using TimeIsNow.Application.Interfaces;
using TimeIsNow.Application.Interfaces.Repositories;
using TimeIsNow.Application.Interfaces.Security;
using TimeIsNow.Application.Interfaces.Services;
using TimeIsNow.Domain.Entities;

namespace TimeIsNow.Application.Services;

public class FolderService(
    IFolderRepository folderRepository,
    IUnitOfWork unitOfWork,
    ICurrentUser currentUser) : IFolderService
{
    public async Task<List<FolderDto>> GetTreeAsync(CancellationToken cancellationToken = default)
    {
        var folders = await folderRepository.GetTreeAsync(cancellationToken);
        var roots = folders.Where(f => f.ParentFolderId == null).ToList();
        return roots.Select(f => MapTree(f, folders)).OrderBy(f => f.SortOrder).ThenBy(f => f.Name).ToList();
    }

    public async Task<FolderDto> CreateAsync(FolderRequest request, CancellationToken cancellationToken = default)
    {
        if (request.ParentFolderId.HasValue)
        {
            var parent = await folderRepository.GetByIdAsync(request.ParentFolderId.Value, cancellationToken)
                ?? throw new NotFound404Exception("Folder not found.");
            if (parent.UserId != currentUser.UserId)
                throw new NotFound404Exception("Folder not found.");
        }

        var folder = new Folder
        {
            Name = request.Name,
            ParentFolderId = request.ParentFolderId,
            SortOrder = request.SortOrder,
            Path = await BuildPathAsync(request.ParentFolderId, request.Name, cancellationToken),
            UserId = currentUser.UserId
        };

        await folderRepository.AddAsync(folder, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Map(folder);
    }

    public async Task<FolderDto> UpdateAsync(int id, FolderRequest request, CancellationToken cancellationToken = default)
    {
        var folder = await folderRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFound404Exception("Folder not found.");
        if (folder.UserId != currentUser.UserId)
            throw new NotFound404Exception("Folder not found.");

        folder.Name = request.Name;
        folder.ParentFolderId = request.ParentFolderId;
        folder.SortOrder = request.SortOrder;
        folder.Path = await BuildPathAsync(request.ParentFolderId, request.Name, cancellationToken);
        folder.UpdatedAt = DateTime.UtcNow;

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Map(folder);
    }

    public async Task MoveAsync(int id, MoveFolderRequest request, CancellationToken cancellationToken = default)
    {
        var folder = await folderRepository.GetByIdWithChildrenAsync(id, cancellationToken)
            ?? throw new NotFound404Exception("Folder not found.");
        if (folder.UserId != currentUser.UserId)
            throw new NotFound404Exception("Folder not found.");

        if (request.ParentFolderId.HasValue)
        {
            if (request.ParentFolderId.Value == id)
                throw new Validation400Exception("Cannot move folder into itself.");
            var parent = await folderRepository.GetByIdAsync(request.ParentFolderId.Value, cancellationToken)
                ?? throw new NotFound404Exception("Folder not found.");
            if (parent.UserId != currentUser.UserId)
                throw new NotFound404Exception("Folder not found.");
            var current = parent;
            while (current.ParentFolderId.HasValue)
            {
                if (current.ParentFolderId.Value == id)
                    throw new Validation400Exception("Cannot move folder into its descendant.");
                var next = await folderRepository.GetByIdAsync(current.ParentFolderId.Value, cancellationToken);
                if (next == null) break;
                current = next;
            }
        }

        folder.ParentFolderId = request.ParentFolderId;
        folder.Path = await BuildPathAsync(request.ParentFolderId, folder.Name, cancellationToken);
        folder.UpdatedAt = DateTime.UtcNow;
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task DeleteAsync(int id, CancellationToken cancellationToken = default)
    {
        var folder = await folderRepository.GetByIdWithChildrenAsync(id, cancellationToken)
            ?? throw new NotFound404Exception("Folder not found.");
        if (folder.UserId != currentUser.UserId)
            throw new NotFound404Exception("Folder not found.");

        foreach (var child in folder.Children)
        {
            child.ParentFolderId = folder.ParentFolderId;
            child.Path = await BuildPathAsync(child.ParentFolderId, child.Name, cancellationToken);
        }
        foreach (var note in folder.Notes)
        {
            note.FolderId = null;
        }

        folderRepository.Remove(folder);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    private async Task<string> BuildPathAsync(int? parentId, string name, CancellationToken cancellationToken)
    {
        if (!parentId.HasValue) return name;
        var parent = await folderRepository.GetByIdAsync(parentId.Value, cancellationToken);
        if (parent == null) return name;
        return string.IsNullOrEmpty(parent.Path) ? $"{parent.Name}/{name}" : $"{parent.Path}/{name}";
    }

    private static FolderDto Map(Folder f) => new()
    {
        Id = f.Id,
        ParentFolderId = f.ParentFolderId,
        Name = f.Name,
        Path = f.Path,
        SortOrder = f.SortOrder,
        NoteCount = f.Notes?.Count ?? 0,
        CreatedAt = f.CreatedAt,
        UpdatedAt = f.UpdatedAt
    };

    private FolderDto MapTree(Folder f, List<Folder> all)
    {
        var children = all.Where(c => c.ParentFolderId == f.Id).ToList();
        return new FolderDto
        {
            Id = f.Id,
            ParentFolderId = f.ParentFolderId,
            Name = f.Name,
            Path = f.Path,
            SortOrder = f.SortOrder,
            NoteCount = f.Notes?.Count ?? 0,
            CreatedAt = f.CreatedAt,
            UpdatedAt = f.UpdatedAt,
            Children = children.Select(c => MapTree(c, all)).OrderBy(x => x.SortOrder).ThenBy(x => x.Name).ToList()
        };
    }
}
