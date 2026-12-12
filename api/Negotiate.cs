using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Web;
using Azure.Messaging.WebPubSub;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;

namespace AdventShowdown.Api;

/// <summary>
/// GET /api/join?role=tv|host|player&amp;game=ABC123&amp;key=...
/// Returns a short-lived Web PubSub client URL whose token only allows the groups
/// that this role needs for this one game.
///
///   g-{code}     public game state   TV sends; everyone joins
///   g-{code}-in  buzzes and sync     phones send; only the TV joins
///   g-{code}-h   host remote         TV and host join and send
///
/// The TV gets a new game code plus a host key (an HMAC of the code). Only someone
/// holding that key, from the host QR code on the TV, can join the host group.
/// </summary>
public class Negotiate
{
    private const string Hub = "showdown";
    private const string Alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    // A game code is 6 characters, A–Z or 0–9
    private static bool ValidCode(string code) =>
        code.Length == 6 && code.All(c => c is >= 'A' and <= 'Z' or >= '0' and <= '9');

    [Function("join")]
    public async Task<HttpResponseData> Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "join")] HttpRequestData req)
    {
        try { return await Handle(req); }
        catch (Exception ex)
        {
            // Report what went wrong (type and message only; no settings values are in these messages).
            // ?debug=1 returns it with status 200 so diagnostic tools can read it.
            var debug = HttpUtility.ParseQueryString(req.Url.Query)["debug"] == "1";
            var where = ex.StackTrace?.Split('\n').FirstOrDefault(l => l.Contains("AdventShowdown"))?.Trim() ?? "";
            return await Error(req, debug ? HttpStatusCode.OK : HttpStatusCode.InternalServerError,
                "Join failed: " + ex.GetType().Name + ": " + ex.Message + (debug ? " @ " + where : ""));
        }
    }

    private async Task<HttpResponseData> Handle(HttpRequestData req)
    {
        var query = HttpUtility.ParseQueryString(req.Url.Query);
        var role = (query["role"] ?? "").ToLowerInvariant();
        // The game code travels as "game": Azure Functions reserves "code" for its own function keys.
        var code = (query["game"] ?? "").ToUpperInvariant();
        var key = query["key"] ?? "";

        var connectionString = Environment.GetEnvironmentVariable("WebPubSubConnectionString");
        var secret = Environment.GetEnvironmentVariable("HostKeySecret");
        if (string.IsNullOrEmpty(connectionString) || string.IsNullOrEmpty(secret))
            return await Error(req, HttpStatusCode.InternalServerError, "Server is missing its settings.");

        switch (role)
        {
            case "tv":
                if (code.Length == 0)
                    code = NewCode();
                else if (!ValidCode(code) || !KeyMatches(code, key, secret))
                    return await Error(req, HttpStatusCode.Forbidden, "Unknown game.");
                break;
            case "host":
                if (!ValidCode(code) || !KeyMatches(code, key, secret))
                    return await Error(req, HttpStatusCode.Forbidden, "Host link not valid.");
                break;
            case "player":
                if (!ValidCode(code))
                    return await Error(req, HttpStatusCode.BadRequest, "Game codes have 6 characters.");
                break;
            default:
                return await Error(req, HttpStatusCode.BadRequest, "Unknown role.");
        }

        var g = "g-" + code.ToLowerInvariant();
        var (pub, inbox, host) = (g, g + "-in", g + "-h");
        var roles = role switch
        {
            "tv" => new[] { Join(pub), Send(pub), Join(inbox), Join(host), Send(host) },
            "host" => new[] { Join(pub), Join(host), Send(host), Send(inbox) },
            _ => new[] { Join(pub), Send(inbox) }
        };

        var userId = role + "-" + Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant();
        Uri url;
        try
        {
            var client = new WebPubSubServiceClient(connectionString, Hub);
            url = await client.GetClientAccessUriAsync(
                expiresAfter: TimeSpan.FromHours(12),
                userId: userId,
                roles: roles);
        }
        catch (Exception ex)
        {
            // Usually a mistyped WebPubSubConnectionString. Report the kind of problem, never the value.
            return await Error(req, HttpStatusCode.InternalServerError,
                "Couldn't use WebPubSubConnectionString (" + ex.GetType().Name + "). Check it's the full connection string from Web PubSub → Keys.");
        }

        var res = req.CreateResponse(HttpStatusCode.OK);
        res.Headers.Add("Cache-Control", "no-store");
        await res.WriteAsJsonAsync(new
        {
            url = url.AbsoluteUri,
            code,
            key = role == "tv" ? HostKey(code, secret) : null,
            userId
        });
        return res;
    }

    private static string Join(string group) => $"webpubsub.joinLeaveGroup.{group}";
    private static string Send(string group) => $"webpubsub.sendToGroup.{group}";

    private static string NewCode() =>
        string.Concat(Enumerable.Range(0, 6).Select(_ => Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)]));

    private static string HostKey(string code, string secret)
    {
        using var h = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        return Convert.ToHexString(h.ComputeHash(Encoding.UTF8.GetBytes(code)))[..16].ToLowerInvariant();
    }

    private static bool KeyMatches(string code, string key, string secret) =>
        key.Length == 16 &&
        CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(HostKey(code, secret)),
            Encoding.ASCII.GetBytes(key.ToLowerInvariant()));

    private static async Task<HttpResponseData> Error(HttpRequestData req, HttpStatusCode status, string message)
    {
        var res = req.CreateResponse();
        await res.WriteAsJsonAsync(new { error = message });
        res.StatusCode = status;   // WriteAsJsonAsync sets 200, so set the real status afterwards
        return res;
    }
}
