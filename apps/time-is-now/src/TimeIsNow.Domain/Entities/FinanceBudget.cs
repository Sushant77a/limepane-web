namespace TimeIsNow.Domain.Entities;

public class FinanceBudget : BaseEntity, IFinanceCategoryEntity
{
    public int FinanceCategoryId { get; set; }
    public decimal MonthlyLimit { get; set; }

    public FinanceCategory FinanceCategory { get; set; } = null!;
}
