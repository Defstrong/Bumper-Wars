using System.Net.WebSockets;
using System.Text;
using System.Threading.Channels;

namespace BumperWars.Server;

public sealed record Limits(int MaxMessageBytes, int MaxMessagesPerSecond);

/// <summary>Одно WebSocket-соединение: читает один поток, пишет другой.</summary>
public sealed class Connection(WebSocket socket, Limits limits)
{
    private static readonly TimeSpan IdleTimeout = TimeSpan.FromSeconds(10);

    // WebSocket разрешает только одну отправку одновременно, а пишут сюда разные соединения, поэтому очередь.
    private readonly Channel<string> _outbox = Channel.CreateBounded<string>(new BoundedChannelOptions(256) { SingleReader = true });
    private volatile int _closeCode = (int)WebSocketCloseStatus.NormalClosure;

    public void Send(string message)
    {
        // Очередь полна — получатель не успевает. Копить дальше нельзя: память кончится у всех.
        if (!_outbox.Writer.TryWrite(message)) Close(CloseCodes.TooSlow);
    }

    public void Close(int code = (int)WebSocketCloseStatus.NormalClosure)
    {
        if (_outbox.Writer.TryComplete()) _closeCode = code;
    }

    public async Task RunAsync(Action<string> onMessage, CancellationToken shutdown)
    {
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(shutdown);
        var writing = WriteAsync(stop.Token);
        var reading = ReadAsync(onMessage, stop.Token);
        // Закончила любая сторона — соединение больше не нужно.
        var first = await Task.WhenAny(writing, reading);
        Close();
        if (first == reading) await Task.WhenAny(writing, Task.Delay(TimeSpan.FromSeconds(1), CancellationToken.None));
        await stop.CancelAsync();
        await Task.WhenAll(writing, reading);
    }

    private async Task WriteAsync(CancellationToken ct)
    {
        try
        {
            await foreach (var message in _outbox.Reader.ReadAllAsync(ct))
                await socket.SendAsync(Encoding.UTF8.GetBytes(message), WebSocketMessageType.Text, true, ct);
            if (socket.State is WebSocketState.Open or WebSocketState.CloseReceived)
                await socket.CloseOutputAsync((WebSocketCloseStatus)_closeCode, null, ct);
        }
        catch (Exception e) when (e is OperationCanceledException or WebSocketException) { }
    }

    private async Task ReadAsync(Action<string> onMessage, CancellationToken ct)
    {
        var buffer = new byte[limits.MaxMessageBytes];
        var (windowStart, count) = (Environment.TickCount64, 0);
        try
        {
            while (true)
            {
                // Телефон, потерявший Wi-Fi, не закрывает соединение сам. Живой клиент пишет чаще, чем раз в 10 секунд.
                using var idle = CancellationTokenSource.CreateLinkedTokenSource(ct);
                idle.CancelAfter(IdleTimeout);

                var length = 0;
                ValueWebSocketReceiveResult part;
                do
                {
                    if (length == buffer.Length) { Close((int)WebSocketCloseStatus.MessageTooBig); return; }
                    part = await socket.ReceiveAsync(buffer.AsMemory(length), idle.Token);
                    length += part.Count;
                } while (!part.EndOfMessage);

                if (part.MessageType != WebSocketMessageType.Text) return;

                var now = Environment.TickCount64;
                if (now - windowStart >= 1000) (windowStart, count) = (now, 0);
                if (++count > limits.MaxMessagesPerSecond) { Close((int)WebSocketCloseStatus.PolicyViolation); return; }

                if (length > 0) onMessage(Encoding.UTF8.GetString(buffer, 0, length));
            }
        }
        catch (Exception e) when (e is OperationCanceledException or WebSocketException) { }
    }
}

public static class CloseCodes
{
    public const int RoomFull = 4001;
    public const int TooSlow = 4003;
    public const int RoomGone = 4004;
}
