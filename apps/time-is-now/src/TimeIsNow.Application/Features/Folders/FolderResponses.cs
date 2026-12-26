namespace TimeIsNow.Application.Features.Folders;

public sealed record FolderDto
{
    public int Id { get; init; }
    public int? ParentFolderId { get; init; }
    public required string Name { get; init; }
    public string? Path { get; init; }
    public int SortOrder { get; init; }
    public int NoteCount { get; init; }
    public List<FolderDto> Children { get; init; } = [];
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}
