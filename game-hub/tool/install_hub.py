"""Put the Game Hub on a connected phone: pack every game (tool/sync_games.dart), build the hub and install it.

    python tool/install_hub.py              # over Wi-Fi: AdForge at this computer's network address (debug build)
    python tool/install_hub.py --usb        # through the USB cable: AdForge at 127.0.0.1 via adb reverse (release build)
    python tool/install_hub.py --no-sync    # skip packing the games (they are already up to date)
    python tool/install_hub.py --adforge http://192.168.1.20:8000   # a given AdForge address

Physical phones only: emulators are skipped. Uses the Flutter SDK as installed and never changes it.
Env: FLUTTER_BIN (default flutter), DART_BIN (default dart), ADB_BIN (default adb).
"""
from __future__ import annotations

import argparse
import os
import re
import socket
import subprocess
import sys
from pathlib import Path

HUB = Path(__file__).resolve().parents[1]
PACKAGE_FALLBACK = "com.gamehub.game_hub"
FLUTTER = os.getenv("FLUTTER_BIN", "flutter")
DART = os.getenv("DART_BIN", "dart")
ADB = os.getenv("ADB_BIN", "adb")


class Failed(RuntimeError):
    pass


def run(cmd: list[str], env: dict | None = None, timeout: int = 900) -> str:
    print(f"$ {' '.join(cmd)}", flush=True)
    shell = os.name == "nt" and cmd[0] in (FLUTTER, DART)  # flutter.bat / dart.bat need cmd.exe on Windows
    r = subprocess.run(cmd, cwd=HUB, env={**os.environ, **(env or {})}, capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=timeout, shell=shell)
    out = (r.stdout or "") + (r.stderr or "")
    print("\n".join(out.strip().splitlines()[-6:]), flush=True)
    if r.returncode != 0:
        why = [ln for ln in out.splitlines() if ln.startswith(("e: ", "error:", "Error:", "FAILURE", "* What went wrong"))
               or "Exception:" in ln][:8]  # Gradle hides the reason above its "BUILD FAILED" footer
        if why:
            print("why it failed:\n" + "\n".join(ln[:300] for ln in why), flush=True)
        raise Failed(f"{Path(cmd[0]).name} {cmd[1] if len(cmd) > 1 else ''} failed (exit {r.returncode})")
    return out


def build(args: list[str], env: dict) -> None:
    """flutter build, tried twice: Flutter's Kotlin build cache sometimes fails once and then works."""
    try:
        run([FLUTTER, *args], env=env)
    except Failed:
        print("the build failed once; trying again (this usually clears a stuck build cache)", flush=True)
        run([FLUTTER, *args], env=env)


def phones() -> list[str]:
    """Serials of connected, authorised physical devices (emulators left out)."""
    try:
        out = subprocess.run([ADB, "devices"], capture_output=True, text=True, timeout=20).stdout
    except (OSError, subprocess.TimeoutExpired):
        return []
    return [p[0] for p in (ln.split() for ln in out.splitlines()[1:])
            if len(p) >= 2 and p[1] == "device" and not p[0].startswith("emulator-")]


def lan_ip() -> str | None:
    """This computer's address on the network it uses to go out (its Wi-Fi or LAN address). Sends nothing."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 9))  # a reserved test address: picks the outgoing interface, no packet is sent
        ip = s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()
    return None if ip.startswith("127.") else ip


def package() -> str:
    for name in ("build.gradle.kts", "build.gradle"):
        p = HUB / "android" / "app" / name
        if p.is_file():
            m = re.search(r'applicationId\s*=?\s*"([^"]+)"', p.read_text(encoding="utf-8"))
            if m:
                return m.group(1)
    return PACKAGE_FALLBACK


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):  # Flutter prints "√"; a Windows console codepage can't, so never crash on it
        try:
            stream.reconfigure(errors="replace")
        except (AttributeError, ValueError):
            pass
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--usb", action="store_true", help="reach AdForge through the USB cable instead of Wi-Fi")
    ap.add_argument("--adforge", help="AdForge's address for the phone (default: this computer on the Wi-Fi)")
    ap.add_argument("--port", type=int, default=8000, help="AdForge's port on this computer (default 8000)")
    ap.add_argument("--no-sync", action="store_true", help="don't pack the games first")
    a = ap.parse_args(argv)
    try:
        found = phones()
        if not found:
            raise Failed("no phone connected: plug it in with USB debugging on and accept the prompt on the phone")
        serial = found[0]
        if not a.no_sync:
            run([DART, "tool/sync_games.dart"], timeout=1800)
        tmp = HUB / "build" / "tmp"
        tmp.mkdir(parents=True, exist_ok=True)
        env = {"TMP": str(tmp), "TEMP": str(tmp)}
        if a.usb:
            print(f"phone {serial}; building the hub (AdForge at 127.0.0.1:{a.port} through the USB cable)", flush=True)
            build(["build", "apk", "--release", f"--dart-define=ADFORGE_URL=http://127.0.0.1:{a.port}"], env)
            apk = HUB / "build" / "app" / "outputs" / "flutter-apk" / "app-release.apk"
            run([ADB, "-s", serial, "reverse", f"tcp:{a.port}", f"tcp:{a.port}"])
        else:
            url = (a.adforge or "").rstrip("/") or (f"http://{ip}:{a.port}" if (ip := lan_ip()) else "")
            if not url:
                raise Failed("no network address found for this computer; connect to Wi-Fi or use --usb")
            # a debug build: only debug builds allow plain http to a network address
            print(f"phone {serial}; building the hub (AdForge at {url} over Wi-Fi)", flush=True)
            build(["build", "apk", "--debug", f"--dart-define=ADFORGE_URL={url}"], env)
            apk = HUB / "build" / "app" / "outputs" / "flutter-apk" / "app-debug.apk"
        run([ADB, "-s", serial, "install", "-r", str(apk)], timeout=300)
        run([ADB, "-s", serial, "shell", "monkey", "-p", package(), "-c", "android.intent.category.LAUNCHER", "1"])
        print(f"done: the Game Hub is installed and open on {serial}", flush=True)
        return 0
    except (Failed, OSError, subprocess.TimeoutExpired) as e:
        print(f"install failed: {e}", file=sys.stderr, flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main())
