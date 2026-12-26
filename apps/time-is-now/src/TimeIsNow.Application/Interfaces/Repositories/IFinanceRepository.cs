using TimeIsNow.Domain.Entities;
using TimeIsNow.Domain.Enums;

namespace TimeIsNow.Application.Interfaces.Repositories;

public interface IFinanceRepository
{
    Task<IReadOnlyList<FinanceEntry>> GetListAsync(
        int? categoryId, DateOnly? from, DateOnly? to, FinanceType? type,
        CancellationToken cancellationToken = default);

    Task<FinanceEntry?> FindByIdAsync(int id, CancellationToken cancellationToken = default);
    void Add(FinanceEntry entry);
    void Remove(FinanceEntry entry);

    Task<IReadOnlyList<PlannedPurchase>> GetPlansAsync(
        int? categoryId, PlannedPurchaseStatus? status,
        CancellationToken cancellationToken = default);

    Task<PlannedPurchase?> FindPlanByIdAsync(int id, CancellationToken cancellationToken = default);
    void AddPlan(PlannedPurchase plan);
    void RemovePlan(PlannedPurchase plan);

    Task<IReadOnlyList<FinanceBudget>> GetBudgetsAsync(CancellationToken cancellationToken = default);
    Task<FinanceBudget?> FindBudgetByCategoryAsync(int categoryId, CancellationToken cancellationToken = default);
    Task<FinanceBudget?> FindAnyBudgetByCategoryAsync(int categoryId, CancellationToken cancellationToken = default);
    Task<FinanceBudget?> FindBudgetByIdAsync(int id, CancellationToken cancellationToken = default);
    void AddBudget(FinanceBudget budget);
    void RemoveBudget(FinanceBudget budget);

    Task<IReadOnlyDictionary<int, decimal>> GetExpenseTotalsAsync(
        DateOnly from, DateOnly to, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<FinanceCategory>> GetCategoriesAsync(CancellationToken cancellationToken = default);
    Task<FinanceCategory?> FindCategoryByIdAsync(int id, CancellationToken cancellationToken = default);
    Task<FinanceCategory?> FindAnyCategoryByNameAsync(string name, CancellationToken cancellationToken = default);
    Task<bool> CategoryHasDataAsync(int categoryId, CancellationToken cancellationToken = default);
    void AddCategory(FinanceCategory category);
    void RemoveCategory(FinanceCategory category);
}
