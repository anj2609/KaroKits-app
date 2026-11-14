// Builds a Unity project to WebGL in a form the hub can serve, then exits.
// Used as a games.json build step:
//
//   "build": [["dart", "{hub}/tool/unity_webgl_build.dart", "Build/GameHubWebGL"]]
//
// Run from the Unity project folder (sync_games.dart does this). It adds a
// small Assets/GameHub/ folder to that checkout (never to the game's repo):
//   - Editor/GameHubWebGLBuild.cs  batch-mode build entry point. Forces
//     uncompressed output: Brotli/gzip builds need Content-Encoding headers,
//     and the hub zips the build anyway.
//   - GameHubBridge.cs + Plugins/WebGL/GameHub.jslib  route Application.Quit()
//     to GameHub.exit(), so a game's own Quit button returns to the hub.
//
// The Unity editor is found from UNITY_EDITOR (path to Unity.exe), else from
// standard and Unity Hub install folders, preferring the project's exact
// version and falling back to the newest editor with the same major.minor.
import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

Future<void> main(List<String> args) async {
  final project = Directory.current.path;
  final output = p.absolute(project, args.isEmpty ? 'Build/GameHubWebGL' : args.first);

  final versionFile = File(p.join(project, 'ProjectSettings', 'ProjectVersion.txt'));
  if (!versionFile.existsSync()) _fail('$project is not a Unity project');
  final version = RegExp(r'm_EditorVersion:\s*(\S+)')
      .firstMatch(versionFile.readAsStringSync())!
      .group(1)!;

  final unity = _findEditor(version);
  stdout.writeln('Unity project $version, building with $unity');
  _ensureWebGLModule(unity);
  _writeHubFiles(project);

  final log = p.join(project, 'Logs', 'gamehub-webgl-build.log');
  Directory(p.dirname(log)).createSync(recursive: true);
  stdout.writeln('Building WebGL -> $output  (log: $log; first import can take several minutes)');
  final proc = await Process.start(unity, [
    '-batchmode', '-nographics', '-quit',
    '-projectPath', project,
    '-buildTarget', 'WebGL',
    // Burst's editor JIT writes unsigned DLLs to Library/BurstCache, which
    // Windows Smart App Control blocks (with a popup per DLL). The editor
    // doesn't need them to produce a WebGL player.
    '-burst-disable-compilation',
    '-executeMethod', 'GameHubWebGLBuild.Build',
    '-hubOutput', output,
    '-logFile', log,
  ]);
  proc.stdout.drain<void>();
  proc.stderr.drain<void>();
  final code = await proc.exitCode;
  if (code != 0 || !File(p.join(output, 'index.html')).existsSync()) {
    final tail = File(log).existsSync()
        ? File(log).readAsLinesSync().where((l) => l.contains('error') || l.contains('Error')).take(20).join('\n')
        : '';
    _fail('Unity build failed (exit $code). See $log\n$tail');
  }
  stdout.writeln('WebGL build ready.');
}

String _findEditor(String version) {
  final env = Platform.environment['UNITY_EDITOR'];
  if (env != null && env.isNotEmpty) {
    if (!File(env).existsSync()) _fail('UNITY_EDITOR=$env does not exist');
    return env;
  }

  final exe = Platform.isWindows
      ? p.join('Editor', 'Unity.exe')
      : Platform.isMacOS ? p.join('Unity.app', 'Contents', 'MacOS', 'Unity') : p.join('Editor', 'Unity');
  final roots = <String>{
    if (Platform.isWindows) ...[r'C:\Program Files\Unity\Hub\Editor', r'D:\Unity\Editors', r'C:\Unity\Editors'],
    if (Platform.isMacOS) '/Applications/Unity/Hub/Editor',
    if (Platform.isLinux) p.join(Platform.environment['HOME'] ?? '', 'Unity', 'Hub', 'Editor'),
  };
  // Unity Hub's custom install location.
  final appData = Platform.environment['APPDATA'];
  if (appData != null) {
    final f = File(p.join(appData, 'UnityHub', 'secondaryInstallPath.json'));
    if (f.existsSync()) {
      try {
        final v = jsonDecode(f.readAsStringSync());
        if (v is String && v.isNotEmpty) roots.add(v);
      } catch (_) {}
    }
  }

  final found = <String, String>{};
  for (final root in roots) {
    final dir = Directory(root);
    if (!dir.existsSync()) continue;
    for (final v in dir.listSync().whereType<Directory>()) {
      final path = p.join(v.path, exe);
      if (File(path).existsSync()) found[p.basename(v.path)] = path;
    }
  }
  if (found.containsKey(version)) return found[version]!;

  final minor = version.split('.').take(2).join('.');
  final compatible = found.keys.where((v) => v.startsWith('$minor.')).toList()..sort();
  if (compatible.isNotEmpty) {
    stdout.writeln('Unity $version not installed; using ${compatible.last} (same $minor line).');
    return found[compatible.last]!;
  }
  _fail('No Unity $minor.x editor found (looked in ${roots.join(', ')}). '
      'Install one with WebGL Build Support, or set UNITY_EDITOR.');
}

void _ensureWebGLModule(String unityExe) {
  final engines = Platform.isMacOS
      ? p.join(p.dirname(p.dirname(p.dirname(p.dirname(unityExe)))), 'PlaybackEngines')
      : p.join(p.dirname(unityExe), 'Data', 'PlaybackEngines');
  if (!Directory(p.join(engines, 'WebGLSupport')).existsSync()) {
    _fail('This Unity editor has no WebGL Build Support module. Add it in Unity Hub.');
  }
}

void _writeHubFiles(String project) {
  final root = p.join(project, 'Assets', 'GameHub');
  void write(String rel, String content) {
    final f = File(p.join(root, rel));
    f.createSync(recursive: true);
    f.writeAsStringSync(content);
  }

  write('README.txt', 'Generated by Game Hub (tool/unity_webgl_build.dart). Safe to delete.\n');
  write('Editor/GameHubWebGLBuild.cs', _buildScript);
  write('GameHubBridge.cs', _bridgeScript);
  write('Plugins/WebGL/GameHub.jslib', _jslib);
}

Never _fail(String msg) {
  stderr.writeln('error: $msg');
  exit(1);
}

const _buildScript = r'''
// Generated by Game Hub. Batch-mode WebGL build used by tool/unity_webgl_build.dart.
using System;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;

public static class GameHubWebGLBuild
{
    public static void Build()
    {
        var args = Environment.GetCommandLineArgs();
        var i = Array.IndexOf(args, "-hubOutput");
        if (i < 0 || i + 1 >= args.Length) throw new ArgumentException("-hubOutput <dir> is required");
        var output = args[i + 1];

        // Served by a plain static server inside the app: no Content-Encoding,
        // so the build must not be pre-compressed.
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
        PlayerSettings.WebGL.decompressionFallback = false;
        PlayerSettings.WebGL.dataCaching = true;

        var scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
        if (scenes.Length == 0) throw new InvalidOperationException("No enabled scenes in Build Settings");

        var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
        {
            scenes = scenes,
            locationPathName = output,
            target = BuildTarget.WebGL,
            options = BuildOptions.None,
        });
        if (report.summary.result != BuildResult.Succeeded)
        {
            UnityEngine.Debug.LogError("GameHub WebGL build failed: " + report.summary.result);
            EditorApplication.Exit(1);
        }
    }
}
''';

const _bridgeScript = r'''
// Generated by Game Hub. Application.Quit() does nothing in a browser; inside
// the hub it should return to the game list instead.
#if UNITY_WEBGL && !UNITY_EDITOR
using System.Runtime.InteropServices;
using UnityEngine;

static class GameHubBridge
{
    [DllImport("__Internal")] static extern void GameHubExit();

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Init()
    {
        Application.wantsToQuit += () => { GameHubExit(); return false; };
    }
}
#endif
''';

const _jslib = r'''
// Generated by Game Hub.
mergeInto(LibraryManager.library, {
  GameHubExit: function () {
    if (window.GameHub) window.GameHub.exit();
  },
});
''';
