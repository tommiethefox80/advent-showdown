using System.Net;
using System.Text.Json;
using System.Web;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;

namespace AdventShowdown.Api;

/// <summary>
/// Small proxy to Deezer's public API, so the browser doesn't depend on Deezer's CORS settings.
///   GET /api/deezer/search?q=wham last christmas   → up to 15 matching tracks
///   GET /api/deezer/track/{id}                      → one track with its year and a fresh preview URL
/// Deezer only gives 30-second previews. Preview URLs expire, so the TV asks for a fresh one
/// each time it plays a song. Used for a private, non-commercial family game, with
/// "Song previews from Deezer" shown in the game.
/// </summary>
public class Deezer
{
    private static readonly HttpClient Http = new()
    {
        BaseAddress = new Uri("https://api.deezer.com/"),
        Timeout = TimeSpan.FromSeconds(10)
    };

    [Function("deezerSearch")]
    public async Task<HttpResponseData> Search(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "deezer/search")] HttpRequestData req)
    {
        var q = (HttpUtility.ParseQueryString(req.Url.Query)["q"] ?? "").Trim();
        if (q.Length is < 2 or > 100)
            return await Json(req, new { error = "Search for 2 to 100 characters." }, HttpStatusCode.BadRequest);

        using var doc = await Get("search?limit=15&q=" + Uri.EscapeDataString(q));
        if (doc is null) return await Json(req, new { error = "Deezer didn't answer." }, HttpStatusCode.BadGateway);

        var results = new List<object>();
        if (doc.RootElement.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Array)
        {
            foreach (var t in data.EnumerateArray())
            {
                var preview = Str(t, "preview");
                if (preview.Length == 0) continue;   // nothing to play
                results.Add(new
                {
                    id = t.GetProperty("id").GetInt64(),
                    title = Str(t, "title"),
                    artist = t.TryGetProperty("artist", out var a) ? Str(a, "name") : "",
                    album = t.TryGetProperty("album", out var al) ? Str(al, "title") : "",
                    preview
                });
            }
        }
        return await Json(req, new { results });
    }

    [Function("deezerTrack")]
    public async Task<HttpResponseData> Track(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "deezer/track/{id:long}")] HttpRequestData req,
        long id)
    {
        using var doc = await Get("track/" + id);
        if (doc is null || doc.RootElement.TryGetProperty("error", out _))
            return await Json(req, new { error = "Track not found." }, HttpStatusCode.NotFound);

        var t = doc.RootElement;
        var date = Str(t, "release_date");
        return await Json(req, new
        {
            id,
            title = Str(t, "title"),
            artist = t.TryGetProperty("artist", out var a) ? Str(a, "name") : "",
            album = t.TryGetProperty("album", out var al) ? Str(al, "title") : "",
            year = date.Length >= 4 && int.TryParse(date[..4], out var y) && y > 1900 ? y : (int?)null,
            preview = Str(t, "preview")
        });
    }

    private static async Task<JsonDocument?> Get(string path)
    {
        try
        {
            using var res = await Http.GetAsync(path);
            if (!res.IsSuccessStatusCode) return null;
            return JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        }
        catch (Exception) { return null; }
    }

    private static string Str(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";

    private static async Task<HttpResponseData> Json(HttpRequestData req, object body, HttpStatusCode status = HttpStatusCode.OK)
    {
        var res = req.CreateResponse();
        res.Headers.Add("Cache-Control", "no-store");
        await res.WriteAsJsonAsync(body);
        res.StatusCode = status;   // WriteAsJsonAsync sets 200, so set the real status afterwards
        return res;
    }
}
