using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using ModelContextProtocol.AspNetCore;
using TimeIsNow.API.Extensions;
using TimeIsNow.API.Mcp;
using TimeIsNow.API.Middlewares;
using TimeIsNow.API.Security;
using TimeIsNow.Application;
using TimeIsNow.Application.Common.Constants;
using TimeIsNow.Application.Common.ResponseWrappers;
using TimeIsNow.Application.Interfaces.Security;
using TimeIsNow.Infrastructure;
using TimeIsNow.Infrastructure.Security;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

var jwtOptions = JwtOptions.FromConfiguration(builder.Configuration);

var corsOrigins = CorsExtensions.AllowedOrigins(builder.Configuration);
builder.Services.AddConfiguredCors(corsOrigins);

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpContextCurrentUser>();

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SecretKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = "name",
        };
        options.Events = new JwtBearerEvents
        {
            OnChallenge = async context =>
            {
                context.HandleResponse();
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(
                    ApiResponse.Fail(ApiMessages.NotAuthenticated, StatusCodes.Status401Unauthorized));
            },
        };
    });

builder.Services.AddAuthorization(options =>
    options.FallbackPolicy = new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build());

builder.Services.AddControllers()
    .AddJsonOptions(options =>
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
    .AddEnvelopeModelValidation();

builder.Services.AddMcpServer()
    .WithHttpTransport(options => options.SessionMode = HttpServerSessionMode.Stateless)
    .WithTools<TimeIsNowMcpTools>();

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

if (app.Configuration.GetValue<bool>("ApplyMigrations"))
{
    await app.Services.ApplyInfrastructureMigrationsAsync();
}

app.UseExceptionHandler();
app.UseStatusCodePages(statusCodeContext =>
{
    var context = statusCodeContext.HttpContext;
    var message = ReasonPhrases.GetReasonPhrase(context.Response.StatusCode);
    if (string.IsNullOrEmpty(message))
    {
        message = ApiMessages.UnexpectedError;
    }

    return context.Response.WriteAsJsonAsync(
        ApiResponse.Fail(message, context.Response.StatusCode));
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseRouting();

// Block dotfiles (/.env, /.git, etc.)
app.Use(async (context, next) =>
{
    var segments = (context.Request.Path.Value ?? "").Split('/', StringSplitOptions.RemoveEmptyEntries);
    if (segments.Any(s => s.StartsWith('.')))
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }
    await next();
});

// Serve LimePane Web Hub & bundled static apps directly from WEB_ROOT (/app)
var webRoot = app.Configuration["WEB_ROOT"] ?? Environment.GetEnvironmentVariable("WEB_ROOT");
if (!string.IsNullOrWhiteSpace(webRoot) && Directory.Exists(webRoot))
{
    var mimeProvider = new FileExtensionContentTypeProvider();
    mimeProvider.Mappings[".webp"] = "image/webp";
    mimeProvider.Mappings[".svg"] = "image/svg+xml";
    mimeProvider.Mappings[".mp3"] = "audio/mpeg";
    mimeProvider.Mappings[".mp4"] = "video/mp4";

    void MapApp(string prefix, string subPath)
    {
        var dir = Path.Combine(webRoot, subPath);
        if (!Directory.Exists(dir)) return;
        app.Use(async (ctx, next) =>
        {
            if (ctx.Request.Path.Equals(prefix, StringComparison.OrdinalIgnoreCase))
            {
                ctx.Response.Redirect(prefix + "/");
                return;
            }
            await next();
        });
        var fp = new PhysicalFileProvider(dir);
        app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = fp, RequestPath = prefix });
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = fp,
            RequestPath = prefix,
            ContentTypeProvider = mimeProvider,
            OnPrepareResponse = r => r.Context.Response.Headers.CacheControl = "no-cache",
        });
    }

    MapApp("/time-is-now", Path.Combine("apps", "time-is-now-v2"));
    MapApp("/notes", Path.Combine("apps", "notes"));
    MapApp("/life-os", Path.Combine("apps", "life-os"));

    var uploadsDir = app.Configuration["UPLOADS_DIR"] ?? Environment.GetEnvironmentVariable("UPLOADS_DIR") ?? "/uploads";
    Directory.CreateDirectory(uploadsDir);
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(uploadsDir),
        RequestPath = "/uploads",
        ContentTypeProvider = mimeProvider,
        OnPrepareResponse = r => r.Context.Response.Headers.CacheControl = "public, max-age=86400",
    });

    var rootFp = new PhysicalFileProvider(webRoot);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = rootFp });
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = rootFp,
        ContentTypeProvider = mimeProvider,
        OnPrepareResponse = r => r.Context.Response.Headers.CacheControl = "no-cache",
    });
}

app.UseConfiguredCors(corsOrigins);

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapMcp("/mcp").RequireAuthorization();
app.MapGet("/api/health", () => Results.Ok(ApiResponse.Success("Healthy", "API is running.")))
    .AllowAnonymous();

app.Run();
