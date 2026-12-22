using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using BumperWars.Server;
using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<Rooms>();
if (string.IsNullOrEmpty(builder.Configuration["urls"])) builder.WebHost.UseUrls("http://0.0.0.0:8080");

var app = builder.Build();
var root = app.Configuration["GameRoot"] ?? FindGameRoot();
var publicUrl = app.Configuration["PublicUrl"] is { Length: > 0 } url ? url.TrimEnd('/') : null;
var inContainer = app.Configuration.GetValue<bool>("DOTNET_RUNNING_IN_CONTAINER");
var allowedOrigins = app.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? [];

app.UseWebSockets();

// Наружу отдаётся только игра: рядом лежат .git, тесты и исходники сервера.
foreach (var folder in new[] { "css", "js" })
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(Path.Combine(root, folder)),
        RequestPath = "/" + folder,
        // Иначе телефон после обновления игры возьмёт из кэша часть старых модулей.
        OnPrepareResponse = c => c.Context.Response.Headers.CacheControl = "no-cache",
    });
}
app.MapGet("/", (HttpContext c) => Page(c, "index.html"));
app.MapGet("/index.html", (HttpContext c) => Page(c, "index.html"));
app.MapGet("/p", (HttpContext c) => Page(c, "pad.html")); // короткий адрес — крупнее клетки QR

app.MapGet("/api/info", (HttpContext c) => new { joinBase = JoinBase(c) });

app.Map("/ws", async (HttpContext context, Rooms rooms, IHostApplicationLifetime life) =>
{
    if (!context.WebSockets.IsWebSocketRequest || !OriginAllowed(context.Request))
    {
        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        return;
    }
    using var socket = await context.WebSockets.AcceptWebSocketAsync();
    if (context.Request.Query["role"] == "host") await RunHostAsync(socket, rooms, life.ApplicationStopping);
    else await RunPeerAsync(socket, rooms.Find(context.Request.Query["room"]), life.ApplicationStopping);
});

app.Lifetime.ApplicationStarted.Register(() =>
{
    var port = new Uri(app.Urls.First()).Port;
    var phones = publicUrl ?? (inContainer ? "http://<адрес компьютера в Wi-Fi>:8080" : $"http://{LanAddress()}:{port}");
    app.Logger.LogInformation("Игра: http://localhost:{Port}  Для телефонов в этой сети: {Phones}", port, phones);
});
app.Run();

static async Task RunHostAsync(System.Net.WebSockets.WebSocket socket, Rooms rooms, CancellationToken shutdown)
{
    var connection = new Connection(socket, new Limits(MaxMessageBytes: 4096, MaxMessagesPerSecond: 1000));
    var room = rooms.Create(connection);
    if (room is null) connection.Close(CloseCodes.RoomFull);
    else connection.Send($"room:{room.Code}");
    try { await connection.RunAsync(message => room?.FromHost(message), shutdown); }
    finally { if (room is not null) rooms.Remove(room); }
}

static async Task RunPeerAsync(System.Net.WebSockets.WebSocket socket, Room? room, CancellationToken shutdown)
{
    var connection = new Connection(socket, new Limits(MaxMessageBytes: 256, MaxMessagesPerSecond: 90));
    var (id, refused) = room?.Join(connection) ?? (0, CloseCodes.RoomGone);
    if (refused is { } code) connection.Close(code);
    try { await connection.RunAsync(message => { if (id > 0) room!.FromPeer(id, message); }, shutdown); }
    finally { if (id > 0) room!.Leave(id); }
}

IResult Page(HttpContext context, string file)
{
    context.Response.Headers.CacheControl = "no-cache";
    return Results.File(Path.Combine(root, file), "text/html; charset=utf-8");
}

// Чужой сайт, открытый в том же браузере, не должен подключаться к комнатам: браузер всегда честно пишет Origin.
bool OriginAllowed(HttpRequest request)
{
    var origin = request.Headers.Origin.ToString();
    return allowedOrigins.Contains(origin) || (Uri.TryCreate(origin, UriKind.Absolute, out var uri) && uri.Authority == request.Host.Value);
}

string? JoinBase(HttpContext context)
{
    if (publicUrl is not null) return publicUrl;
    var host = context.Request.Host;
    // localhost на телефоне — это сам телефон, ему нужен адрес компьютера в сети.
    var local = host.Host is "localhost" or "127.0.0.1";
    // В контейнере виден только его внутренний адрес: лучше без QR, чем QR в никуда.
    if (local && inContainer) return null;
    return $"{context.Request.Scheme}://{(local ? $"{LanAddress()}:{host.Port ?? 80}" : host.Value)}";
}

static IPAddress LanAddress() =>
    NetworkInterface.GetAllNetworkInterfaces()
        .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
        .Select(n => n.GetIPProperties())
        .Where(p => p.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork)) // у VPN и виртуальных сетей шлюза обычно нет
        .SelectMany(p => p.UnicastAddresses)
        .Select(a => a.Address)
        .FirstOrDefault(a => a.AddressFamily == AddressFamily.InterNetwork) ?? IPAddress.Loopback;

static string FindGameRoot()
{
    for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        if (File.Exists(Path.Combine(dir.FullName, "pad.html"))) return dir.FullName;
    throw new InvalidOperationException("Не найдена папка игры. Укажи её: --GameRoot <путь>");
}
