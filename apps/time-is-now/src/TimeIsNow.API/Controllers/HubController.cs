using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace TimeIsNow.API.Controllers;

[ApiController]
[AllowAnonymous]
public sealed class HubController(IConfiguration config) : ControllerBase
{
    private string WebRoot => config["WEB_ROOT"] ?? Environment.GetEnvironmentVariable("WEB_ROOT") ?? "/app";

    [HttpGet("api/status")]
    public async Task<IActionResult> GetStatus(CancellationToken ct)
    {
        var cfgPath = Path.Combine(WebRoot, "projects.json");
        if (!System.IO.File.Exists(cfgPath))
            return Ok(new { name = "The Art of Everything", maxSlots = 4, projects = Array.Empty<object>(), statuses = new { }, ram = GetRamInfo(), dbs = await GetDockerDbsAsync(ct) });

        var raw = await System.IO.File.ReadAllTextAsync(cfgPath, ct);
        using var doc = JsonDocument.Parse(raw);
        var root = doc.RootElement;
        var name = root.TryGetProperty("name", out var np) ? np.GetString() ?? "The Art of Everything" : "The Art of Everything";
        var maxSlots = root.TryGetProperty("maxSlots", out var mp) ? mp.GetInt32() : 4;
        var projects = root.TryGetProperty("projects", out var pp) ? pp.Clone() : JsonDocument.Parse("[]").RootElement;

        var statuses = new Dictionary<string, object>();
        if (projects.ValueKind == JsonValueKind.Array)
        {
            foreach (var p in projects.EnumerateArray())
            {
                var id = p.TryGetProperty("id", out var idp) ? idp.GetString() ?? "" : "";
                var url = p.TryGetProperty("url", out var up) ? up.GetString() ?? "/" : "/";
                var bundled = p.TryGetProperty("bundled", out var bp) && bp.ValueKind == JsonValueKind.True;
                if (bundled)
                {
                    statuses[id] = new { online = true, activeUrl = url };
                }
                else
                {
                    var port = p.TryGetProperty("port", out var ptp) && ptp.ValueKind == JsonValueKind.Number ? ptp.GetInt32() : 0;
                    var altPort = p.TryGetProperty("altPort", out var ap) && ap.ValueKind == JsonValueKind.Number ? ap.GetInt32() : 0;
                    var altUrl = p.TryGetProperty("altUrl", out var aup) ? aup.GetString() ?? url : url;
                    var mainUp = port > 0 && IsPortOpen(port);
                    var altUp = altPort > 0 && IsPortOpen(altPort);
                    statuses[id] = new { online = mainUp || altUp, activeUrl = mainUp ? url : (altUp ? altUrl : url) };
                }
            }
        }

        return Ok(new
        {
            name,
            maxSlots,
            projects,
            statuses,
            ram = GetRamInfo(),
            dbs = await GetDockerDbsAsync(ct),
        });
    }

    private static bool IsPortOpen(int port)
    {
        try
        {
            using var client = new TcpClient();
            var ar = client.BeginConnect("127.0.0.1", port, null, null);
            return ar.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(200)) && client.Connected;
        }
        catch { return false; }
    }

    private static object? GetRamInfo()
    {
        try
        {
            if (!System.IO.File.Exists("/proc/meminfo")) return null;
            var map = new Dictionary<string, long>();
            foreach (var line in System.IO.File.ReadLines("/proc/meminfo"))
            {
                var parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                if (parts.Length >= 2 && long.TryParse(parts[1], out var kb))
                    map[parts[0].TrimEnd(':')] = kb;
            }
            var total = map.GetValueOrDefault("MemTotal");
            var avail = map.GetValueOrDefault("MemAvailable");
            var used = Math.Max(0, total - avail);
            return new
            {
                totalGb = Math.Round(total / (1024.0 * 1024.0), 1),
                usedGb = Math.Round(used / (1024.0 * 1024.0), 1),
                availGb = Math.Round(avail / (1024.0 * 1024.0), 1),
                pct = total > 0 ? (int)Math.Round(used * 100.0 / total) : 0,
            };
        }
        catch { return null; }
    }

    private static async Task<List<object>> GetDockerDbsAsync(CancellationToken ct)
    {
        var rows = new List<object>();
        const string sockPath = "/var/run/docker.sock";
        if (!System.IO.File.Exists(sockPath)) return rows;
        try
        {
            using var sock = new Socket(AddressFamily.Unix, SocketType.Stream, ProtocolType.Unspecified);
            await sock.ConnectAsync(new UnixDomainSocketEndPoint(sockPath), ct);
            var req = Encoding.ASCII.GetBytes("GET /containers/json HTTP/1.0\r\nHost: localhost\r\n\r\n");
            await sock.SendAsync(req, SocketFlags.None, ct);
            using var ms = new MemoryStream();
            var buf = new byte[16384];
            int n;
            while ((n = await sock.ReceiveAsync(buf, SocketFlags.None, ct)) > 0)
                ms.Write(buf, 0, n);
            var raw = Encoding.UTF8.GetString(ms.ToArray());
            var split = raw.IndexOf("\r\n\r\n", StringComparison.Ordinal);
            if (split < 0) return rows;
            using var doc = JsonDocument.Parse(raw[(split + 4)..]);
            foreach (var c in doc.RootElement.EnumerateArray())
            {
                var img = c.TryGetProperty("Image", out var ip) ? ip.GetString() ?? "" : "";
                var low = img.ToLowerInvariant();
                if (!(low.Contains("postgres") || low.Contains("mysql") || low.Contains("redis") || low.Contains("mongo")))
                    continue;
                var cname = c.TryGetProperty("Names", out var nms) && nms.GetArrayLength() > 0
                    ? (nms[0].GetString() ?? "").TrimStart('/')
                    : "";
                var portList = new List<string>();
                if (c.TryGetProperty("Ports", out var pts) && pts.ValueKind == JsonValueKind.Array)
                {
                    foreach (var pt in pts.EnumerateArray())
                    {
                        var priv = pt.TryGetProperty("PrivatePort", out var pr) ? pr.GetInt32() : 0;
                        var type = pt.TryGetProperty("Type", out var ty) ? ty.GetString() ?? "tcp" : "tcp";
                        if (pt.TryGetProperty("PublicPort", out var pub) && pub.ValueKind == JsonValueKind.Number)
                        {
                            var ipStr = pt.TryGetProperty("IP", out var ipP) ? ipP.GetString() ?? "" : "";
                            portList.Add($"{ipStr}:{pub.GetInt32()}->{priv}/{type}");
                        }
                        else if (priv > 0)
                        {
                            portList.Add($"{priv}/{type}");
                        }
                    }
                }
                rows.Add(new { name = cname, image = img, ports = string.Join(", ", portList) });
            }
        }
        catch { /* ignore if docker socket unavailable */ }
        return rows;
    }
}
