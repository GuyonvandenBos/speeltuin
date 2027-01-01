// Startprogramma voor de ETS2-kaart: start server.js met Node.js in dit venster. Meer doet het niet.
// Maken: %WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /out:ETS2-kaart.exe /win32icon:icon.ico start.cs
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Reflection;

[assembly: AssemblyTitle("ETS2-kaart")]
[assembly: AssemblyProduct("ETS2-kaart")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Start {
    static int Main(string[] args) {
        string map = AppDomain.CurrentDomain.BaseDirectory;
        Console.Title = "ETS2-kaart";
        if (!File.Exists(Path.Combine(map, "server.js"))) return Fout("server.js ontbreekt. Laat dit programma in de map ets2-kaart staan.");
        string opties = "server.js";
        foreach (string a in args) opties += " \"" + a.Replace("\"", "") + "\"";
        try {
            ProcessStartInfo info = new ProcessStartInfo("node", opties);
            info.WorkingDirectory = map;
            info.UseShellExecute = false;
            using (Process p = Process.Start(info)) {
                p.WaitForExit();
                return p.ExitCode == 0 ? 0 : Fout("De kaart is gestopt door een fout.");
            }
        } catch (Win32Exception) {
            return Fout("Node.js ontbreekt. Installeer het via https://nodejs.org en probeer het opnieuw.");
        }
    }
    static int Fout(string tekst) {
        Console.WriteLine(tekst);
        if (!Console.IsInputRedirected) { Console.WriteLine("Druk op een toets om te sluiten."); Console.ReadKey(true); }
        return 1;
    }
}
