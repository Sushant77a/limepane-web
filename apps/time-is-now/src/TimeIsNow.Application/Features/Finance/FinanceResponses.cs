using TimeIsNow.Domain.Enums;

namespace TimeIsNow.Application.Features.Finance;

public sealed record FinanceEntryDto
{
    public int Id { get; init; }
    public int CategoryId { get; init; }
    public FinanceType Type { get; init; }
    public decimal Amount { get; init; }
    public DateOnly Date { get; init; }
    public string? Description { get; init; }
    public RecurrenceType RecurrenceType { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}

public sealed record FinanceCategoryDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Color { get; init; } = string.Empty;
    public string? Icon { get; init; }
    public int SortOrder { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}

public sealed record FinanceBudgetDto
{
    public int Id { get; init; }
    public int CategoryId { get; init; }
    public decimal MonthlyLimit { get; init; }
    public decimal Spent { get; init; }
    public decimal Remaining { get; init; }
    public decimal PercentUsed { get; init; }
    public bool IsOverBudget { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}

public sealed record PlannedPurchaseDto
{
    public int Id { get; init; }
    public int CategoryId { get; init; }
    public string Name { get; init; } = string.Empty;
    public decimal EstimatedCost { get; init; }
    public DateOnly? TargetDate { get; init; }
    public string? Notes { get; init; }
    public PlannedPurchaseStatus Status { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}
