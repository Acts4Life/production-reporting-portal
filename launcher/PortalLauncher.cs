using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

// Small Windows launcher. The server and reports remain on the network VM.
class PortalLauncher {
    [STAThread]
    static void Main() {
        try {
            string config = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "portal-url.txt");
            string url = File.ReadAllText(config).Trim();
            Uri address;
            if (!Uri.TryCreate(url, UriKind.Absolute, out address) ||
                (address.Scheme != "http" && address.Scheme != "https") ||
                !String.IsNullOrEmpty(address.UserInfo) || url.Contains("\"") || url.Contains("\r") || url.Contains("\n"))
                throw new Exception("Set portal-url.txt to the portal's http:// or https:// address.");
            string edge = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe");
            if (!File.Exists(edge)) edge = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe");
            if (File.Exists(edge)) Process.Start(new ProcessStartInfo(edge, "--app=\"" + address.AbsoluteUri + "\"") { UseShellExecute = true });
            else Process.Start(new ProcessStartInfo(address.AbsoluteUri) { UseShellExecute = true });
        } catch (Exception error) {
            MessageBox.Show(error.Message + "\n\nKeep ProductionReporting.exe and portal-url.txt together.", "Production Reporting Portal", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }
}
