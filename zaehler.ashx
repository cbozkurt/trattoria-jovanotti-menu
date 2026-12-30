<%@ WebHandler Language="C#" Class="Zaehler" %>
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Threading;
using System.Web;

// Counts page openings per day. No cookies, no IP addresses, nothing about the guest is stored.
// App_Data/jovanotti-zaehler/2026-12-30.menu grows by one byte per opening; its size is the count.
public class Zaehler : IHttpHandler
{
    static readonly string[] Seiten = { "menu", "ciao" };
    static readonly string[] Erlaubt = { "https://speiseklick.com", "https://www.speiseklick.com", "https://cbozkurt.github.io" };
    static readonly string[] Bots = { "bot", "crawl", "spider", "preview", "headless", "lighthouse", "facebookexternalhit", "whatsapp" };
    const long MaxProTag = 100000;

    public bool IsReusable { get { return true; } }

    public void ProcessRequest(HttpContext c)
    {
        c.Response.TrySkipIisCustomErrors = true;
        c.Response.Cache.SetCacheability(HttpCacheability.NoCache);
        c.Response.Cache.SetNoStore();
        c.Response.ContentType = "application/json";
        string origin = c.Request.Headers["Origin"] ?? "";
        bool ok = Array.IndexOf(Erlaubt, origin) >= 0 || c.Request.IsLocal;
        if (ok && origin != "") { c.Response.AppendHeader("Access-Control-Allow-Origin", origin); c.Response.AppendHeader("Vary", "Origin"); }

        if (c.Request.HttpMethod == "POST") Zaehlen(c, ok);
        else if (c.Request.HttpMethod == "GET") Lesen(c);
        else c.Response.StatusCode = 405;
    }

    static void Zaehlen(HttpContext c, bool ok)
    {
        string seite = c.Request.QueryString["s"] ?? "";
        if (!ok || Array.IndexOf(Seiten, seite) < 0) { c.Response.StatusCode = 403; return; }
        string ua = (c.Request.UserAgent ?? "").ToLowerInvariant();
        if (ua == "") { c.Response.StatusCode = 204; return; }
        foreach (string b in Bots) if (ua.Contains(b)) { c.Response.StatusCode = 204; return; }

        string name = Heute() + "." + seite, fehler = "";
        foreach (string ordner in Ordner(c))
        {
            try
            {
                Directory.CreateDirectory(ordner);
                Anhaengen(Path.Combine(ordner, name));
                c.Response.StatusCode = 204;
                return;
            }
            catch (Exception e) { fehler += e.GetType().Name + " "; }
        }
        c.Response.StatusCode = 500;
        c.Response.Write("{\"error\":\"" + fehler.Trim() + "\"}");
    }

    static void Anhaengen(string datei)
    {
        for (int i = 0; ; i++)
        {
            try
            {
                using (FileStream f = new FileStream(datei, FileMode.Append, FileAccess.Write, FileShare.None))
                    if (f.Length < MaxProTag) f.WriteByte((byte)'1');
                return;
            }
            catch (IOException) { if (i >= 60) throw; Thread.Sleep(5 + i); }
        }
    }

    static void Lesen(HttpContext c)
    {
        SortedDictionary<string, long[]> tage = new SortedDictionary<string, long[]>(StringComparer.Ordinal);
        foreach (string ordner in Ordner(c))
        {
            if (!Directory.Exists(ordner)) continue;
            foreach (string datei in Directory.GetFiles(ordner))
            {
                string tag = Path.GetFileNameWithoutExtension(datei);
                int s = Array.IndexOf(Seiten, Path.GetExtension(datei).TrimStart('.'));
                DateTime d;
                if (s < 0 || !DateTime.TryParseExact(tag, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out d)) continue;
                if (!tage.ContainsKey(tag)) tage[tag] = new long[Seiten.Length];
                tage[tag][s] += new FileInfo(datei).Length;
            }
        }
        StringBuilder o = new StringBuilder("{\"today\":\"" + Heute() + "\",\"days\":{");
        bool erster = true;
        foreach (KeyValuePair<string, long[]> t in tage)
        {
            if (!erster) o.Append(',');
            erster = false;
            o.Append("\"" + t.Key + "\":{\"menu\":" + t.Value[0] + ",\"ciao\":" + t.Value[1] + "}");
        }
        c.Response.Write(o.Append("}}").ToString());
    }

    // The first folder that can be written is used; reading adds up both.
    static List<string> Ordner(HttpContext c)
    {
        List<string> l = new List<string>();
        l.Add(Path.Combine(c.Server.MapPath("~/App_Data"), "jovanotti-zaehler"));
        string hier = Path.Combine(Path.GetDirectoryName(c.Request.PhysicalPath), "App_Data", "jovanotti-zaehler");
        if (!string.Equals(hier, l[0], StringComparison.OrdinalIgnoreCase)) l.Add(hier);
        return l;
    }

    static string Heute()
    {
        DateTime d = DateTime.UtcNow;
        foreach (string z in new string[] { "W. Europe Standard Time", "Europe/Vienna" })
        {
            try { d = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, TimeZoneInfo.FindSystemTimeZoneById(z)); break; }
            catch (Exception) { }
        }
        return d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }
}
