using System.ComponentModel.DataAnnotations;

namespace TimeIsNow.Application.Features.Folders;

public sealed record FolderRequest
{
    private string _name = null!;

    [Required]
    [MaxLength(200)]
    public required string Name
    {
        get => _name;
        init => _name = value?.Trim()!;
    }

    public int? ParentFolderId { get; init; }
    public int SortOrder { get; init; }
}

public sealed record MoveNoteRequest
{
    public int? FolderId { get; init; }
}

public sealed record MoveFolderRequest
{
    public int? ParentFolderId { get; init; }
}
