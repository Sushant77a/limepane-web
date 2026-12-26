namespace TimeIsNow.Domain.Entities;

public class Folder : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string? Path { get; set; }
    public int? ParentFolderId { get; set; }
    public int SortOrder { get; set; }

    public Folder? Parent { get; set; }
    public ICollection<Folder> Children { get; set; } = new List<Folder>();
    public ICollection<Note> Notes { get; set; } = new List<Note>();
}
