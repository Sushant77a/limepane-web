namespace TimeIsNow.Domain.Entities;

using TimeIsNow.Domain.Enums;

public class PlannedPurchase : BaseEntity, IFinanceCategoryEntity
{
    public int FinanceCategoryId { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal EstimatedCost { get; set; }
    public DateOnly? TargetDate { get; set; }
    public string? Notes { get; set; }
    public PlannedPurchaseStatus Status { get; set; } = PlannedPurchaseStatus.Planned;

    public FinanceCategory FinanceCategory { get; set; } = null!;
}
