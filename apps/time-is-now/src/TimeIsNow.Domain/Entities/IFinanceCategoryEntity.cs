namespace TimeIsNow.Domain.Entities;

public interface IFinanceCategoryEntity
{
    int FinanceCategoryId { get; set; }
    FinanceCategory FinanceCategory { get; set; }
}
