# listen.ps1 <folder> [-Speak "Microsoft David Desktop"] - asks the Windows speech recogniser to pick
# each word sung by clarity.js from its list of 30. With -Speak, an ordinary Windows voice says the
# words into the folder first, as a yardstick; that replaces the sung files.
param([string]$Dir, [string]$Speak)
$src = @'
using System; using System.Collections.Generic; using System.IO; using System.Linq; using System.Speech.Recognition; using System.Speech.Synthesis; using System.Speech.AudioFormat;
public static class Listener {
  public static string Run(string dir, string speak) {
    var items = File.ReadAllLines(Path.Combine(dir, "list.txt")).Where(l => l.Contains("|")).Select(l => l.Split('|')).ToList(); var sb = new System.Text.StringBuilder();
    if (!string.IsNullOrEmpty(speak)) using (var tts = new SpeechSynthesizer()) { tts.SelectVoice(speak); foreach (var it in items) { tts.SetOutputToWaveFile(Path.Combine(dir, it[2]), new SpeechAudioFormatInfo(16000, AudioBitsPerSample.Sixteen, AudioChannel.Mono)); tts.Speak(it[1]); tts.SetOutputToNull(); } }
    int all = 0, right = 0;
    using (var rec = new SpeechRecognitionEngine(new System.Globalization.CultureInfo("en-US"))) {
      string heard = ""; rec.SpeechRecognitionRejected += (o, e) => { if (e.Result.Alternates.Count > 0) heard = e.Result.Alternates[0].Text; };
      foreach (var g in items.GroupBy(i => i[0])) {
        rec.UnloadAllGrammars(); rec.LoadGrammar(new Grammar(new GrammarBuilder(new Choices(g.Select(i => i[1]).Distinct().ToArray())) { Culture = new System.Globalization.CultureInfo("en-US") }));
        int ok = 0; var wrong = new List<string>();
        foreach (var it in g) { heard = ""; rec.SetInputToWaveFile(Path.Combine(dir, it[2])); var r = rec.Recognize(); if (r != null) heard = r.Text; rec.SetInputToNull(); if (heard == it[1]) ok++; else wrong.Add(it[1] + ">" + (heard == "" ? "?" : heard)); }
        all += g.Count(); right += ok; sb.AppendLine(string.Format("  {0,-5} {1,2}/{2,-2}  {3}", g.Key, ok, g.Count(), string.Join(" ", wrong)));
      }
    }
    return string.Format("{0}: {1}/{2} = {3:0}%\n", Path.GetFileName(dir), right, all, 100.0 * right / all) + sb;
  }
}
'@
Add-Type -TypeDefinition $src -ReferencedAssemblies System.Speech, System.Core
[Listener]::Run((Resolve-Path $Dir).Path, $Speak)
