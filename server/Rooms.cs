using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace BumperWars.Server;

/// <summary>
/// Комната пересылает сообщения и не знает их смысла: правила игры живут в браузере хоста.
/// Хосту приходит «+id», «-id» и «id:текст», от него — «id:текст» нужному участнику.
/// </summary>
public sealed class Room(string code, Connection host)
{
    private const int MaxPeers = 12;
    private readonly Dictionary<int, Connection> _peers = [];
    private readonly object _gate = new();
    private int _nextId;
    private bool _closed;

    public string Code => code;

    /// <returns>id участника или код закрытия, если войти нельзя</returns>
    public (int Id, int? Refused) Join(Connection peer)
    {
        lock (_gate)
        {
            if (_closed) return (0, CloseCodes.RoomGone);
            if (_peers.Count >= MaxPeers) return (0, CloseCodes.RoomFull);
            var id = ++_nextId;
            _peers.Add(id, peer);
            host.Send($"+{id}");
            return (id, null);
        }
    }

    public void Leave(int id)
    {
        lock (_gate)
        {
            if (_peers.Remove(id)) host.Send($"-{id}");
        }
    }

    public void FromPeer(int id, string message) => host.Send($"{id}:{message}");

    public void FromHost(string message)
    {
        var colon = message.IndexOf(':');
        if (colon < 1 || !int.TryParse(message.AsSpan(0, colon), out var id)) return;
        Connection? peer;
        lock (_gate) _peers.TryGetValue(id, out peer);
        peer?.Send(message[(colon + 1)..]);
    }

    public void Close()
    {
        lock (_gate)
        {
            _closed = true;
            foreach (var peer in _peers.Values) peer.Close(CloseCodes.RoomGone);
            _peers.Clear();
        }
    }
}

public sealed class Rooms
{
    private const int MaxRooms = 200;
    // Без похожих знаков 0/O, 1/I/L: код набирают руками.
    private const string Alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    private readonly ConcurrentDictionary<string, Room> _rooms = new();

    public Room? Create(Connection host)
    {
        if (_rooms.Count >= MaxRooms) return null;
        while (true)
        {
            var room = new Room(RandomNumberGenerator.GetString(Alphabet, 5), host);
            if (_rooms.TryAdd(room.Code, room)) return room;
        }
    }

    public Room? Find(string? code) => code is not null && _rooms.TryGetValue(code.ToUpperInvariant(), out var room) ? room : null;

    public void Remove(Room room)
    {
        _rooms.TryRemove(room.Code, out _);
        room.Close();
    }
}
