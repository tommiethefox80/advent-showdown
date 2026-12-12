using System.Net;
using Azure.Messaging.WebPubSub;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;

namespace AdventShowdown.Api;

/// <summary>
/// GET /api/health: says whether the API's settings are present and usable.
/// Never shows the settings' values.
/// </summary>
public class Health
{
    [Function("health")]
    public async Task<HttpResponseData> Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "health")] HttpRequestData req)
    {
        var cs = Environment.GetEnvironmentVariable("WebPubSubConnectionString");
        var secret = Environment.GetEnvironmentVariable("HostKeySecret");
        string pubsub;
        if (string.IsNullOrWhiteSpace(cs)) pubsub = "missing";
        else
        {
            try
            {
                var client = new WebPubSubServiceClient(cs, "showdown");
                var uri = await client.GetClientAccessUriAsync(expiresAfter: TimeSpan.FromMinutes(1));
                pubsub = "ok (" + uri.Host + ")";
            }
            catch (Exception ex) { pubsub = "not usable: " + ex.GetType().Name; }
        }
        var res = req.CreateResponse(HttpStatusCode.OK);
        res.Headers.Add("Cache-Control", "no-store");
        await res.WriteAsJsonAsync(new
        {
            api = "running",
            dotnet = Environment.Version.ToString(),
            WebPubSubConnectionString = pubsub,
            HostKeySecret = string.IsNullOrWhiteSpace(secret) ? "missing" : "set"
        });
        return res;
    }
}
