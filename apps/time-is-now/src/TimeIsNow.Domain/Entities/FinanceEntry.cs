namespace TimeIsNow.Domain.Entities;

using TimeIsNow.Domain.Enums;

public class FinanceEntry : BaseEntity, IFinanceCategoryEntity
{
    public int FinanceCategoryId { get; set; }
    public FinanceType Type { get; set; }
    public decimal Amount { get; set; }
    public DateOnly Date { get; set; }
    public string? Description { get; set; }
    public RecurrenceType RecurrenceType { get; set; } = RecurrenceType.None;

    public FinanceCategory FinanceCategory { get; set; } = null!;
}
