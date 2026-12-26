using TimeIsNow.Application.Features.Finance;

namespace TimeIsNow.Application.Interfaces.Services;

public interface IFinanceService
{
    Task<IReadOnlyList<FinanceEntryDto>> GetListAsync(FinanceListQuery query, CancellationToken cancellationToken = default);
    Task<FinanceEntryDto> CreateAsync(FinanceEntryRequest request, CancellationToken cancellationToken = default);
    Task<FinanceEntryDto> UpdateAsync(int id, FinanceEntryRequest request, CancellationToken cancellationToken = default);
    Task DeleteAsync(int id, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<PlannedPurchaseDto>> GetPlansAsync(PlannedPurchaseListQuery query, CancellationToken cancellationToken = default);
    Task<PlannedPurchaseDto> CreatePlanAsync(PlannedPurchaseRequest request, CancellationToken cancellationToken = default);
    Task<PlannedPurchaseDto> UpdatePlanAsync(int id, PlannedPurchaseRequest request, CancellationToken cancellationToken = default);
    Task DeletePlanAsync(int id, CancellationToken cancellationToken = default);
    Task<PlannedPurchaseDto> BuyPlanAsync(int id, BuyPlannedPurchaseRequest request, CancellationToken cancellationToken = default);
    Task<PlannedPurchaseDto> DropPlanAsync(int id, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<FinanceBudgetDto>> GetBudgetsAsync(FinanceBudgetListQuery query, CancellationToken cancellationToken = default);
    Task<FinanceBudgetDto> SetBudgetAsync(int categoryId, FinanceBudgetRequest request, CancellationToken cancellationToken = default);
    Task DeleteBudgetAsync(int id, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<FinanceCategoryDto>> GetCategoriesAsync(CancellationToken cancellationToken = default);
    Task<FinanceCategoryDto> CreateCategoryAsync(FinanceCategoryRequest request, CancellationToken cancellationToken = default);
    Task<FinanceCategoryDto> UpdateCategoryAsync(int id, FinanceCategoryRequest request, CancellationToken cancellationToken = default);
    Task DeleteCategoryAsync(int id, CancellationToken cancellationToken = default);
}
