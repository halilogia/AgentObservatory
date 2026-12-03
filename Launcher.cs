using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;

class Launcher
{
    static int Main(string[] args)
    {
        string root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        string script = Path.Combine(root, "bin", "observatory.js");
        if (!File.Exists(script))
        {
            return 1;
        }

        string extra = args.Length > 0 ? " " + string.Join(" ", args) : " tree";
        string wtArgs = "-d \"" + root + "\" --title \"Agent Observatory\" node \"" + script + "\"" + extra;

        try
        {
            ProcessStartInfo psi = new ProcessStartInfo("wt.exe", wtArgs);
            psi.WorkingDirectory = root;
            psi.UseShellExecute = true;
            Process.Start(psi);
            return 0;
        }
        catch (Win32Exception)
        {
            ProcessStartInfo fallback = new ProcessStartInfo("cmd.exe", "/k node \"" + script + "\"" + extra);
            fallback.WorkingDirectory = root;
            fallback.UseShellExecute = true;
            Process.Start(fallback);
            return 0;
        }
    }
}
