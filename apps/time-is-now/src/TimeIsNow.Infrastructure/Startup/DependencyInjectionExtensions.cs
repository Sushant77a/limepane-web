using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using TimeIsNow.Application.Interfaces.Repositories;
using TimeIsNow.Application.Interfaces.Security;
using TimeIsNow.Application.Interfaces.Services;
using TimeIsNow.Application.Services;
using TimeIsNow.Infrastructure.Ai;
using TimeIsNow.Infrastructure.Data;
using TimeIsNow.Infrastructure.Repositories;
using TimeIsNow.Infrastructure.Security;

namespace TimeIsNow.Infrastructure;

public static class DependencyInjectionExtensions
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

        var connectionString = configuration.GetConnectionString("TimeIsNow")
            ?? throw new InvalidOperationException(
                "Connection string 'TimeIsNow' not found. " +
                "Set it with: dotnet user-secrets set \"ConnectionStrings:TimeIsNow\" \"<value>\"");

        services.AddDbContext<TimeIsNowDbContext>(options =>
            options.UseNpgsql(connectionString));

        services.AddSingleton(JwtOptions.FromConfiguration(configuration));
        services.AddSingleton<IPasswordHasher, PasswordHasher>();
        services.AddSingleton<ITokenService, JwtTokenService>();

        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddScoped<ICategoryRepository, CategoryRepository>();
        services.AddScoped<IUserProfileRepository, UserProfileRepository>();
        services.AddScoped<ITodoRepository, TodoRepository>();
        services.AddScoped<IDailyEntryRepository, DailyEntryRepository>();
        services.AddScoped<IJournalRepository, JournalRepository>();
        services.AddScoped<IScheduleRepository, ScheduleRepository>();
        services.AddScoped<IFinanceRepository, FinanceRepository>();
        services.AddScoped<IGoalRepository, GoalRepository>();
        services.AddScoped<IHabitRepository, HabitRepository>();
        services.AddScoped<IPracticeRepository, PracticeRepository>();
        services.AddScoped<INoteRepository, NoteRepository>();
        services.AddScoped<IFolderRepository, FolderRepository>();
        services.AddScoped<IFolderService, FolderService>();
        services.AddScoped<ITagRepository, TagRepository>();
        services.AddScoped<IDashboardRepository, DashboardRepository>();
        services.AddScoped<ICategoryModuleRepository, CategoryModuleRepository>();

        var theSystemConn = configuration.GetConnectionString("TheSystem");
        if (string.IsNullOrWhiteSpace(theSystemConn))
        {
            var csb = new Npgsql.NpgsqlConnectionStringBuilder(connectionString) { Database = "the_system" };
            theSystemConn = csb.ConnectionString;
        }
        services.AddSingleton<ITinWorkspaceRepository>(_ => new TinWorkspaceRepository(connectionString));
        services.AddSingleton<ILifeOsRepository>(_ => new LifeOsRepository(theSystemConn));
        services.AddSingleton<IHubNotesRepository>(_ => new HubNotesRepository(theSystemConn));

        var aiOptions = AiOptions.FromConfiguration(configuration);
        if (aiOptions.IsEnabled)
        {
            services.AddSingleton(aiOptions);
            if (aiOptions.Protocol == AiProtocol.Anthropic)
                services.AddScoped<IAiChatClient, AnthropicChatClient>();
            else
                services.AddScoped<IAiChatClient, OpenAiChatClient>();
            services.AddScoped<INarrativeService, AiNarrativeService>();
            services.AddScoped<IPracticePlanGenerator, AiPlanGenerator>();
        }
        else
        {
            services.AddScoped<INarrativeService, TemplateNarrativeService>();
            services.AddScoped<IPracticePlanGenerator, TemplatePlanGenerator>();
        }

        return services;
    }

    public static async Task ApplyInfrastructureMigrationsAsync(
        this IServiceProvider services,
        CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<TimeIsNowDbContext>();
        await database.Database.MigrateAsync(cancellationToken);
    }
}
