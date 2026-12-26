using TimeIsNow.Application.Common.Constants;
using TimeIsNow.Application.Common.Defaults;
using TimeIsNow.Application.Common.Exceptions;
using TimeIsNow.Application.Features.Finance;
using TimeIsNow.Application.Interfaces.Repositories;
using TimeIsNow.Application.Interfaces.Services;
using TimeIsNow.Domain.Entities;
using TimeIsNow.Domain.Enums;

namespace TimeIsNow.Application.Services;

public sealed class FinanceService(
    IFinanceRepository finance,
    IUnitOfWork unitOfWork) : IFinanceService
{
    public async Task<IReadOnlyList<FinanceEntryDto>> GetListAsync(FinanceListQuery query, CancellationToken cancellationToken = default)
    {
        var results = await finance.GetListAsync(
            query.CategoryId, query.From, query.To, query.Type, cancellationToken);
        return [.. results.Select(ToDto)];
    }

    public async Task<FinanceEntryDto> CreateAsync(FinanceEntryRequest request, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var entry = new FinanceEntry
        {
            FinanceCategoryId = request.CategoryId,
            Type = request.Type,
            Amount = request.Amount,
            Date = request.Date,
            Description = request.Description,
            RecurrenceType = request.RecurrenceType,
            CreatedAt = now,
            UpdatedAt = now,
        };

        finance.Add(entry);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToDto(entry);
    }

    public async Task<FinanceEntryDto> UpdateAsync(int id, FinanceEntryRequest request, CancellationToken cancellationToken = default)
    {
        var entry = await FindRequiredAsync(id, cancellationToken);
        entry.FinanceCategoryId = request.CategoryId;
        entry.Type = request.Type;
        entry.Amount = request.Amount;
        entry.Date = request.Date;
        entry.Description = request.Description;
        entry.RecurrenceType = request.RecurrenceType;

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToDto(entry);
    }

    public async Task DeleteAsync(int id, CancellationToken cancellationToken = default)
    {
        var entry = await FindRequiredAsync(id, cancellationToken);
        finance.Remove(entry);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<PlannedPurchaseDto>> GetPlansAsync(
        PlannedPurchaseListQuery query, CancellationToken cancellationToken = default)
    {
        var results = await finance.GetPlansAsync(query.CategoryId, query.Status, cancellationToken);
        return [.. results.Select(ToPlanDto)];
    }

    public async Task<PlannedPurchaseDto> CreatePlanAsync(
        PlannedPurchaseRequest request, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var plan = new PlannedPurchase
        {
            FinanceCategoryId = request.CategoryId,
            Name = request.Name.Trim(),
            EstimatedCost = request.EstimatedCost,
            TargetDate = request.TargetDate,
            Notes = request.Notes,
            Status = PlannedPurchaseStatus.Planned,
            CreatedAt = now,
            UpdatedAt = now,
        };

        finance.AddPlan(plan);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToPlanDto(plan);
    }

    public async Task<PlannedPurchaseDto> UpdatePlanAsync(
        int id, PlannedPurchaseRequest request, CancellationToken cancellationToken = default)
    {
        var plan = await FindPlanRequiredAsync(id, cancellationToken);
        plan.FinanceCategoryId = request.CategoryId;
        plan.Name = request.Name.Trim();
        plan.EstimatedCost = request.EstimatedCost;
        plan.TargetDate = request.TargetDate;
        plan.Notes = request.Notes;

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToPlanDto(plan);
    }

    public async Task DeletePlanAsync(int id, CancellationToken cancellationToken = default)
    {
        var plan = await FindPlanRequiredAsync(id, cancellationToken);
        finance.RemovePlan(plan);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task<PlannedPurchaseDto> BuyPlanAsync(
        int id, BuyPlannedPurchaseRequest request, CancellationToken cancellationToken = default)
    {
        var plan = await FindPlanRequiredAsync(id, cancellationToken);

        if (plan.Status != PlannedPurchaseStatus.Planned)
            throw new Conflict409Exception(ApiMessages.PlannedPurchaseAlreadyResolved);

        var now = DateTime.UtcNow;
        finance.Add(new FinanceEntry
        {
            FinanceCategoryId = plan.FinanceCategoryId,
            Type = FinanceType.Expense,
            Amount = request.Amount ?? plan.EstimatedCost,
            Date = request.Date ?? DateOnly.FromDateTime(now),
            Description = plan.Name,
            RecurrenceType = RecurrenceType.None,
            CreatedAt = now,
            UpdatedAt = now,
        });

        plan.Status = PlannedPurchaseStatus.Bought;
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToPlanDto(plan);
    }

    public async Task<PlannedPurchaseDto> DropPlanAsync(int id, CancellationToken cancellationToken = default)
    {
        var plan = await FindPlanRequiredAsync(id, cancellationToken);

        if (plan.Status != PlannedPurchaseStatus.Planned)
            throw new Conflict409Exception(ApiMessages.PlannedPurchaseAlreadyResolved);

        plan.Status = PlannedPurchaseStatus.Dropped;
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToPlanDto(plan);
    }

    public async Task<IReadOnlyList<FinanceBudgetDto>> GetBudgetsAsync(
        FinanceBudgetListQuery query, CancellationToken cancellationToken = default)
    {
        var (from, to) = ResolveMonth(query);
        var budgets = await finance.GetBudgetsAsync(cancellationToken);
        var totals = await finance.GetExpenseTotalsAsync(from, to, cancellationToken);

        return [.. budgets.Select(budget => ToBudgetDto(
            budget,
            totals.TryGetValue(budget.FinanceCategoryId, out var spent) ? spent : 0m))];
    }

    public async Task<FinanceBudgetDto> SetBudgetAsync(
        int categoryId, FinanceBudgetRequest request, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var budget = await finance.FindAnyBudgetByCategoryAsync(categoryId, cancellationToken);

        if (budget is null)
        {
            budget = new FinanceBudget
            {
                FinanceCategoryId = categoryId,
                MonthlyLimit = request.MonthlyLimit,
                CreatedAt = now,
                UpdatedAt = now,
            };
            finance.AddBudget(budget);
        }
        else
        {
            budget.MonthlyLimit = request.MonthlyLimit;
            budget.IsDeleted = false;
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);

        var (from, to) = ResolveMonth(new FinanceBudgetListQuery());
        var totals = await finance.GetExpenseTotalsAsync(from, to, cancellationToken);

        return ToBudgetDto(budget, totals.TryGetValue(budget.FinanceCategoryId, out var spent) ? spent : 0m);
    }

    public async Task DeleteBudgetAsync(int id, CancellationToken cancellationToken = default)
    {
        var budget = await finance.FindBudgetByIdAsync(id, cancellationToken)
            ?? throw new NotFound404Exception(ApiMessages.FinanceBudgetNotFound);

        finance.RemoveBudget(budget);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<FinanceCategoryDto>> GetCategoriesAsync(CancellationToken cancellationToken = default)
    {
        var categories = await finance.GetCategoriesAsync(cancellationToken);
        return [.. categories.Select(ToCategoryDto)];
    }

    public async Task<FinanceCategoryDto> CreateCategoryAsync(
        FinanceCategoryRequest request, CancellationToken cancellationToken = default)
    {
        var name = request.Name.Trim();
        if (name.Length == 0)
            throw new Validation400Exception(ApiMessages.FinanceCategoryNameRequired);

        var now = DateTime.UtcNow;
        var existing = await finance.FindAnyCategoryByNameAsync(name, cancellationToken);

        if (existing is not null && !existing.IsDeleted)
            throw new Conflict409Exception(ApiMessages.FinanceCategoryExists);

        if (existing is not null)
        {
            existing.Name = name;
            if (!string.IsNullOrWhiteSpace(request.Color))
                existing.Color = request.Color.Trim();
            if (request.SortOrder > 0)
                existing.SortOrder = request.SortOrder;
            existing.IsDeleted = false;
            await unitOfWork.SaveChangesAsync(cancellationToken);

            return ToCategoryDto(existing);
        }

        var categories = await finance.GetCategoriesAsync(cancellationToken);
        var category = new FinanceCategory
        {
            Name = name,
            Color = string.IsNullOrWhiteSpace(request.Color)
                ? FinanceCategoryDefaults.ColorAt(categories.Count)
                : request.Color.Trim(),
            SortOrder = request.SortOrder > 0 ? request.SortOrder : categories.Count + 1,
            CreatedAt = now,
            UpdatedAt = now,
        };

        finance.AddCategory(category);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToCategoryDto(category);
    }

    public async Task<FinanceCategoryDto> UpdateCategoryAsync(
        int id, FinanceCategoryRequest request, CancellationToken cancellationToken = default)
    {
        var name = request.Name.Trim();
        if (name.Length == 0)
            throw new Validation400Exception(ApiMessages.FinanceCategoryNameRequired);

        var category = await finance.FindCategoryByIdAsync(id, cancellationToken)
            ?? throw new NotFound404Exception(ApiMessages.FinanceCategoryNotFound);

        var existing = await finance.FindAnyCategoryByNameAsync(name, cancellationToken);
        if (existing is not null && existing.Id != id && !existing.IsDeleted)
            throw new Conflict409Exception(ApiMessages.FinanceCategoryExists);

        category.Name = name;
        if (!string.IsNullOrWhiteSpace(request.Color))
            category.Color = request.Color.Trim();
        if (request.SortOrder > 0)
            category.SortOrder = request.SortOrder;

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return ToCategoryDto(category);
    }

    public async Task DeleteCategoryAsync(int id, CancellationToken cancellationToken = default)
    {
        var category = await finance.FindCategoryByIdAsync(id, cancellationToken)
            ?? throw new NotFound404Exception(ApiMessages.FinanceCategoryNotFound);

        if (await finance.CategoryHasDataAsync(id, cancellationToken))
            throw new Conflict409Exception(ApiMessages.FinanceCategoryInUse);

        finance.RemoveCategory(category);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    private static (DateOnly From, DateOnly To) ResolveMonth(FinanceBudgetListQuery query)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var year = query.Year ?? today.Year;
        var month = query.Month ?? today.Month;
        var from = new DateOnly(year, month, 1);
        return (from, from.AddMonths(1).AddDays(-1));
    }

    private async Task<FinanceEntry> FindRequiredAsync(int id, CancellationToken cancellationToken) =>
        await finance.FindByIdAsync(id, cancellationToken)
            ?? throw new NotFound404Exception(ApiMessages.FinanceEntryNotFound);

    private async Task<PlannedPurchase> FindPlanRequiredAsync(int id, CancellationToken cancellationToken) =>
        await finance.FindPlanByIdAsync(id, cancellationToken)
            ?? throw new NotFound404Exception(ApiMessages.PlannedPurchaseNotFound);

    private static FinanceEntryDto ToDto(FinanceEntry entry) => new()
    {
        Id = entry.Id,
        CategoryId = entry.FinanceCategoryId,
        Type = entry.Type,
        Amount = entry.Amount,
        Date = entry.Date,
        Description = entry.Description,
        RecurrenceType = entry.RecurrenceType,
        CreatedAt = entry.CreatedAt,
        UpdatedAt = entry.UpdatedAt,
    };

    private static PlannedPurchaseDto ToPlanDto(PlannedPurchase plan) => new()
    {
        Id = plan.Id,
        CategoryId = plan.FinanceCategoryId,
        Name = plan.Name,
        EstimatedCost = plan.EstimatedCost,
        TargetDate = plan.TargetDate,
        Notes = plan.Notes,
        Status = plan.Status,
        CreatedAt = plan.CreatedAt,
        UpdatedAt = plan.UpdatedAt,
    };

    private static FinanceBudgetDto ToBudgetDto(FinanceBudget budget, decimal spent) => new()
    {
        Id = budget.Id,
        CategoryId = budget.FinanceCategoryId,
        MonthlyLimit = budget.MonthlyLimit,
        Spent = spent,
        Remaining = budget.MonthlyLimit - spent,
        PercentUsed = budget.MonthlyLimit == 0
            ? 0
            : Math.Round(spent / budget.MonthlyLimit * 100m, 1),
        IsOverBudget = spent > budget.MonthlyLimit,
        CreatedAt = budget.CreatedAt,
        UpdatedAt = budget.UpdatedAt,
    };

    private static FinanceCategoryDto ToCategoryDto(FinanceCategory category) => new()
    {
        Id = category.Id,
        Name = category.Name,
        Color = category.Color,
        Icon = category.Icon,
        SortOrder = category.SortOrder,
        CreatedAt = category.CreatedAt,
        UpdatedAt = category.UpdatedAt,
    };
}
