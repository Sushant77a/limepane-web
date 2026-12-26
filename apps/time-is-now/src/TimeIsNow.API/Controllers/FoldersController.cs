using Microsoft.AspNetCore.Mvc;
using TimeIsNow.Application.Common.ResponseWrappers;
using TimeIsNow.Application.Features.Folders;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.API.Controllers;

[ApiController]
[Route("api/folders")]
public sealed class FoldersController(IFolderService folderService) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetTree(CancellationToken cancellationToken)
    {
        var result = await folderService.GetTreeAsync(cancellationToken);
        return Ok(ApiResponse.Success(result, "Folders fetched."));
    }

    [HttpPost]
    public async Task<IActionResult> Create(FolderRequest request, CancellationToken cancellationToken)
    {
        var result = await folderService.CreateAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse.Success(result, "Folder created.", StatusCodes.Status201Created));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, FolderRequest request, CancellationToken cancellationToken)
    {
        var result = await folderService.UpdateAsync(id, request, cancellationToken);
        return Ok(ApiResponse.Success(result, "Folder updated."));
    }

    [HttpPost("{id:int}/move")]
    public async Task<IActionResult> Move(int id, MoveFolderRequest request, CancellationToken cancellationToken)
    {
        await folderService.MoveAsync(id, request, cancellationToken);
        return Ok(ApiResponse.Success("Folder moved."));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await folderService.DeleteAsync(id, cancellationToken);
        return Ok(ApiResponse.Success("Folder deleted."));
    }
}
