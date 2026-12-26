using Microsoft.EntityFrameworkCore;
using TimeIsNow.Application.Interfaces.Repositories;
using TimeIsNow.Infrastructure.Data;
using TimeIsNow.Domain.Entities;
using TimeIsNow.Domain.Enums;

namespace TimeIsNow.Infrastructure.Repositories;

public sealed class FinanceRepository(TimeIsNowDbContext context) : IFinanceRepository
{
    public async Task<IReadOnlyList<FinanceEntry>> GetListAsync(
        int? categoryId, DateOnly? from, DateOnly? to, FinanceType? type,
        CancellationToken cancellationToken = default)
    {
        var query = context.FinanceEntries
            .Where(entry => !entry.IsDeleted);

        if (categoryId.HasValue)
            query = query.Where(entry => entry.FinanceCategoryId == categoryId.Value);

        if (from.HasValue)
            query = query.Where(entry => entry.Date >= from.Value);

        if (to.HasValue)
            query = query.Where(entry => entry.Date <= to.Value);

        if (type.HasValue)
            query = query.Where(entry => entry.Type == type.Value);

        return await query
            .OrderByDescending(entry => entry.Date)
            .ThenByDescending(entry => entry.Id)
            .ToListAsync(cancellationToken);
    }

    public Task<FinanceEntry?> FindByIdAsync(int id, CancellationToken cancellationToken = default) =>
        context.FinanceEntries.FirstOrDefaultAsync(entry => entry.Id == id && !entry.IsDeleted, cancellationToken);

    public void Add(FinanceEntry entry) => context.FinanceEntries.Add(entry);

    public void Remove(FinanceEntry entry) => entry.IsDeleted = true;

    public async Task<IReadOnlyList<PlannedPurchase>> GetPlansAsync(
        int? categoryId, PlannedPurchaseStatus? status,
        CancellationToken cancellationToken = default)
    {
        var query = context.PlannedPurchases
            .Where(plan => !plan.IsDeleted);

        if (categoryId.HasValue)
            query = query.Where(plan => plan.FinanceCategoryId == categoryId.Value);

        if (status.HasValue)
            query = query.Where(plan => plan.Status == status.Value);

        return await query
            .OrderBy(plan => plan.Status)
            .ThenBy(plan => plan.TargetDate == null)
            .ThenBy(plan => plan.TargetDate)
            .ThenByDescending(plan => plan.Id)
            .ToListAsync(cancellationToken);
    }

    public Task<PlannedPurchase?> FindPlanByIdAsync(int id, CancellationToken cancellationToken = default) =>
        context.PlannedPurchases.FirstOrDefaultAsync(plan => plan.Id == id && !plan.IsDeleted, cancellationToken);

    public void AddPlan(PlannedPurchase plan) => context.PlannedPurchases.Add(plan);

    public void RemovePlan(PlannedPurchase plan) => plan.IsDeleted = true;

    public async Task<IReadOnlyList<FinanceBudget>> GetBudgetsAsync(CancellationToken cancellationToken = default) =>
        await context.FinanceBudgets
            .Where(budget => !budget.IsDeleted)
            .OrderBy(budget => budget.FinanceCategoryId)
            .ToListAsync(cancellationToken);

    public Task<FinanceBudget?> FindBudgetByCategoryAsync(int categoryId, CancellationToken cancellationToken = default) =>
        context.FinanceBudgets.FirstOrDefaultAsync(
            budget => budget.FinanceCategoryId == categoryId && !budget.IsDeleted, cancellationToken);

    public Task<FinanceBudget?> FindAnyBudgetByCategoryAsync(int categoryId, CancellationToken cancellationToken = default) =>
        context.FinanceBudgets.FirstOrDefaultAsync(
            budget => budget.FinanceCategoryId == categoryId, cancellationToken);

    public Task<FinanceBudget?> FindBudgetByIdAsync(int id, CancellationToken cancellationToken = default) =>
        context.FinanceBudgets.FirstOrDefaultAsync(
            budget => budget.Id == id && !budget.IsDeleted, cancellationToken);

    public void AddBudget(FinanceBudget budget) => context.FinanceBudgets.Add(budget);

    public void RemoveBudget(FinanceBudget budget) => budget.IsDeleted = true;

    public async Task<IReadOnlyDictionary<int, decimal>> GetExpenseTotalsAsync(
        DateOnly from, DateOnly to, CancellationToken cancellationToken = default)
    {
        var rows = await context.FinanceEntries
            .Where(entry => !entry.IsDeleted
                && entry.Type == FinanceType.Expense
                && entry.Date >= from
                && entry.Date <= to)
            .GroupBy(entry => entry.FinanceCategoryId)
            .Select(group => new { CategoryId = group.Key, Total = group.Sum(entry => entry.Amount) })
            .ToListAsync(cancellationToken);

        return rows.ToDictionary(row => row.CategoryId, row => row.Total);
    }

    public async Task<IReadOnlyList<FinanceCategory>> GetCategoriesAsync(CancellationToken cancellationToken = default) =>
        await context.FinanceCategories
            .Where(category => !category.IsDeleted)
            .OrderBy(category => category.SortOrder)
            .ThenBy(category => category.Name)
            .ToListAsync(cancellationToken);

    public Task<FinanceCategory?> FindCategoryByIdAsync(int id, CancellationToken cancellationToken = default) =>
        context.FinanceCategories.FirstOrDefaultAsync(
            category => category.Id == id && !category.IsDeleted, cancellationToken);

    public Task<FinanceCategory?> FindAnyCategoryByNameAsync(string name, CancellationToken cancellationToken = default) =>
        context.FinanceCategories.FirstOrDefaultAsync(
            category => category.Name == name, cancellationToken);

    public async Task<bool> CategoryHasDataAsync(int categoryId, CancellationToken cancellationToken = default) =>
        await context.FinanceEntries.AnyAsync(
            entry => entry.FinanceCategoryId == categoryId && !entry.IsDeleted, cancellationToken)
        || await context.FinanceBudgets.AnyAsync(
            budget => budget.FinanceCategoryId == categoryId && !budget.IsDeleted, cancellationToken)
        || await context.PlannedPurchases.AnyAsync(
            plan => plan.FinanceCategoryId == categoryId && !plan.IsDeleted, cancellationToken);

    public void AddCategory(FinanceCategory category) => context.FinanceCategories.Add(category);

    public void RemoveCategory(FinanceCategory category) => category.IsDeleted = true;
}
