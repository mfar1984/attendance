package my.pintams.app

import android.os.SystemClock
import android.provider.Settings
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

// A FragmentActivity because the fingerprint prompt needs one.
class MainActivity : FlutterFragmentActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // Time since the phone started, and how many times it has started. Nobody can set either,
        // so the server can tell how old a queued punch really is.
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "pintams/clock").setMethodCallHandler { call, result ->
            if (call.method != "read") return@setMethodCallHandler result.notImplemented()
            val boots = Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT, -1)
            if (boots < 0) result.success(null)
            else result.success(mapOf("elapsedMs" to SystemClock.elapsedRealtime(), "bootCount" to boots.toLong()))
        }
    }
}
