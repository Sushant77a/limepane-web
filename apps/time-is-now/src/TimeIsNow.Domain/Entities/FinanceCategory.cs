namespace TimeIsNow.Domain.Entities;

public class FinanceCategory : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#4F46E5";
    public string? Icon { get; set; }
    public int SortOrder { get; set; }

    public ICollection<FinanceEntry> FinanceEntries { get; set; } = new List<FinanceEntry>();
    public ICollection<FinanceBudget> FinanceBudgets { get; set; } = new List<FinanceBudget>();
    public ICollection<PlannedPurchase> PlannedPurchases { get; set; } = new List<PlannedPurchase>();
}
