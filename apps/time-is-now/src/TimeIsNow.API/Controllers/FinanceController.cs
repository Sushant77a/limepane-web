using Microsoft.AspNetCore.Mvc;
using TimeIsNow.Application.Common.Constants;
using TimeIsNow.Application.Common.ResponseWrappers;
using TimeIsNow.Application.Features.Finance;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.API.Controllers;

[ApiController]
[Route("api/finance")]
public sealed class FinanceController(IFinanceService financeService) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetList([FromQuery] FinanceListQuery query, CancellationToken cancellationToken = default)
    {
        var result = await financeService.GetListAsync(query, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.FinanceFetched));
    }

    [HttpPost]
    public async Task<IActionResult> Create(FinanceEntryRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.CreateAsync(request, cancellationToken);

        return StatusCode(StatusCodes.Status201Created,
            ApiResponse.Success(result, ApiMessages.FinanceEntryCreated, 201));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, FinanceEntryRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.UpdateAsync(id, request, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.FinanceEntryUpdated));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken = default)
    {
        await financeService.DeleteAsync(id, cancellationToken);

        return Ok(ApiResponse.Success(ApiMessages.FinanceEntryDeleted));
    }

    [HttpGet("plans")]
    public async Task<IActionResult> GetPlans([FromQuery] PlannedPurchaseListQuery query, CancellationToken cancellationToken = default)
    {
        var result = await financeService.GetPlansAsync(query, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.PlannedPurchasesFetched));
    }

    [HttpPost("plans")]
    public async Task<IActionResult> CreatePlan(PlannedPurchaseRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.CreatePlanAsync(request, cancellationToken);

        return StatusCode(StatusCodes.Status201Created,
            ApiResponse.Success(result, ApiMessages.PlannedPurchaseCreated, 201));
    }

    [HttpPut("plans/{id:int}")]
    public async Task<IActionResult> UpdatePlan(int id, PlannedPurchaseRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.UpdatePlanAsync(id, request, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.PlannedPurchaseUpdated));
    }

    [HttpDelete("plans/{id:int}")]
    public async Task<IActionResult> DeletePlan(int id, CancellationToken cancellationToken = default)
    {
        await financeService.DeletePlanAsync(id, cancellationToken);

        return Ok(ApiResponse.Success(ApiMessages.PlannedPurchaseDeleted));
    }

    [HttpPost("plans/{id:int}/buy")]
    public async Task<IActionResult> BuyPlan(
        int id, BuyPlannedPurchaseRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.BuyPlanAsync(id, request, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.PlannedPurchaseBought));
    }

    [HttpPost("plans/{id:int}/drop")]
    public async Task<IActionResult> DropPlan(int id, CancellationToken cancellationToken = default)
    {
        var result = await financeService.DropPlanAsync(id, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.PlannedPurchaseDropped));
    }

    [HttpGet("budgets")]
    public async Task<IActionResult> GetBudgets([FromQuery] FinanceBudgetListQuery query, CancellationToken cancellationToken = default)
    {
        var result = await financeService.GetBudgetsAsync(query, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.FinanceBudgetsFetched));
    }

    [HttpPut("budgets/{categoryId:int}")]
    public async Task<IActionResult> SetBudget(
        int categoryId, FinanceBudgetRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.SetBudgetAsync(categoryId, request, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.FinanceBudgetSaved));
    }

    [HttpDelete("budgets/{id:int}")]
    public async Task<IActionResult> DeleteBudget(int id, CancellationToken cancellationToken = default)
    {
        await financeService.DeleteBudgetAsync(id, cancellationToken);

        return Ok(ApiResponse.Success(ApiMessages.FinanceBudgetDeleted));
    }

    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories(CancellationToken cancellationToken = default)
    {
        var result = await financeService.GetCategoriesAsync(cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.FinanceCategoriesFetched));
    }

    [HttpPost("categories")]
    public async Task<IActionResult> CreateCategory(FinanceCategoryRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.CreateCategoryAsync(request, cancellationToken);

        return StatusCode(StatusCodes.Status201Created,
            ApiResponse.Success(result, ApiMessages.FinanceCategoryCreated, 201));
    }

    [HttpPut("categories/{id:int}")]
    public async Task<IActionResult> UpdateCategory(
        int id, FinanceCategoryRequest request, CancellationToken cancellationToken = default)
    {
        var result = await financeService.UpdateCategoryAsync(id, request, cancellationToken);

        return Ok(ApiResponse.Success(result, ApiMessages.FinanceCategoryUpdated));
    }

    [HttpDelete("categories/{id:int}")]
    public async Task<IActionResult> DeleteCategory(int id, CancellationToken cancellationToken = default)
    {
        await financeService.DeleteCategoryAsync(id, cancellationToken);

        return Ok(ApiResponse.Success(ApiMessages.FinanceCategoryDeleted));
    }
}
