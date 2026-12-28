"""Exercise the real saveFile body on a JVM with a small Android API seam.

This checks transaction ordering and cleanup, not an Android MediaProvider
integration or WebView test. Run with Python 3 and Java 17.
"""
from pathlib import Path
import os
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
MAIN = ROOT / 'app/src/main/java/com/smitnk/poseme/MainActivity.java'
BRIDGE = '    class Bridge {'


def test_source():
    src = MAIN.read_text()
    outer_close = src.rfind('\n}')
    return STUBS.replace('/* BRIDGE */', src[src.index(BRIDGE):outer_close])


STUBS = r"""
import java.io.*;
import java.util.*;
import java.nio.file.*;

class BridgeHarness {
    @interface JavascriptInterface {}
    void runOnUiThread(Runnable task) { task.run(); }
    final android.view.WindowInsetsController bars = new android.view.WindowInsetsController();
    BridgeHarness getWindow() {return this;}
    BridgeHarness getDecorView() {return this;}
    void setSystemUiVisibility(int bits) {bars.state=bits;}
    android.view.WindowInsetsController getInsetsController() {return bars;}
    static class WindowInsets {
        static class Type { static int systemBars(){return 3;} static int navigationBars(){return 2;} }
    }
    static class android {
        static class view {
            static class WindowInsetsController {
                static final int BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE=2;
                int state;
                void setSystemBarsBehavior(int mode){}
                void hide(int mask){state=mask;}
                void show(int mask){state &= ~mask;}
            }
            static class View {
                static final int SYSTEM_UI_FLAG_FULLSCREEN=1,SYSTEM_UI_FLAG_HIDE_NAVIGATION=2,
                    SYSTEM_UI_FLAG_IMMERSIVE_STICKY=4,SYSTEM_UI_FLAG_VISIBLE=0;
            }
        }
    }
    static class Build {
        static class VERSION { static int SDK_INT; }
    }
    static class Base64 {
        static final int DEFAULT = 0;
        static byte[] decode(String s, int flags) { return java.util.Base64.getMimeDecoder().decode(s); }
    }
    static class Environment {
        static final String DIRECTORY_PICTURES = "Pictures", DIRECTORY_DOWNLOADS = "Download";
    }
    static class ContentValues extends HashMap<String, Object> {
        public void put(String name, String value) { super.put(name, value); }
        public void put(String name, Integer value) { super.put(name, value); }
    }
    static class Uri {
        final String path;
        Uri(String path) { this.path = path; }
    }
    static class MediaStore {
        static class MediaColumns {
            static final String DISPLAY_NAME = "name", MIME_TYPE = "mime",
                    RELATIVE_PATH = "path", IS_PENDING = "pending";
        }
        static class Images {
            static class Media { static final Uri EXTERNAL_CONTENT_URI = new Uri("images"); }
        }
        static class Downloads { static final Uri EXTERNAL_CONTENT_URI = new Uri("downloads"); }
    }

    static class ContentResolver {
        final Uri target = new Uri("saved");
        final List<String> calls = new ArrayList<>();
        final ByteArrayOutputStream result = new ByteArrayOutputStream();
        ContentValues inserted;
        Uri collection;
        boolean writeFails, closeFails, publishFails, closed;
        Uri insert(Uri where, ContentValues values) {
            calls.add("insert");
            collection = where;
            inserted = new ContentValues();
            inserted.putAll(values);
            return target;
        }
        OutputStream openOutputStream(Uri uri) {
            calls.add("open");
            check(uri == target, "must write to inserted URI");
            return new OutputStream() {
                public void write(int b) throws IOException {
                    if (writeFails) throw new IOException("disk full");
                    result.write(b);
                }
                public void close() throws IOException {
                    closed = true;
                    calls.add("close");
                    if (closeFails) throw new IOException("close failed");
                }
            };
        }
        int update(Uri uri, ContentValues values, String sel, String[] args) {
            calls.add("publish");
            check(uri == target, "must publish the inserted URI");
            check(closed, "file must be closed before publish");
            check(Integer.valueOf(0).equals(values.get("pending")), "publish must clear the pending flag");
            return publishFails ? 0 : 1;
        }
        int delete(Uri uri, String sel, String[] args) {
            calls.add("delete");
            check(uri == target, "cleanup must be scoped to the inserted URI");
            return 1;
        }
    }

    private final ContentResolver resolver = new ContentResolver();
    private File externalDir;
    ContentResolver getContentResolver() { return resolver; }
    File getExternalFilesDir(String which) { return externalDir; }

    /* BRIDGE */

    static void check(boolean value, String name) {
        if (!value) throw new AssertionError(name);
    }
    static void calls(ContentResolver r, String... wanted) {
        check(r.calls.equals(Arrays.asList(wanted)), "operations " + r.calls + ", expected " + Arrays.asList(wanted));
    }
    private static final String ABC = "YWJj";
    private static final String DEF = "ZGVm";

    static void modern() {
        Build.VERSION.SDK_INT = 34;
        for (String empty : List.of("", " \n")) {
            BridgeHarness rejected = new BridgeHarness();
            String rejection = rejected.new Bridge().saveFile(empty, "application/json", "empty.json");
            check(rejection.startsWith("Save failed:"), "accepted empty payload");
            calls(rejected.resolver);
        }
        BridgeHarness downloads = new BridgeHarness();
        String saved = downloads.new Bridge().saveFile(ABC, "model/gltf-binary", "poseme.glb");
        check(saved.equals("Saved to Downloads"), saved);
        ContentResolver r = downloads.resolver;
        check(Integer.valueOf(1).equals(r.inserted.get("pending")), "public row inserted without IS_PENDING=1");
        check(r.collection == MediaStore.Downloads.EXTERNAL_CONTENT_URI, "wrong GLB media collection");
        check(r.inserted.get("name").equals("poseme.glb") && r.inserted.get("mime").equals("model/gltf-binary"), "name/MIME changed");
        calls(r, "insert", "open", "close", "publish");
        check(Arrays.equals(r.result.toByteArray(), new byte[]{97, 98, 99}), "exported bytes changed");

        BridgeHarness images = new BridgeHarness();
        saved = images.new Bridge().saveFile(ABC, "image/png", "poseme.png");
        check(saved.equals("Saved to Pictures/Poseme"), saved);
        check(images.resolver.collection == MediaStore.Images.Media.EXTERNAL_CONTENT_URI, "wrong PNG media collection");
        check("Pictures/Poseme".equals(images.resolver.inserted.get("path")), "wrong PNG path");

        for (String failure : List.of("write", "close", "publish")) {
            BridgeHarness h = new BridgeHarness();
            ContentResolver bad = h.resolver;
            bad.writeFails = failure.equals("write");
            bad.closeFails = failure.equals("close");
            bad.publishFails = failure.equals("publish");
            saved = h.new Bridge().saveFile(ABC, "application/json", "poseme-scene.json");
            check(saved.startsWith("Save failed:"), "unreported " + failure + " failure");
            if (bad.publishFails) calls(bad, "insert", "open", "close", "publish", "delete");
            else calls(bad, "insert", "open", "close", "delete");
        }
    }

    static void old(Path folder) throws IOException {
        Build.VERSION.SDK_INT = 28;
        BridgeHarness h = new BridgeHarness();
        h.externalDir = folder.toFile();
        Bridge b = h.new Bridge();
        check(b.saveFile("", "application/json", "empty.json").startsWith("Save failed:"), "legacy accepted empty payload");
        check(!Files.exists(folder.resolve("empty.json")), "legacy created an empty export");
        for (String bytes : List.of(ABC, DEF, DEF)) {
            String saved = b.saveFile(bytes, "application/json", "poseme-scene.json");
            check(saved.startsWith("Saved in "), saved);
        }
        check(Files.readString(folder.resolve("poseme-scene.json")).equals("abc"), "second same-name export overwrote the first");
        try (var ls = Files.list(folder)) {
            var files = ls.toList();
            check(files.size()==3 && files.stream().allMatch(p -> p.getFileName().toString().endsWith(".json")), "expected three complete distinct JSON exports, no temp leftovers: " + files);
            for (Path f : files) if (!f.getFileName().toString().equals("poseme-scene.json"))
                check(Files.readString(f).equals("def"), "wrong copied bytes");
        }
        h.externalDir = folder.resolve("poseme-scene.json").toFile();
        check(h.new Bridge().saveFile(DEF, "application/json", "poseme-scene.json").startsWith("Save failed:"), "invalid legacy folder not reported");
    }

    public static void main(String[] args) throws IOException {
        for(int api:new int[]{24,29,30,35}){
            Build.VERSION.SDK_INT=api;
            BridgeHarness h=new BridgeHarness();
            Bridge b=h.new Bridge();
            b.setCanvasMode(true);
            check((h.bars.state&3)==3,"hide system controls");
            b.setCanvasMode(false);
            check((h.bars.state&2)==0,"restore navigation");
        }
        if (args.length < 2 || args[1].equals("modern")) modern();
        if (args.length < 2 || args[1].equals("old")) old(Path.of(args[0]));
        System.out.println("PASS: pending/publication and write/close/publish cleanup; legacy repeated saves preserve earlier files");
    }
}
"""


if __name__ == '__main__':
    java_home = os.environ.get('JAVA_HOME')
    java = str(Path(java_home) / 'bin/java') if java_home else 'java'
    with TemporaryDirectory(prefix='poseme-bridge-') as tmp:
        work = Path(tmp)
        source = work / 'BridgeHarness.java'
        source.write_text(test_source())
        target = work / 'downloads'
        target.mkdir()
        subprocess.run([java, str(source), str(target), *sys.argv[1:]], check=True)
