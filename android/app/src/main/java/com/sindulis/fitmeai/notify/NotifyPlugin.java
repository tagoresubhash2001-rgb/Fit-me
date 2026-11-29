package com.sindulis.fitmeai.notify;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * FitMeNotify: the native side of reminders and the Nova Bar on Android (src/data/notify.ts).
 *  - takePending(): button taps saved while the app was in the background (ActionQueue);
 *  - "pending" event: a tap arrived while the app is running;
 *  - live(...) / liveStop(): the ongoing workout notification; daily(...) / dailyStop(): steps and calories left;
 *  - exactAlarms() / openExactAlarmSettings(): whether reminders can fire at the exact minute;
 *  - secureScreen(on): no screenshots or recent-apps preview while private progress photos are shown.
 */
@CapacitorPlugin(name = "FitMeNotify")
public class NotifyPlugin extends Plugin {
    private static NotifyPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    static void emitPending() {
        NotifyPlugin p = instance;
        if (p != null) p.notifyListeners("pending", new JSObject(), true);
    }

    @PluginMethod
    public void takePending(PluginCall call) {
        JSONArray arr = ActionQueue.drain(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < arr.length(); i++) out.put(arr.opt(i));
        JSObject r = new JSObject();
        r.put("actions", out);
        call.resolve(r);
    }

    @PluginMethod
    public void live(PluginCall call) {
        Context ctx = getContext();
        try {
            JSONObject s = new JSONObject()
                .put("title", call.getString("title", "FitMe"))
                .put("detail", call.getString("detail", ""))
                .put("gps", Boolean.TRUE.equals(call.getBoolean("gps", false)))
                .put("paused", Boolean.TRUE.equals(call.getBoolean("paused", false)))
                .put("elapsedMs", call.getLong("elapsedMs", 0L))
                .put("base", System.currentTimeMillis() - call.getLong("elapsedMs", 0L));
            JSObject labels = call.getObject("labels");
            if (labels != null) s.put("labels", labels);
            LiveNotification.save(ctx, s);
            LiveNotification.render(ctx);
        } catch (JSONException e) {
            call.reject("bad_state");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void liveStop(PluginCall call) {
        LiveNotification.clear(getContext());
        call.resolve();
    }

    @PluginMethod
    public void daily(PluginCall call) {
        LiveNotification.daily(getContext(), call.getString("title", "FitMe"), call.getString("text", ""));
        call.resolve();
    }

    @PluginMethod
    public void dailyStop(PluginCall call) {
        LiveNotification.dailyClear(getContext());
        call.resolve();
    }

    @PluginMethod
    public void exactAlarms(PluginCall call) {
        boolean ok = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            ok = am != null && am.canScheduleExactAlarms();
        }
        JSObject r = new JSObject();
        r.put("exact", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(i);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void secureScreen(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        if (getActivity() == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            else getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            call.resolve();
        });
    }
}
