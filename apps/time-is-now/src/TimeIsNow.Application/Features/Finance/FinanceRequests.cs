using System.ComponentModel.DataAnnotations;
using TimeIsNow.Domain.Enums;

namespace TimeIsNow.Application.Features.Finance;

public sealed record FinanceEntryRequest
{
    [Required]
    public int CategoryId { get; init; }

    [Required]
    public FinanceType Type { get; init; }

    [Range(typeof(decimal), "0.01", "99999999999999.99")]
    public decimal Amount { get; init; }

    [Required]
    public DateOnly Date { get; init; }

    [MaxLength(500)]
    public string? Description { get; init; }

    public RecurrenceType RecurrenceType { get; init; } = RecurrenceType.None;
}

public sealed record FinanceListQuery
{
    public int? CategoryId { get; init; }
    public DateOnly? From { get; init; }
    public DateOnly? To { get; init; }
    public FinanceType? Type { get; init; }
}

public sealed record PlannedPurchaseRequest
{
    [Required]
    public int CategoryId { get; init; }

    [Required]
    [MaxLength(200)]
    public string Name { get; init; } = string.Empty;

    [Range(typeof(decimal), "0.01", "99999999999999.99")]
    public decimal EstimatedCost { get; init; }

    public DateOnly? TargetDate { get; init; }

    [MaxLength(500)]
    public string? Notes { get; init; }
}

public sealed record PlannedPurchaseListQuery
{
    public int? CategoryId { get; init; }
    public PlannedPurchaseStatus? Status { get; init; }
}

public sealed record BuyPlannedPurchaseRequest
{
    [Range(typeof(decimal), "0.01", "99999999999999.99")]
    public decimal? Amount { get; init; }

    public DateOnly? Date { get; init; }
}

public sealed record FinanceBudgetListQuery
{
    [Range(2000, 9999)]
    public int? Year { get; init; }

    [Range(1, 12)]
    public int? Month { get; init; }
}

public sealed record FinanceBudgetRequest
{
    [Range(typeof(decimal), "0.01", "99999999999999.99")]
    public decimal MonthlyLimit { get; init; }
}

public sealed record FinanceCategoryRequest
{
    [Required]
    [MaxLength(80)]
    public string Name { get; init; } = string.Empty;

    [MaxLength(20)]
    public string? Color { get; init; }

    [Range(0, 9999)]
    public int SortOrder { get; init; }
}
